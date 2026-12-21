import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.ts';

const SCHEMA = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);

CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY,
  ngo TEXT NOT NULL,
  token TEXT NOT NULL,
  goal TEXT NOT NULL,
  deadline INTEGER NOT NULL,
  metadata_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  deposited TEXT NOT NULL DEFAULT '0',
  released TEXT NOT NULL DEFAULT '0',
  refunded TEXT NOT NULL DEFAULT '0',
  verified_total TEXT NOT NULL DEFAULT '0',
  one_time_total TEXT NOT NULL DEFAULT '0',
  quorum INTEGER NOT NULL DEFAULT 2,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  milestone_count INTEGER NOT NULL DEFAULT 0,
  released_count INTEGER NOT NULL DEFAULT 0,
  donor_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT 0,
  refund_open_at INTEGER NOT NULL DEFAULT 0,
  refund_pool TEXT NOT NULL DEFAULT '0',
  refund_weight TEXT NOT NULL DEFAULT '0',
  vested TEXT NOT NULL DEFAULT '0',
  available TEXT NOT NULL DEFAULT '0',
  balance TEXT NOT NULL DEFAULT '0',
  auditors TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS campaign_meta (
  campaign_id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  ngo_name TEXT NOT NULL DEFAULT '',
  milestones TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS milestones (
  campaign_id INTEGER NOT NULL,
  idx INTEGER NOT NULL,
  amount TEXT NOT NULL,
  requirement_hash TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  evidence_hash TEXT,
  note_hash TEXT,
  approvals TEXT NOT NULL DEFAULT '[]',
  rejections TEXT NOT NULL DEFAULT '[]',
  submitted_at INTEGER NOT NULL DEFAULT 0,
  released_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, idx)
);

CREATE TABLE IF NOT EXISTS evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  milestone_idx INTEGER NOT NULL,
  hash TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  uploader TEXT NOT NULL DEFAULT '',
  tx_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS evidence_campaign ON evidence(campaign_id, milestone_idx);

CREATE TABLE IF NOT EXISTS attestations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  milestone_idx INTEGER NOT NULL,
  auditor TEXT NOT NULL,
  approve INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  reason_hash TEXT NOT NULL DEFAULT '',
  tx_hash TEXT NOT NULL UNIQUE,
  ledger INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attestations_campaign ON attestations(campaign_id, milestone_idx);

CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  donor TEXT NOT NULL,
  amount TEXT NOT NULL,
  kind TEXT NOT NULL,
  stream_id INTEGER,
  duration INTEGER,
  tx_hash TEXT NOT NULL UNIQUE,
  ledger INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS donations_campaign ON donations(campaign_id);
CREATE INDEX IF NOT EXISTS donations_donor ON donations(donor);

CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  donor TEXT NOT NULL,
  amount TEXT NOT NULL,
  tx_hash TEXT NOT NULL UNIQUE,
  ledger INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS refunds_campaign ON refunds(campaign_id);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  ledger INTEGER NOT NULL,
  tx_hash TEXT NOT NULL,
  topic TEXT NOT NULL,
  campaign_id INTEGER,
  payload TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  closed_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS events_campaign ON events(campaign_id, ledger);

CREATE TABLE IF NOT EXISTS txlog (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  campaign_id INTEGER,
  actor TEXT,
  status TEXT NOT NULL,
  ledger INTEGER NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
`;

let instance: DatabaseSync | null = null;

export function db(): DatabaseSync {
  if (instance) return instance;
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const handle = new DatabaseSync(config.dbPath);
  handle.exec(SCHEMA);
  instance = handle;
  return handle;
}

export function getMeta(k: string): string | null {
  const row = db().prepare('SELECT v FROM meta WHERE k = ?').get(k) as { v: string } | undefined;
  return row?.v ?? null;
}

export function setMeta(k: string, v: string): void {
  db()
    .prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
    .run(k, v);
}

/** Wipe the chain-derived projection. Off-chain campaign metadata survives. */
export function resetDb(): void {
  const handle = db();
  for (const table of [
    'campaigns',
    'milestones',
    'evidence',
    'attestations',
    'donations',
    'refunds',
    'events',
    'txlog',
    'meta',
  ]) {
    handle.exec(`DELETE FROM ${table}`);
  }
}
