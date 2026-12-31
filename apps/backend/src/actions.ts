import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CampaignMetaDTO, MilestoneMeta, TxResponse } from '@poi/shared';
import { config } from './config.ts';
import {
  addrVal,
  boolVal,
  bytesVal,
  i128Val,
  invoke,
  invokeOn,
  mapVal,
  readView,
  u32Val,
  u64Val,
  vecVal,
} from './chain.ts';
import { db } from './db.ts';
import { syncOnce } from './indexer.ts';
import { keypair, loadKeys, publicKey, resolveActor, type RoleName } from './signer.ts';
import { refreshCampaign, saveCampaignMeta } from './store.ts';
import type { ChainCampaign } from './store.ts';

// ------------------------------------------------------------ error mapping

const CONTRACT_ERRORS: Record<number, string> = {
  1: 'Amount must be greater than zero.',
  2: 'Deadline must be in the future.',
  3: 'Quorum must be between 1 and the number of auditors.',
  4: 'Milestone amounts must sum exactly to the campaign goal.',
  5: 'A campaign needs between 1 and 7 auditors.',
  6: 'Max attempts must be between 1 and 10.',
  7: 'Campaign not found.',
  8: 'This campaign is no longer active.',
  9: 'Only the NGO that owns this campaign can do that.',
  10: "This account is not on the campaign's auditor panel.",
  11: 'Invalid milestone.',
  12: 'This milestone cannot be submitted right now.',
  13: 'This milestone is not awaiting review.',
  14: 'This auditor has already attested this milestone.',
  15: 'Previous milestones must be released before this one can be submitted.',
  16: 'Not enough vested funds yet — the tranche is approved but awaits stream vesting.',
  17: 'The campaign deadline has passed.',
  18: 'Refunds are not open for this campaign.',
  19: 'Refund already claimed for this donor.',
  20: 'This donation would exceed the campaign goal.',
  21: 'Milestone is not approved.',
  22: 'Milestone already released.',
  23: 'Too many streams on this campaign.',
  24: 'A stream must vest fully before the campaign deadline.',
  25: 'Funds have already been released; the NGO can no longer cancel.',
  26: 'Campaign is not completed.',
  27: 'The deadline has not passed yet.',
  28: 'Auditors must be unique.',
  29: 'Nothing to claim for this donor.',
};

