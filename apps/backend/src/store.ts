import fs from 'node:fs';
import type {
  ActivityDTO,
  AttestationDTO,
  CampaignDTO,
  CampaignDetailDTO,
  CampaignMetaDTO,
  CampaignStatus,
  CampaignSummaryDTO,
  DonationDTO,
  EvidenceDTO,
  MilestoneDTO,
  MilestoneStatus,
  RefundDTO,
  StatsDTO,
  StreamDTO,
} from '@poi/shared';
import { pct, shortKey } from '@poi/shared';
import { config } from './config.ts';
import { db, getMeta } from './db.ts';
import { asEnum, bigStr, hexOf, numOf, readView, u64Val } from './chain.ts';
import { labelFor } from './signer.ts';

/** u64 contract argument */
const u64 = (v: number | bigint) => u64Val(v);

// ------------------------------------------------------------- chain types

export interface ChainCampaign {
  id: bigint;
  ngo: string;
  token: string;
  goal: bigint;
  deadline: bigint;
  metadata_hash: Uint8Array;
  status: unknown;
  deposited: bigint;
  released: bigint;
  refunded: bigint;
  verified_total: bigint;
  one_time_total: bigint;
  auditors: string[];
  quorum: number;
  max_attempts: number;
  milestone_count: number;
  released_count: number;
  donor_count: number;
  created_at: bigint;
  refund_open_at: bigint;
  refund_pool: bigint;
  refund_weight: bigint;
  refund_claimed: bigint;
}

export interface ChainMilestone {
  amount: bigint;
  requirement_hash: Uint8Array;
  status: unknown;
  attempts: number;
  evidence_hash: Uint8Array | null;
  note_hash: Uint8Array | null;
  approvals: string[];
  rejections: string[];
  submitted_at: bigint;
  released_at: bigint;
}

export interface ChainStream {
  donor: string;
  total: bigint;
  start: bigint;
  duration: bigint;
}

// ------------------------------------------------------------ projections

