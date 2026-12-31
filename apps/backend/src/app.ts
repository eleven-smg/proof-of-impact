import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import {
  formatAmount,
  type CampaignDetailDTO,
  type CampaignSummaryDTO,
  type DonorPortfolioDTO,
  type HealthDTO,
  type RoleDTO,
  type StatsDTO,
} from '@poi/shared';
import {
  ActionError,
  actorAddress,
  attest,
  cancelCampaign,
  claimRefund,
  createCampaign,
  donate,
  expireCampaign,
  friendlyError,
  releaseMilestone,
  streamDonate,
  submitEvidence,
  type UploadedFile,
} from './actions.ts';
import { config } from './config.ts';
import { db, getMeta, resetDb } from './db.ts';
import { latestLedger, readViewOn } from './chain.ts';
import { indexerStatus, syncOnce } from './indexer.ts';
import { PUBLIC_ROLES, ROLE_LABELS, labelFor, loadKeys, keysExist, resolveActor, publicKey, type RoleName } from './signer.ts';
import {
  campaignDetail,
  campaignSummary,
  getCampaignRow,
  getCampaignMeta,
  getDonations,
  getMilestoneRows,
  getRefunds,
  getStreamsFromChain,
  listCampaignRows,
  refreshAllCampaigns,
  saveCampaignMeta,
  stats,
} from './store.ts';
import type { AuditorQueueItemDTO, CampaignMetaDTO } from '@poi/shared';

function actorOf(req: FastifyRequest, body?: Record<string, unknown>): string | undefined {
  const header = req.headers['x-poi-actor'];
  if (typeof header === 'string' && header) return header;
  if (body && typeof body.actor === 'string') return body.actor;
  return undefined;
}