export class ActionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function friendlyError(err: unknown): { status: number; message: string } {
  if (err instanceof ActionError) return { status: err.status, message: err.message };
  const raw = err instanceof Error ? err.message : String(err);
  const m = /Error\(Contract, #(\d+)\)/.exec(raw);
  if (m) {
    const code = Number(m[1]);
    return { status: 400, message: CONTRACT_ERRORS[code] ?? `Contract error #${code}` };
  }
  if (/would exceed|balance is not sufficient|underfunded/i.test(raw)) {
    return { status: 400, message: 'Test wallet balance too low — run the faucet in Judge Mode.' };
  }
  return { status: 500, message: raw.slice(0, 300) };
}

// ----------------------------------------------------------------- helpers

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function actorAddress(actor?: string | null, fallback: RoleName = 'donor'): {
  role: RoleName;
  address: string;
} {
  let role: RoleName;
  try {
    role = actor ? resolveActor(actor) : fallback;
  } catch {
    throw new ActionError(`Unknown actor "${actor}"`, 400);
  }
  return { role, address: publicKey(role) };
}

async function settle(campaignId: number | null, kind: string, actor: string, hash: string, ledger: number, detail: unknown) {
  db()
    .prepare(
      `INSERT OR REPLACE INTO txlog (hash, kind, campaign_id, actor, status, ledger, detail, created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    )
    .run(hash, kind, campaignId, actor, 'SUCCESS', ledger, JSON.stringify(detail ?? {}), Math.floor(Date.now() / 1000));
  // Immediately project the new on-chain state; never trust local state alone.
  await syncOnce();
  if (campaignId != null) {
    try {
      await refreshCampaign(campaignId);
    } catch (err) {
      console.warn('[actions] refresh after settle failed:', (err as Error).message);
    }
  }
}

function parseStroops(value: unknown, field = 'amount'): bigint {
  const s = String(value ?? '').trim();
  if (!/^\d+$/.test(s) || s === '0') throw new ActionError(`${field} must be a positive integer of stroops.`);
  return BigInt(s);
}

// ------------------------------------------------------------- create

export interface CreateCampaignInput {
  title: string;
  summary?: string;
  location?: string;
  category?: string;
  imageUrl?: string;
  ngoName?: string;
  goal: string; // stroops
  deadline: number; // unix seconds
  milestones: Array<MilestoneMeta & { amount: string }>;
  auditors?: string[]; // role names or G-addresses
  quorum?: number;
  maxAttempts?: number;
  actor?: string;
  /** Launch through the factory contract instead of calling the campaign contract directly. */
  viaFactory?: boolean;
}

export async function createCampaign(input: CreateCampaignInput): Promise<TxResponse> {
  const { role, address: ngo } = actorAddress(input.actor, 'ngo');
  if (role !== 'ngo') throw new ActionError('Only the NGO identity can open a campaign.', 403);
  if (!input.title || input.title.trim().length < 3) throw new ActionError('Title is required.');
  if (!Array.isArray(input.milestones) || input.milestones.length === 0) {
    throw new ActionError('Add at least one milestone.');
  }
  if (input.milestones.length > 12) throw new ActionError('Maximum 12 milestones per campaign.');

  const goal = parseStroops(input.goal, 'goal');
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(input.deadline) || input.deadline <= now + 60) {
    throw new ActionError('Deadline must be at least a minute in the future.');
  }

  let sum = 0n;
  for (const m of input.milestones) {
    if (!m.title?.trim()) throw new ActionError('Every milestone needs a title.');
    const amt = parseStroops(m.amount, 'milestone amount');
    sum += amt;
  }
  if (sum !== goal) {
    throw new ActionError(
      `Milestone amounts must add up exactly to the goal (sum is ${sum}, goal is ${goal} stroops).`,
    );
  }

  const ring = loadKeys();
  const auditorAddrs = (input.auditors && input.auditors.length ? input.auditors : ['auditor1', 'auditor2', 'auditor3']).map(
    (a) => (a in ring ? ring[a as RoleName].public : a),
  );
  if (auditorAddrs.some((a) => !/^G[A-Z2-7]{55}$/.test(a))) throw new ActionError('Auditor addresses must be valid Stellar G-addresses.');
  const quorum = input.quorum ?? Math.min(2, auditorAddrs.length);
  const maxAttempts = input.maxAttempts ?? 2;

  const meta: CampaignMetaDTO = {
    title: input.title.trim(),
    summary: (input.summary ?? '').trim(),
    location: (input.location ?? '').trim(),
    category: (input.category ?? 'Community').trim(),
    imageUrl: (input.imageUrl ?? '').trim(),
    ngoName: (input.ngoName ?? 'NGO').trim(),
    milestones: input.milestones.map((m) => ({
      title: m.title.trim(),
      description: (m.description ?? '').trim(),
      requirement: (m.requirement ?? '').trim(),
    })),
  };
  const metadataHash = sha256Hex(JSON.stringify(meta));

  const specs = input.milestones.map((m) =>
    mapVal([
      ['amount', i128Val(BigInt(m.amount))],
      ['requirement_hash', bytesVal(sha256Hex(m.requirement || m.title))],
    ]),
  );

  const viaFactory = Boolean(input.viaFactory);
  const signer = keypair(role);
  let res: Awaited<ReturnType<typeof invoke>>;
  if (viaFactory) {
    if (!config.factoryId) {
      throw new ActionError('Factory is not configured. Set FACTORY_ID in .env (see scripts/factory.ts).', 400);
    }
    // The factory enforces its own inherited token / quorum / max_attempts and forwards to the campaign contract.
    res = await invokeOn(
      config.factoryId,
      'create_campaign',
      [
        addrVal(ngo),
        i128Val(goal),
        u64Val(input.deadline),
        bytesVal(metadataHash),
        vecVal(specs),
        vecVal(auditorAddrs.map((a) => addrVal(a))),
      ],
      signer,
    );
  } else {
    res = await invoke(
      'create_campaign',
      [
        addrVal(ngo),
        addrVal(config.tokenId),
        i128Val(goal),
        u64Val(input.deadline),
        bytesVal(metadataHash),
        vecVal(specs),
        vecVal(auditorAddrs.map((a) => addrVal(a))),
        u32Val(quorum),
        u32Val(maxAttempts),
      ],
      signer,
    );
  }
  const id = Number(res.result as bigint);

  // persist off-chain metadata + canonical copy next to the evidence store
  saveCampaignMeta(id, meta);
  fs.mkdirSync(config.metadataDir, { recursive: true });
  fs.writeFileSync(path.join(config.metadataDir, `${id}.json`), JSON.stringify({ meta, metadataHash }, null, 2));

  await settle(id, viaFactory ? 'factory_create_campaign' : 'create_campaign', rolex(role), res.hash, res.ledger, {
    id,
    viaFactory,
  });
  return { txHash: res.hash, ledger: res.ledger, campaignId: id, ...(viaFactory ? { viaFactory: true } : {}) };
}

function rolex(role: RoleName): string {
  return 'role:' + role;
}

// ------------------------------------------------------------- donations

export async function donate(campaignId: number, amount: string, actor?: string | null): Promise<TxResponse> {
  const { role, address } = actorAddress(actor, 'donor');
  const amt = parseStroops(amount);
  await assertActive(campaignId);
  const res = await invoke('donate', [u64Val(campaignId), addrVal(address), i128Val(amt)], keypair(role));
  await settle(campaignId, 'donate', rolex(role), res.hash, res.ledger, { amount: amt.toString() });
  return { txHash: res.hash, ledger: res.ledger, campaignId, amount: amt.toString(), status: String(res.result) };
}

export async function streamDonate(
  campaignId: number,
  amount: string,
  durationSecs: number,
  actor?: string | null,
): Promise<TxResponse> {
  const { role, address } = actorAddress(actor, 'donor');
  const amt = parseStroops(amount);
  if (!Number.isInteger(durationSecs) || durationSecs <= 0) throw new ActionError('Duration must be a positive number of seconds.');
  await assertActive(campaignId);
  const res = await invoke(
    'stream_donate',
    [u64Val(campaignId), addrVal(address), i128Val(amt), u64Val(durationSecs)],
    keypair(role),
  );
  await settle(campaignId, 'stream_donate', rolex(role), res.hash, res.ledger, {
    amount: amt.toString(),
    duration: durationSecs,
  });
  return {
    txHash: res.hash,
    ledger: res.ledger,
    campaignId,
    amount: amt.toString(),
    streamId: Number(res.result as bigint),
  };
}

// -------------------------------------------------------------- evidence

export interface UploadedFile {
  buffer: Buffer;
  filename: string;
  mime: string;
}

export async function submitEvidence(
  campaignId: number,
  milestoneIdx: number,
  files: UploadedFile[],
  note: string,
  actor?: string | null,
): Promise<TxResponse & { evidenceHash: string }> {
  const { role, address } = actorAddress(actor, 'ngo');
  if (role !== 'ngo') throw new ActionError('Only the NGO identity can submit evidence.', 403);
  if (!files.length) throw new ActionError('Attach at least one evidence file (photo, receipt or invoice).');
  await assertActive(campaignId);

  // One evidence bundle -> one bundle hash anchored on-chain. Each file is
  // archived locally and individually addressable by its own SHA-256.
  const fileHashes = files.map((f) => sha256Hex(f.buffer));
  const bundleHash = sha256Hex(fileHashes.join(':'));
  const noteHash = sha256Hex(note || `milestone ${milestoneIdx + 1} evidence`);

  const res = await invoke(
    'submit_evidence',
    [u64Val(campaignId), u32Val(milestoneIdx), addrVal(address), bytesVal(bundleHash), bytesVal(noteHash)],
    keypair(role),
  );

  fs.mkdirSync(path.join(config.evidenceDir, String(campaignId)), { recursive: true });
  const now = Math.floor(Date.now() / 1000);
  const upsert = db().prepare(
    `INSERT INTO evidence (campaign_id, milestone_idx, hash, filename, mime, size, note, uploader, tx_hash, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(hash) DO UPDATE SET campaign_id=excluded.campaign_id, milestone_idx=excluded.milestone_idx,
       filename=excluded.filename, mime=excluded.mime, size=excluded.size, note=excluded.note,
       uploader=excluded.uploader, tx_hash=excluded.tx_hash, created_at=excluded.created_at`,
  );
  files.forEach((f, i) => {
    const hash = fileHashes[i]!;
    const ext = path.extname(f.filename).slice(0, 10).replace(/[^.a-zA-Z0-9]/g, '') || '.bin';
    fs.writeFileSync(path.join(config.evidenceDir, String(campaignId), `${hash}${ext}`), f.buffer);
    upsert.run(campaignId, milestoneIdx, hash, f.filename, f.mime, f.buffer.length, note, address, res.hash, now);
  });
  // bundle record links the on-chain hash to every file hash
  upsert.run(
    campaignId,
    milestoneIdx,
    bundleHash,
    files.map((f) => f.filename).join(', '),
    'application/x-poi-bundle',
    files.reduce((a, f) => a + f.buffer.length, 0),
    note,
    address,
    res.hash,
    now,
  );
  fs.writeFileSync(
    path.join(config.evidenceDir, String(campaignId), `${bundleHash}.json`),
    JSON.stringify({ bundleHash, note, noteHash, files: files.map((f, i) => ({ name: f.filename, sha256: fileHashes[i] })), txHash: res.hash }, null, 2),
  );

  await settle(campaignId, 'submit_evidence', rolex(role), res.hash, res.ledger, {
    milestone: milestoneIdx,
    bundleHash,
  });
  return { txHash: res.hash, ledger: res.ledger, campaignId, evidenceHash: bundleHash };
}

// ----------------------------------------------------------- attestations

export async function attest(
  campaignId: number,
  milestoneIdx: number,
  approve: boolean,
  reason: string,
  actor?: string | null,
): Promise<TxResponse> {
  const { role, address } = actorAddress(actor, 'auditor1');
  if (!role.startsWith('auditor')) throw new ActionError('Switch to an auditor identity to attest.', 403);
  const campaign = await readView<ChainCampaign>('get_campaign', [u64Val(campaignId)]);
  if (!campaign) throw new ActionError('Campaign not found.', 404);
  if (!(campaign.auditors ?? []).includes(address)) {
    throw new ActionError('This auditor key is not on the campaign panel.', 403);
  }
  const cleanReason = (reason || '').trim();
  if (cleanReason.length < 4) throw new ActionError('Add a short reason for your decision (min 4 characters).');
  const reasonHash = sha256Hex(cleanReason);

  const res = await invoke(
    'attest',
    [u64Val(campaignId), u32Val(milestoneIdx), addrVal(address), boolVal(approve), bytesVal(reasonHash)],
    keypair(role),
  );

  // The indexer writes the attestation row from the contract event; we add the
  // plain-text reason the auditor typed (its hash is what lives on-chain).
  await settle(campaignId, 'attest', rolex(role), res.hash, res.ledger, {
    milestone: milestoneIdx,
    approve,
  });
  db().prepare('UPDATE attestations SET reason = ? WHERE tx_hash = ?').run(cleanReason, res.hash);
  return { txHash: res.hash, ledger: res.ledger, campaignId, status: String(res.result) };
}

export async function releaseMilestone(campaignId: number, milestoneIdx: number, actor?: string | null): Promise<TxResponse> {
  const { role } = actorAddress(actor, 'donor');
  const res = await invoke('release', [u64Val(campaignId), u32Val(milestoneIdx)], keypair(role));
  await settle(campaignId, 'release', rolex(role), res.hash, res.ledger, { milestone: milestoneIdx });
  return { txHash: res.hash, ledger: res.ledger, campaignId, status: String(res.result) };
}

// --------------------------------------------------------- exits / refunds

export async function cancelCampaign(campaignId: number, actor?: string | null): Promise<TxResponse> {
  const { role, address } = actorAddress(actor, 'ngo');
  const res = await invoke('cancel_campaign', [u64Val(campaignId), addrVal(address)], keypair(role));
  await settle(campaignId, 'cancel_campaign', rolex(role), res.hash, res.ledger, {});
  return { txHash: res.hash, ledger: res.ledger, campaignId };
}

export async function expireCampaign(campaignId: number, actor?: string | null): Promise<TxResponse> {
  const { role } = actorAddress(actor, 'donor');
  const res = await invoke('mark_expired', [u64Val(campaignId)], keypair(role));
  await settle(campaignId, 'mark_expired', rolex(role), res.hash, res.ledger, {});
  return { txHash: res.hash, ledger: res.ledger, campaignId };
}

export async function claimRefund(campaignId: number, actor?: string | null): Promise<TxResponse> {
  const { role, address } = actorAddress(actor, 'donor');
  const res = await invoke('claim_refund', [u64Val(campaignId), addrVal(address)], keypair(role));
  await settle(campaignId, 'claim_refund', rolex(role), res.hash, res.ledger, {});
  return {
    txHash: res.hash,
    ledger: res.ledger,
    campaignId,
    amount: String(res.result ?? '0'),
  };
}

async function assertActive(campaignId: number): Promise<ChainCampaign> {
  const c = await readView<ChainCampaign>('get_campaign', [u64Val(campaignId)]).catch(() => null);
  if (!c) throw new ActionError('Campaign not found.', 404);
  const status = Array.isArray(c.status) ? String(c.status[0]) : String(c.status);
  if (status !== 'Active') throw new ActionError(`Campaign is ${status} — not accepting new donations.`, 400);
  return c;
}