export async function refreshCampaign(id: number): Promise<void> {
  const [c, ms, streams, available, vested] = await Promise.all([
    readView<ChainCampaign>('get_campaign', [u64(id)]),
    readView<ChainMilestone[]>('get_milestones', [u64(id)]),
    readView<ChainStream[]>('get_streams', [u64(id)]),
    readView<bigint>('available', [u64(id)]),
    readView<bigint>('vested', [u64(id)]),
  ]);
  if (!c) return;

  const deposited = bigStr(c.deposited);
  const released = bigStr(c.released);
  const refunded = bigStr(c.refunded);
  const balance = (BigInt(deposited) - BigInt(released) - BigInt(refunded)).toString();
  const now = Math.floor(Date.now() / 1000);

  db()
    .prepare(
      `INSERT INTO campaigns (id, ngo, token, goal, deadline, metadata_hash, status, deposited, released,
        refunded, verified_total, one_time_total, quorum, max_attempts, milestone_count, released_count,
        donor_count, created_at, refund_open_at, refund_pool, refund_weight, vested, available, balance,
        auditors, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET
        ngo=excluded.ngo, token=excluded.token, goal=excluded.goal, deadline=excluded.deadline,
        metadata_hash=excluded.metadata_hash, status=excluded.status, deposited=excluded.deposited,
        released=excluded.released, refunded=excluded.refunded, verified_total=excluded.verified_total,
        one_time_total=excluded.one_time_total, quorum=excluded.quorum, max_attempts=excluded.max_attempts,
        milestone_count=excluded.milestone_count, released_count=excluded.released_count,
        donor_count=excluded.donor_count, created_at=excluded.created_at,
        refund_open_at=excluded.refund_open_at, refund_pool=excluded.refund_pool,
        refund_weight=excluded.refund_weight, vested=excluded.vested, available=excluded.available,
        balance=excluded.balance, auditors=excluded.auditors, updated_at=excluded.updated_at`,
    )
    .run(
      id,
      c.ngo,
      c.token,
      bigStr(c.goal),
      numOf(c.deadline),
      hexOf(c.metadata_hash),
      asEnum(c.status),
      deposited,
      released,
      refunded,
      bigStr(c.verified_total),
      bigStr(c.one_time_total),
      numOf(c.quorum),
      numOf(c.max_attempts),
      numOf(c.milestone_count),
      numOf(c.released_count),
      numOf(c.donor_count),
      numOf(c.created_at),
      numOf(c.refund_open_at),
      bigStr(c.refund_pool),
      bigStr(c.refund_weight),
      bigStr(vested),
      bigStr(available),
      balance,
      JSON.stringify(c.auditors ?? []),
      now,
    );

  const msStmt = db().prepare(
    `INSERT INTO milestones (campaign_id, idx, amount, requirement_hash, status, attempts, evidence_hash,
       note_hash, approvals, rejections, submitted_at, released_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(campaign_id, idx) DO UPDATE SET
       amount=excluded.amount, requirement_hash=excluded.requirement_hash, status=excluded.status,
       attempts=excluded.attempts, evidence_hash=excluded.evidence_hash, note_hash=excluded.note_hash,
       approvals=excluded.approvals, rejections=excluded.rejections, submitted_at=excluded.submitted_at,
       released_at=excluded.released_at`,
  );
  (ms ?? []).forEach((m, idx) => {
    msStmt.run(
      id,
      idx,
      bigStr(m.amount),
      hexOf(m.requirement_hash),
      asEnum(m.status),
      numOf(m.attempts),
      m.evidence_hash ? hexOf(m.evidence_hash) : null,
      m.note_hash ? hexOf(m.note_hash) : null,
      JSON.stringify(m.approvals ?? []),
      JSON.stringify(m.rejections ?? []),
      numOf(m.submitted_at),
      numOf(m.released_at),
    );
  });

  // keep the evidence hash anchored to a milestone even if the row pre-existed
  (ms ?? []).forEach((m, idx) => {
    if (m.evidence_hash) {
      const hash = hexOf(m.evidence_hash);
      const existing = db()
        .prepare('SELECT id FROM evidence WHERE hash = ?')
        .get(hash) as { id: number } | undefined;
      if (!existing) {
        // Rebuild the row from the local evidence store when the file is
        // still on disk (e.g. after `resync` wiped the projection).
        let filename = 'evidence bundle (anchored on-chain)';
        let mime = 'application/octet-stream';
        let size = 0;
        try {
          const dir = `${config.evidenceDir}/${id}`;
          const match = fs.readdirSync(dir).find((f) => f.startsWith(hash));
          if (match) {
            size = fs.statSync(`${dir}/${match}`).size;
            filename = match === `${hash}.json` ? `bundle ${shortKey(hash, 10, 6)}.json` : `file ${match}`;
            mime = match.endsWith('.json') ? 'application/json' : 'application/octet-stream';
          }
        } catch {
          /* no local file store for this hash */
        }
        db()
          .prepare(
            `INSERT INTO evidence (campaign_id, milestone_idx, hash, filename, mime, size, note, uploader, tx_hash, created_at)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
          )
          .run(id, idx, hash, filename, mime, size, '', '', null, Math.floor(Date.now() / 1000));
      }
    }
  });

  db().prepare('UPDATE campaigns SET updated_at = ? WHERE id = ?').run(now, id);
}

export async function refreshAllCampaigns(): Promise<number[]> {
  const ids = (await readView<bigint[]>('list_campaigns', [])) ?? [];
  const out: number[] = [];
  for (const id of ids) {
    await refreshCampaign(Number(id));
    out.push(Number(id));
  }
  return out;
}

// -------------------------------------------------------------- DTO mappers

function parseJson<T>(s: string | null | undefined, fallback: T): T {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

const EMPTY_META: CampaignMetaDTO = {
  title: 'Untitled campaign',
  summary: '',
  location: '',
  category: '',
  imageUrl: '',
  ngoName: '',
  milestones: [],
};

export function getCampaignMeta(id: number): CampaignMetaDTO {
  const row = db()
    .prepare('SELECT * FROM campaign_meta WHERE campaign_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return { ...EMPTY_META };
  return {
    title: String(row.title ?? ''),
    summary: String(row.summary ?? ''),
    location: String(row.location ?? ''),
    category: String(row.category ?? ''),
    imageUrl: String(row.image_url ?? ''),
    ngoName: String(row.ngo_name ?? ''),
    milestones: parseJson(row.milestones as string, []),
  };
}

export function saveCampaignMeta(id: number, meta: CampaignMetaDTO): void {
  db()
    .prepare(
      `INSERT INTO campaign_meta (campaign_id, title, summary, location, category, image_url, ngo_name, milestones, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT(campaign_id) DO UPDATE SET title=excluded.title, summary=excluded.summary,
         location=excluded.location, category=excluded.category, image_url=excluded.image_url,
         ngo_name=excluded.ngo_name, milestones=excluded.milestones, updated_at=excluded.updated_at`,
    )
    .run(
      id,
      meta.title,
      meta.summary,
      meta.location,
      meta.category,
      meta.imageUrl,
      meta.ngoName,
      JSON.stringify(meta.milestones),
      Math.floor(Date.now() / 1000),
    );
}

function rowToCampaign(row: Record<string, unknown>): CampaignDTO {
  return {
    id: Number(row.id),
    ngo: String(row.ngo),
    token: String(row.token),
    goal: String(row.goal),
    deadline: Number(row.deadline),
    metadataHash: String(row.metadata_hash),
    status: String(row.status) as CampaignStatus,
    deposited: String(row.deposited),
    released: String(row.released),
    refunded: String(row.refunded),
    verifiedTotal: String(row.verified_total),
    oneTimeTotal: String(row.one_time_total),
    auditors: parseJson<string[]>(row.auditors as string, []),
    quorum: Number(row.quorum),
    maxAttempts: Number(row.max_attempts),
    milestoneCount: Number(row.milestone_count),
    releasedCount: Number(row.released_count),
    donorCount: Number(row.donor_count),
    createdAt: Number(row.created_at),
    refundOpenAt: Number(row.refund_open_at),
    refundPool: String(row.refund_pool),
    refundWeight: String(row.refund_weight),
    vested: String(row.vested),
    available: String(row.available),
    balance: String(row.balance),
  };
}

export function getCampaignRow(id: number, actor?: string): CampaignDTO | null {
  let sql = 'SELECT * FROM campaigns WHERE id = ?';
  const params: Array<string | number> = [id];
  if (actor) {
    sql += ' AND ngo = ?';
    params.push(actor);
  }
  const row = db().prepare(sql).get(...params) as
    | Record<string, unknown>
    | undefined;
  return row ? rowToCampaign(row) : null;
}

export function listCampaignRows(actor?: string): CampaignDTO[] {
  let sql = 'SELECT * FROM campaigns';
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (actor) {
    where.push('ngo = ?');
    params.push(actor);
  }
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ' ORDER BY id ASC';
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(rowToCampaign);
}

export function getMilestoneRows(campaignId: number): MilestoneDTO[] {
  const rows = db()
    .prepare('SELECT * FROM milestones WHERE campaign_id = ? ORDER BY idx ASC')
    .all(campaignId) as Array<Record<string, unknown>>;
  const meta = getCampaignMeta(campaignId);
  return rows.map((r) => {
    const idx = Number(r.idx);
    return {
      campaignId,
      idx,
      amount: String(r.amount),
      requirementHash: String(r.requirement_hash),
      status: String(r.status) as MilestoneStatus,
      attempts: Number(r.attempts),
      evidenceHash: (r.evidence_hash as string | null) ?? null,
      noteHash: (r.note_hash as string | null) ?? null,
      approvals: parseJson<string[]>(r.approvals as string, []),
      rejections: parseJson<string[]>(r.rejections as string, []),
      submittedAt: Number(r.submitted_at),
      releasedAt: Number(r.released_at),
      meta: meta.milestones[idx] ?? null,
      evidence: getEvidenceFor(campaignId, idx),
    };
  });
}

export function getEvidenceFor(campaignId: number, milestoneIdx?: number): EvidenceDTO[] {
  const rows =
    milestoneIdx === undefined
      ? (db()
          .prepare('SELECT * FROM evidence WHERE campaign_id = ? ORDER BY id DESC')
          .all(campaignId) as Array<Record<string, unknown>>)
      : (db()
          .prepare('SELECT * FROM evidence WHERE campaign_id = ? AND milestone_idx = ? ORDER BY id DESC')
          .all(campaignId, milestoneIdx) as Array<Record<string, unknown>>);
  return rows.map((r) => ({
    id: Number(r.id),
    campaignId: Number(r.campaign_id),
    milestoneIdx: Number(r.milestone_idx),
    hash: String(r.hash),
    filename: String(r.filename),
    mime: String(r.mime),
    size: Number(r.size),
    note: String(r.note),
    uploader: String(r.uploader),
    txHash: (r.tx_hash as string | null) ?? null,
    createdAt: Number(r.created_at),
    url: `/api/evidence/${String(r.hash)}/file`,
  }));
}

export function getAttestations(campaignId: number): AttestationDTO[] {
  const rows = db()
    .prepare('SELECT * FROM attestations WHERE campaign_id = ? ORDER BY id DESC')
    .all(campaignId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    campaignId: Number(r.campaign_id),
    milestoneIdx: Number(r.milestone_idx),
    auditor: String(r.auditor),
    auditorLabel: labelFor(String(r.auditor)),
    approve: Number(r.approve) === 1,
    reason: String(r.reason),
    reasonHash: String(r.reason_hash),
    txHash: String(r.tx_hash),
    ledger: Number(r.ledger),
    createdAt: Number(r.created_at),
  }));
}

export function getDonations(campaignId?: number, donor?: string): DonationDTO[] {
  let sql = 'SELECT * FROM donations';
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (campaignId !== undefined) {
    where.push('campaign_id = ?');
    params.push(campaignId);
  }
  if (donor) {
    where.push('donor = ?');
    params.push(donor);
  }
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ' ORDER BY id DESC';
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    campaignId: Number(r.campaign_id),
    donor: String(r.donor),
    donorLabel: labelFor(String(r.donor)),
    amount: String(r.amount),
    kind: String(r.kind) === 'stream' ? 'stream' : 'once',
    streamId: r.stream_id == null ? null : Number(r.stream_id),
    duration: r.duration == null ? null : Number(r.duration),
    txHash: String(r.tx_hash),
    ledger: Number(r.ledger),
    createdAt: Number(r.created_at),
  }));
}

export function getRefunds(campaignId?: number, donor?: string): RefundDTO[] {
  let sql = 'SELECT * FROM refunds';
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (campaignId !== undefined) {
    where.push('campaign_id = ?');
    params.push(campaignId);
  }
  if (donor) {
    where.push('donor = ?');
    params.push(donor);
  }
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ' ORDER BY id DESC';
  const rows = db().prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    campaignId: Number(r.campaign_id),
    donor: String(r.donor),
    amount: String(r.amount),
    txHash: String(r.tx_hash),
    ledger: Number(r.ledger),
    createdAt: Number(r.created_at),
  }));
}

export function getStreamsFromChain(campaignId: number): Promise<StreamDTO[]> {
  return readView<ChainStream[]>('get_streams', [u64(campaignId)]).then((streams) => {
    const now = Math.floor(Date.now() / 1000);
    return (streams ?? []).map((s, i) => {
      const total = BigInt(bigStr(s.total));
      const start = numOf(s.start);
      const duration = numOf(s.duration);
      let vested = 0n;
      if (now > start) {
        vested =
          now - start >= duration
            ? total
            : (total * BigInt(now - start)) / BigInt(duration);
      }
      return {
        id: i,
        campaignId,
        donor: s.donor,
        total: total.toString(),
        start,
        duration,
        vested: vested.toString(),
        remaining: (total - vested).toString(),
        pct: pct(vested, total),
      };
    });
  });
}

export function campaignSummary(campaign: CampaignDTO): CampaignSummaryDTO {
  const meta = getCampaignMeta(campaign.id);
  const goal = BigInt(campaign.goal);
  const released = BigInt(campaign.released);
  const verified = BigInt(campaign.verifiedTotal);
  const pending = verified > released ? verified - released : 0n;
  const locked = goal > released + pending ? goal - released - pending : 0n;
  const ms = getMilestoneRows(campaign.id);
  return {
    campaign,
    meta,
    progress: {
      raisedPct: pct(BigInt(campaign.deposited), goal),
      releasedPct: pct(released, goal),
      pendingPct: pct(pending, goal),
      lockedPct: pct(locked, goal),
    },
    counts: {
      evidence: Number(
        (
          db()
            .prepare('SELECT COUNT(*) AS n FROM evidence WHERE campaign_id = ?')
            .get(campaign.id) as { n: number }
        ).n,
      ),
      attestations: Number(
        (
          db()
            .prepare('SELECT COUNT(*) AS n FROM attestations WHERE campaign_id = ?')
            .get(campaign.id) as { n: number }
        ).n,
      ),
      pendingMilestones: ms.filter((m) => m.status === 'Pending').length,
      releasedMilestones: ms.filter((m) => m.status === 'Released').length,
      lockedMilestones: ms.filter((m) => m.status === 'Locked').length,
      rejectedMilestones: ms.filter((m) => m.status === 'Rejected' || m.status === 'Failed').length,
    },
  };
}

export function getActivity(campaignId?: number, limit = 60): ActivityDTO[] {
  const rows = (
    campaignId === undefined
      ? db().prepare('SELECT * FROM events ORDER BY ledger DESC, rowid DESC LIMIT ?').all(limit)
      : db()
          .prepare('SELECT * FROM events WHERE campaign_id = ? ORDER BY ledger DESC, rowid DESC LIMIT ?')
          .all(campaignId, limit)
  ) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    ledger: Number(r.ledger),
    txHash: String(r.tx_hash),
    topic: String(r.topic),
    campaignId: r.campaign_id == null ? null : Number(r.campaign_id),
    summary: String(r.summary),
    createdAt: Number(r.closed_at),
  }));
}

export function campaignDetail(id: number): CampaignDetailDTO | null {
  const campaign = getCampaignRow(id);
  if (!campaign) return null;
  const summary = campaignSummary(campaign);
  return {
    ...summary,
    milestones: getMilestoneRows(id),
    evidence: getEvidenceFor(id),
    attestations: getAttestations(id),
    donations: getDonations(id),
    streams: [],
    refunds: getRefunds(id),
    activity: getActivity(id, 40),
  };
}

export async function stats(): Promise<StatsDTO> {
  const chain = await readView<Record<string, unknown>>('stats', []);
  const rows = listCampaignRows();
  const donated = rows.reduce((a, c) => a + BigInt(c.deposited), 0n);
  const released = rows.reduce((a, c) => a + BigInt(c.released), 0n);
  const refunded = rows.reduce((a, c) => a + BigInt(c.refunded), 0n);
  const locked = rows
    .filter((c) => c.status === 'Active')
    .reduce((a, c) => a + BigInt(c.balance), 0n);
  const donorCount = Number(
    (db().prepare('SELECT COUNT(DISTINCT donor) AS n FROM donations').get() as { n: number }).n,
  );
  const latest = await import('./chain.ts').then((m) => m.latestLedger());
  return {
    campaigns: rows.length,
    activeCampaigns: rows.filter((c) => c.status === 'Active').length,
    donated: donated.toString(),
    released: released.toString(),
    locked: locked.toString(),
    refunded: refunded.toString(),
    evidence: Number((db().prepare('SELECT COUNT(*) AS n FROM evidence').get() as { n: number }).n),
    attestations: numOf(chain?.attestations),
    releases: numOf(chain?.releases),
    donors: donorCount,
    tokenSymbol: config.tokenSymbol,
    tokenDecimals: config.tokenDecimals,
    assetMode: config.assetMode,
    network: config.network,
    contractId: config.contractId,
    latestLedger: latest,
    indexedLedger: Number(getMeta('cursor_ledger') ?? 0),
    indexedAt: Number(getMeta('indexed_at') ?? 0),
  };
}

export function describeActor(addr: string): string {
  return labelFor(addr) ?? shortKey(addr);
}