function intParam(v: unknown, name: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new ActionError(`Invalid ${name}.`, 400);
  return n;
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function buildApp() {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
    bodyLimit: 2 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(','),
    allowedHeaders: ['content-type', 'x-poi-actor'],
  });
  await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024, files: 8 } });

  const fail = (reply: FastifyReply, err: unknown) => {
    const { status, message } = friendlyError(err);
    if (status >= 500) app.log.error(err);
    return reply.code(status).send({ error: message });
  };

  // ------------------------------------------------------------- read API

  app.get('/api/health', async (): Promise<HealthDTO> => {
    let ledger = 0;
    try {
      ledger = await latestLedger();
    } catch {
      /* RPC may be unreachable; health still answers */
    }
    return {
      ok: Boolean(config.contractId),
      network: config.network,
      contractId: config.contractId,
      ...(config.factoryId ? { factoryId: config.factoryId } : {}),
      latestLedger: ledger,
      indexedLedger: Number(getMeta('cursor_ledger') ?? 0),
      assetMode: config.assetMode,
      tokenSymbol: config.tokenSymbol,
    };
  });

  // Factory configuration + live views (the web app offers a "launch via factory" mode).
  app.get('/api/factory', async () => {
    if (!config.factoryId) return { configured: false } as const;
    try {
      const [admin, token, campaignContract, quorum, maxAttempts, initialized] = await Promise.all([
        readViewOn<string>(config.factoryId, 'admin'),
        readViewOn<string>(config.factoryId, 'token'),
        readViewOn<string>(config.factoryId, 'campaign_contract'),
        readViewOn<number>(config.factoryId, 'quorum'),
        readViewOn<number>(config.factoryId, 'max_attempts'),
        readViewOn<boolean>(config.factoryId, 'initialized'),
      ]);
      return {
        configured: true,
        factoryId: config.factoryId,
        initialized: Boolean(initialized),
        admin: String(admin),
        token: String(token),
        campaignContract: String(campaignContract),
        quorum: Number(quorum),
        maxAttempts: Number(maxAttempts),
      };
    } catch (err) {
      return {
        configured: true,
        factoryId: config.factoryId,
        error: friendlyError(err).message,
      };
    }
  });

  app.get('/api/roles', async (): Promise<RoleDTO[]> => {
    if (!keysExist()) return [];
    const keys = loadKeys();
    return PUBLIC_ROLES.map((role) => ({
      // PUBLIC_ROLES never contains 'deployer', so this is always a valid public role.
      role: role as RoleDTO['role'],
      label: ROLE_LABELS[role],
      publicKey: keys[role].public,
      description:
        role === 'ngo'
          ? 'Opens campaigns and submits milestone evidence'
          : role.startsWith('auditor')
            ? 'Reviews evidence and attests approve/reject'
            : 'Gives once or streams; can claim refunds',
    }));
  });

  app.get('/api/stats', async (_req, reply) => {
    try {
      return (await stats()) as StatsDTO;
    } catch (err) {
      return fail(reply, err);
    }
  });

  const CAMPAIGN_STATUSES = ['Active', 'Completed', 'Failed', 'Cancelled', 'Expired'] as const;

  app.get('/api/campaigns', async (req): Promise<CampaignSummaryDTO[]> => {
    const q = req.query as Record<string, string | undefined>;
    // Public listing supports optional NGO + status filters; empty = all campaigns.
    const ngo = q.ngo?.trim();
    const status = q.status?.trim();
    if (status && !(CAMPAIGN_STATUSES as readonly string[]).includes(status)) {
      throw new ActionError(`Invalid status filter. Expected one of: ${CAMPAIGN_STATUSES.join(', ')}.`, 400);
    }
    let rows = listCampaignRows(ngo || undefined);
    if (status) rows = rows.filter((c) => c.status === status);
    return rows.map((c) => campaignSummary(c));
  });

  // Public metadata JSON store: find the campaign a metadata hash belongs to
  // (exact 64-hex match, or a unique prefix of it).
  app.get('/api/metadata', async (req) => {
    const q = req.query as Record<string, string | undefined>;
    const hash = (q.hash ?? '').trim().toLowerCase();
    if (!/^[0-9a-f]{8,64}$/.test(hash)) {
      throw new ActionError('Pass ?hash= as 8-64 lowercase hex characters.', 400);
    }
    const rows = db()
      .prepare('SELECT id FROM campaigns WHERE metadata_hash LIKE ? ORDER BY id ASC')
      .all(`${hash}%`) as Array<{ id: number }>;
    return {
      hash,
      matches: rows.map((r) => ({
        campaignId: r.id,
        meta: getCampaignMeta(r.id),
        explorerUrl: `${config.explorerBase}/contract/${config.contractId}`,
      })),
    };
  });

  // NGO console dashboard: campaigns owned by the caller's NGO identity.
  app.get('/api/ngo/campaigns', async (req, reply) => {
    const actor = actorOf(req);
    let ngoAddress: string;
    try {
      const { role, address } = actorAddress(actor, 'ngo');
      if (role !== 'ngo') throw new ActionError('Switch to the NGO identity to view this console.', 403);
      ngoAddress = address;
    } catch (err) {
      return fail(reply, err);
    }
    if (!keysExist()) return [];
    return listCampaignRows(ngoAddress).map((c) => campaignSummary(c));
  });

  // Auditor console: review queue of campaigns this auditor sits on.
  app.get('/api/auditor/queue', async (req): Promise<AuditorQueueItemDTO[]> => {
    const { role, address } = actorAddress(actorOf(req), 'auditor1');
    if (!role.startsWith('auditor')) {
      throw new ActionError('Switch to an auditor identity to view this console.', 403);
    }
    if (!keysExist()) return [];
    return listCampaignRows()
      .filter((c) => c.status === 'Active' && c.auditors.includes(address))
      .map((c) => {
        const ms = getMilestoneRows(c.id);
        const pending = ms.filter((m) => m.status === 'Pending');
        return {
          campaignId: c.id,
          ngo: c.ngo,
          meta: getCampaignMeta(c.id),
          quorum: c.quorum,
          pending,
          approvedUnreleased: ms.filter((m) => m.status === 'Approved'),
          alreadyAttested: pending.filter((m) => m.approvals.includes(address)).length,
        } satisfies AuditorQueueItemDTO;
      });
  });

  app.get('/api/campaigns/:id', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      let detail = campaignDetail(id);
      if (!detail) {
        // cold index: try to refresh from chain before giving up
        try {
          await syncOnce();
          await refreshAllCampaigns();
        } catch {
          /* ignore */
        }
        detail = campaignDetail(id);
      }
      if (!detail) return reply.code(404).send({ error: 'Campaign not found' });
      const streams = await getStreamsFromChain(id).catch(() => []);
      const out: CampaignDetailDTO = { ...detail, streams };
      return out;
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.get('/api/campaigns/:id/streams', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      return await getStreamsFromChain(id);
    } catch (err) {
      return fail(reply, err);
    }
  });

  // ------------------------------------------------- campaign metadata JSON

  app.get('/api/campaigns/:id/meta', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      const row = getCampaignRow(id);
      if (!row) return reply.code(404).send({ error: 'Campaign not found' });
      return getCampaignMeta(id) as CampaignMetaDTO;
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.put('/api/campaigns/:id/meta', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      const body = (req.body ?? {}) as Record<string, unknown>;
      // Only the owning NGO may edit campaign metadata.
      const { role, address } = actorAddress(actorOf(req, body), 'ngo');
      if (role !== 'ngo') throw new ActionError('Only the NGO identity can edit campaign metadata.', 403);
      const row = getCampaignRow(id);
      if (!row) return reply.code(404).send({ error: 'Campaign not found' });
      if (row.ngo !== address) throw new ActionError('This campaign belongs to a different NGO.', 403);
      const meta: CampaignMetaDTO = {
        title: String(body.title ?? '').trim(),
        summary: String(body.summary ?? '').trim(),
        location: String(body.location ?? '').trim(),
        category: String(body.category ?? '').trim(),
        imageUrl: String(body.imageUrl ?? '').trim(),
        ngoName: String(body.ngoName ?? '').trim(),
        milestones: Array.isArray(body.milestones)
          ? (body.milestones as Array<Record<string, unknown>>).map((m) => ({
              title: String(m.title ?? '').trim(),
              description: String(m.description ?? '').trim(),
              requirement: String(m.requirement ?? '').trim(),
            }))
          : [],
      };
      if (!meta.title) throw new ActionError('Title is required.');
      saveCampaignMeta(id, meta);
      return getCampaignMeta(id) as CampaignMetaDTO;
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.get('/api/donors/:address', async (req, reply) => {
    const address = String((req.params as Record<string, unknown>).address ?? '');
    if (!/^G[A-Z2-7]{55}$/.test(address)) return reply.code(400).send({ error: 'Invalid Stellar address' });
    const donations = getDonations(undefined, address);
    const refunds = getRefunds(undefined, address);
    const rows = listCampaignRows();
    let donated = 0n;
    let refunded = 0n;
    let activeLocked = 0n;
    for (const d of donations) donated += BigInt(d.amount);
    for (const r of refunds) refunded += BigInt(r.amount);
    for (const c of rows) {
      if (c.status !== 'Active') continue;
      if (donations.some((d) => d.campaignId === c.id)) {
        // donor's share of what is still locked is bounded by campaign balance; exact per-donor
        // accounting is on-chain in claim_refund, this is a display estimate
        activeLocked += BigInt(c.balance);
      }
    }
    const out: DonorPortfolioDTO = {
      address,
      label: labelFor(address),
      donations,
      refunds,
      totals: {
        donated: donated.toString(),
        refunded: refunded.toString(),
        activeLocked: activeLocked.toString(),
      },
    };
    return out;
  });

  app.get('/api/evidence/:hash/file', async (req, reply) => {
    const hash = String((req.params as Record<string, unknown>).hash ?? '');
    if (!/^[0-9a-f]{64}$/.test(hash)) return reply.code(400).send({ error: 'Invalid hash' });
    if (!fs.existsSync(config.evidenceDir)) return reply.code(404).send({ error: 'No evidence store yet' });
    for (const cid of fs.readdirSync(config.evidenceDir)) {
      const dir = path.join(config.evidenceDir, cid);
      if (!fs.statSync(dir).isDirectory()) continue;
      const match = fs.readdirSync(dir).find((f) => f.startsWith(hash));
      if (match) {
        const full = path.join(dir, match);
        const ext = path.extname(match).toLowerCase();
        const mime =
          ext === '.png'
            ? 'image/png'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.webp'
                ? 'image/webp'
                : ext === '.pdf'
                  ? 'application/pdf'
                  : ext === '.json'
                    ? 'application/json'
                    : ext === '.txt' || ext === '.md'
                      ? 'text/plain; charset=utf-8'
                      : 'application/octet-stream';
        reply.header('content-type', mime);
        reply.header('cache-control', 'public, max-age=31536000, immutable');
        reply.header('x-content-sha256', hash);
        return reply.send(fs.createReadStream(full));
      }
    }
    return reply.code(404).send({ error: 'Evidence file is not in the local store (only its hash is on-chain).' });
  });

  app.get('/api/export/donations.csv', async (req, reply) => {
    const q = req.query as Record<string, string | undefined>;
    const campaignId = q.campaignId ? Number(q.campaignId) : undefined;
    const rows = getDonations(campaignId);
    const campaigns = new Map(listCampaignRows().map((c) => [c.id, c]));
    const header = [
      'campaign_id',
      'campaign_goal_stroops',
      'campaign_status',
      'donor',
      'donor_label',
      'kind',
      'amount_stroops',
      'amount_display',
      'token_symbol',
      'stream_duration_secs',
      'tx_hash',
      'ledger',
      'timestamp_utc',
      'explorer_url',
    ];
    const lines = [header.join(',')];
    for (const d of rows) {
      const c = campaigns.get(d.campaignId);
      lines.push(
        [
          d.campaignId,
          c?.goal ?? '',
          c?.status ?? '',
          d.donor,
          d.donorLabel ?? '',
          d.kind,
          d.amount,
          formatAmount(d.amount, config.tokenDecimals, config.tokenDecimals),
          config.tokenSymbol,
          d.duration ?? '',
          d.txHash,
          d.ledger,
          new Date(d.createdAt * 1000).toISOString(),
          `${config.explorerBase}/tx/${d.txHash}`,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    reply.header('content-type', 'text/csv; charset=utf-8');
    reply.header(
      'content-disposition',
      `attachment; filename="proof-of-impact-donations-${campaignId ?? 'all'}.csv"`,
    );
    return reply.send(lines.join('\n') + '\n');
  });

  // ------------------------------------------------------------ write API

  app.post('/api/sync', async () => {
    const res = await syncOnce();
    return { ...res, indexer: indexerStatus() };
  });

  app.post('/api/campaigns', async (req, reply) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      return await createCampaign({
        ...(body as object),
        actor: actorOf(req, body),
      } as Parameters<typeof createCampaign>[0]);
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/donate', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      const body = (req.body ?? {}) as Record<string, unknown>;
      return await donate(id, String(body.amount ?? ''), actorOf(req, body));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/stream', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      const body = (req.body ?? {}) as Record<string, unknown>;
      return await streamDonate(
        id,
        String(body.amount ?? ''),
        Number(body.durationSecs ?? 0),
        actorOf(req, body),
      );
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/milestones/:idx/evidence', async (req, reply) => {
    try {
      const params = req.params as Record<string, unknown>;
      const id = intParam(params.id, 'campaign id');
      const idx = intParam(params.idx, 'milestone index');
      if (!req.isMultipart()) throw new ActionError('Use multipart/form-data with at least one file.');
      const files: UploadedFile[] = [];
      let note = '';
      let actor: string | undefined = actorOf(req);
      for await (const part of req.parts()) {
        if (part.type === 'file') {
          const buffer = await part.toBuffer();
          if (buffer.length > 0) files.push({ buffer, filename: part.filename || 'evidence.bin', mime: part.mimetype });
        } else if (part.fieldname === 'note') {
          note = String(part.value ?? '');
        } else if (part.fieldname === 'actor') {
          actor = String(part.value ?? actor ?? '');
        }
      }
      return await submitEvidence(id, idx, files, note, actor);
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/milestones/:idx/attest', async (req, reply) => {
    try {
      const params = req.params as Record<string, unknown>;
      const id = intParam(params.id, 'campaign id');
      const idx = intParam(params.idx, 'milestone index');
      const body = (req.body ?? {}) as Record<string, unknown>;
      return await attest(id, idx, Boolean(body.approve), String(body.reason ?? ''), actorOf(req, body));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/milestones/:idx/release', async (req, reply) => {
    try {
      const params = req.params as Record<string, unknown>;
      const id = intParam(params.id, 'campaign id');
      const idx = intParam(params.idx, 'milestone index');
      const body = (req.body ?? {}) as Record<string, unknown>;
      return await releaseMilestone(id, idx, actorOf(req, body));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/cancel', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      return await cancelCampaign(id, actorOf(req, req.body as Record<string, unknown>));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/expire', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      return await expireCampaign(id, actorOf(req, req.body as Record<string, unknown>));
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/campaigns/:id/refund', async (req, reply) => {
    try {
      const id = intParam((req.params as Record<string, unknown>).id, 'campaign id');
      return await claimRefund(id, actorOf(req, req.body as Record<string, unknown>));
    } catch (err) {
      return fail(reply, err);
    }
  });

  // ---------------------------------------------------------- judge tools

  app.post('/api/judge/seed', async (req, reply) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const mod = await import('./seed.ts');
      const result = await mod.runSeed({ force: Boolean(body.force) });
      return result;
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.post('/api/judge/resync', async (_req, reply) => {
    try {
      resetDb();
      const campaigns = await refreshAllCampaigns();
      await syncOnce();
      return { ok: true, campaigns };
    } catch (err) {
      return fail(reply, err);
    }
  });

  app.setErrorHandler((err, _req, reply) => {
    return fail(reply, err);
  });

  return app;
}

export { actorAddress, getCampaignRow };
