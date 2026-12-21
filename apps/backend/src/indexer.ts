import { scValToNative, type rpc } from '@stellar/stellar-sdk';
import { config } from './config.ts';
import { bigStr, hexOf, latestLedger, numOf, server, sleep } from './chain.ts';
import { db, getMeta, setMeta } from './db.ts';
import { refreshCampaign } from './store.ts';

type Arr = unknown[];

function arr(v: unknown): Arr {
  if (Array.isArray(v)) return v;
  if (v == null) return [];
  return [v];
}

function rpcFilters() {
  return [{ type: 'contract' as const, contractIds: [config.contractId] }];
}

let syncing = false;
let lastError: string | null = null;

export function indexerStatus() {
  return {
    running: syncing,
    lastError,
    cursor: getMeta('events_cursor'),
    indexedLedger: Number(getMeta('cursor_ledger') ?? 0),
    indexedAt: Number(getMeta('indexed_at') ?? 0),
  };
}

/**
 * Pull new contract events since the stored cursor and project them into
 * SQLite. The projection is a cache: the contract remains the source of truth,
 * and every touched campaign is re-read from chain right after.
 */
export async function syncOnce(): Promise<{ events: number; campaigns: number[] }> {
  if (!config.contractId) return { events: 0, campaigns: [] };
  if (syncing) return { events: 0, campaigns: [] };
  syncing = true;
  try {
    const latest = await latestLedger();
    let cursor = getMeta('events_cursor');
    const collected: rpc.Api.EventResponse[] = [];

    for (let page = 0; page < 20; page++) {
      const opts = cursor
        ? { cursor, filters: rpcFilters(), limit: 100 }
        : { startLedger: Math.max(1, latest - 17_000), filters: rpcFilters(), limit: 100 };
      const res = await server.getEvents(opts);
      collected.push(...res.events);
      if (res.cursor) {
        cursor = res.cursor;
        setMeta('events_cursor', cursor);
      }
      if (res.events.length < 100) break;
    }

    const touched = new Set<number>();
    for (const ev of collected) {
      try {
        projectEvent(ev, touched);
      } catch (err) {
        console.error('[indexer] failed to project event', ev.id, err);
      }
    }

    for (const id of touched) {
      try {
        await refreshCampaign(id);
      } catch (err) {
        console.error(`[indexer] refresh campaign ${id} failed:`, (err as Error).message);
      }
    }

    setMeta('cursor_ledger', String(latest));
    setMeta('indexed_at', String(Date.now()));
    lastError = null;
    return { events: collected.length, campaigns: [...touched] };
  } catch (err) {
    lastError = (err as Error).message;
    console.error('[indexer] sync failed:', lastError);
    return { events: 0, campaigns: [] };
  } finally {
    syncing = false;
  }
}

function projectEvent(ev: rpc.Api.EventResponse, touched: Set<number>): void {
  const topics = (ev.topic ?? []).map((t) => scValToNative(t));
  if (topics[0] !== 'camp') return;
  const kind = String(topics[1] ?? '');
  const v = arr(scValToNative(ev.value));
  const closedAt = Math.floor(new Date(ev.ledgerClosedAt).getTime() / 1000) || 0;

  const campaignId = v[0] != null ? numOf(v[0]) : null;
  const insertEvent = db().prepare(
    `INSERT OR IGNORE INTO events (id, ledger, tx_hash, topic, campaign_id, payload, summary, closed_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  );

  let summary = kind;
  const amounts = (x: unknown) => bigStr(x);
  const who = (x: unknown) => String(x ?? '');

  switch (kind) {
    case 'created': {
      summary = `Campaign #${campaignId} opened · goal ${amounts(v[2])} · ${numOf(v[4])} milestones`;
      break;
    }
    case 'donated': {
      const donor = who(v[1]);
      const amount = amounts(v[2]);
      summary = `Donation of ${amount} stroops from ${donor.slice(0, 6)}…`;
      db()
        .prepare(
          `INSERT OR IGNORE INTO donations (campaign_id, donor, amount, kind, tx_hash, ledger, created_at)
           VALUES (?,?,?,?,?,?,?)`,
        )
        .run(campaignId!, donor, amount, 'once', ev.txHash, ev.ledger, closedAt);
      break;
    }
    case 'stream': {
      const donor = who(v[1]);
      const streamId = numOf(v[2]);
      const total = amounts(v[3]);
      const duration = numOf(v[4]);
      summary = `Stream #${streamId}: ${total} stroops vesting over ${duration}s from ${donor.slice(0, 6)}…`;
      db()
        .prepare(
          `INSERT OR IGNORE INTO donations (campaign_id, donor, amount, kind, stream_id, duration, tx_hash, ledger, created_at)
           VALUES (?,?,?,?,?,?,?,?,?)`,
        )
        .run(campaignId!, donor, total, 'stream', streamId, duration, ev.txHash, ev.ledger, closedAt);
      break;
    }
    case 'evidence': {
      summary = `Evidence submitted for milestone ${numOf(v[1]) + 1} (attempt ${numOf(v[2])}) · hash ${hexOf(v[3]).slice(0, 12)}…`;
      break;
    }
    case 'approved': {
      summary = `Milestone ${numOf(v[1]) + 1} approved by quorum (${numOf(v[3])} auditors) · ${amounts(v[2])} stroops cleared to release`;
      break;
    }
    case 'rejected': {
      summary = `Milestone ${numOf(v[1]) + 1} rejected at quorum (attempt ${numOf(v[2])}) · returned to NGO`;
      break;
    }
    case 'failed': {
      summary = `Milestone ${numOf(v[1]) + 1} failed after ${numOf(v[2])} attempts · campaign failed, refunds open`;
      break;
    }
    case 'release': {
      summary = `Milestone ${numOf(v[1]) + 1} released · ${amounts(v[2])} stroops paid to NGO`;
      break;
    }
    case 'complete': {
      summary = `Campaign completed · ${amounts(v[1])} stroops released in total`;
      break;
    }
    case 'cancel': {
      summary = `Campaign cancelled by NGO · ${amounts(v[1])} stroops refundable`;
      break;
    }
    case 'expired': {
      summary = `Deadline passed · ${amounts(v[1])} stroops refundable`;
      break;
    }
    case 'refund': {
      const donor = who(v[1]);
      const payout = amounts(v[2]);
      summary = `Refund of ${payout} stroops paid to ${donor.slice(0, 6)}…`;
      db()
        .prepare(
          `INSERT OR IGNORE INTO refunds (campaign_id, donor, amount, tx_hash, ledger, created_at)
           VALUES (?,?,?,?,?,?)`,
        )
        .run(campaignId!, donor, payout, ev.txHash, ev.ledger, closedAt);
      break;
    }
    case 'attest': {
      const auditor = who(v[2]);
      const approve = Boolean(v[3]);
      const reasonHash = hexOf(v[4]);
      summary = `Auditor ${auditor.slice(0, 6)}… ${approve ? 'approved' : 'rejected'} milestone ${numOf(v[1]) + 1}`;
      db()
        .prepare(
          `INSERT OR IGNORE INTO attestations (campaign_id, milestone_idx, auditor, approve, reason_hash, tx_hash, ledger, created_at)
           VALUES (?,?,?,?,?,?,?,?)`,
        )
        .run(campaignId!, numOf(v[1]), auditor, approve ? 1 : 0, reasonHash, ev.txHash, ev.ledger, closedAt);
      break;
    }
    default:
      break;
  }

  insertEvent.run(
    ev.id,
    ev.ledger,
    ev.txHash,
    `${kind}`,
    campaignId,
    JSON.stringify(v.map((x) => (typeof x === 'bigint' ? x.toString() : x))),
    summary,
    closedAt,
  );
  if (campaignId != null) touched.add(campaignId);
}

/** Background loop. Safe to call multiple times (single timer). */
export function startIndexer(): void {
  const loop = async () => {
    await syncOnce();
    await sleep(config.indexIntervalMs);
    loop();
  };
  void loop();
}
