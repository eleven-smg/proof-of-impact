/**
 * P4-T1 NGO console + REST API tests.
 *
 * These run fully offline: an isolated temp data dir, a generated demo
 * keyring, and campaign/donation rows seeded straight into SQLite. No
 * network and no deployed contract are touched (CONTRACT_ID is empty, so
 * every chain read short-circuits and the routes degrade gracefully).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// --- isolated environment, set BEFORE the backend modules are imported -----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-api-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'poi.sqlite');
process.env.KEYS_PATH = path.join(tmp, 'keys.json');
process.env.CONTRACT_ID = '';
process.env.TOKEN_ID = '';
process.env.FACTORY_ID = '';
process.env.LOG_LEVEL = 'silent';

const OTHER_NGO = `G${'B'.repeat(55)}`; // distinct, well-formed but foreign NGO

let app: Awaited<ReturnType<typeof buildApp>>;
let buildApp: typeof import('../src/app.ts').buildApp;
let ngoAddress: string;
let donorAddress: string;
let auditor1Address: string;
let auditor2Address: string;

before(async () => {
  const signer = await import('../src/signer.ts');
  const ring = signer.generateKeys();
  signer.writeKeys(ring);
  ngoAddress = signer.publicKey('ngo');
  donorAddress = signer.publicKey('donor');
  auditor1Address = signer.publicKey('auditor1');
  auditor2Address = signer.publicKey('auditor2');

  const { db } = await import('../src/db.ts');
  const insertCampaign = db().prepare(
    `INSERT INTO campaigns (id, ngo, token, goal, deadline, metadata_hash, status)
     VALUES (?,?,?,?,?,?,?)`,
  );
  insertCampaign.run(1, ngoAddress, 'TOKEN', '1000000', 4102444800, 'a'.repeat(64), 'Active');
  insertCampaign.run(2, OTHER_NGO, 'TOKEN', '2000000', 4102444800, 'b'.repeat(64), 'Active');

  // campaign 3: owned by our NGO with auditor1 on a 1-of-1 panel and a
  // milestone awaiting attestation — feeds the auditor console queue tests.
  db()
    .prepare(
      `INSERT INTO campaigns (id, ngo, token, goal, deadline, metadata_hash, status, quorum, milestone_count, auditors)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      3,
      ngoAddress,
      'TOKEN',
      '500000',
      4102444800,
      'c'.repeat(64),
      'Active',
      1,
      1,
      JSON.stringify([auditor1Address]),
    );
  db()
    .prepare(
      `INSERT INTO milestones (campaign_id, idx, amount, requirement_hash, status, approvals, rejections)
       VALUES (?,?,?,?,?,?,?)`,
    )
    .run(3, 0, '500000', 'd'.repeat(64), 'Pending', '[]', '[]');

  db()
    .prepare(
      `INSERT INTO donations (campaign_id, donor, amount, kind, tx_hash, ledger, created_at)
       VALUES (?,?,?,?,?,?,?)`,
    )
    .run(1, donorAddress, '500000', 'once', 'DONORTX1', 100, 1_700_000_000);
  db()
    .prepare(
      `INSERT INTO refunds (campaign_id, donor, amount, tx_hash, ledger, created_at)
       VALUES (?,?,?,?,?,?)`,
    )
    .run(1, donorAddress, '100000', 'REFUNDTX1', 101, 1_700_000_100);

  const appMod = await import('../src/app.ts');
  buildApp = appMod.buildApp;
  app = await buildApp();
});

after(async () => {
  if (app) await app.close();
  // Best-effort: the SQLite handle may still be open on Windows, which makes
  // unlink fail with EPERM. The OS reclaims os.tmpdir() eventually.
  try {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 2, retryDelay: 50 });
  } catch {
    /* ignore */
  }
});

// ------------------------------------------------------------- store layer

test('listCampaignRows returns every campaign when no actor filter', async () => {
  const { listCampaignRows } = await import('../src/store.ts');
  const rows = listCampaignRows();
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.id).sort(), [1, 2, 3]);
});

test('listCampaignRows(ngo) filters to campaigns owned by that NGO', async () => {
  const { listCampaignRows } = await import('../src/store.ts');
  const rows = listCampaignRows(ngoAddress);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.id).sort(), [1, 3]);
  assert.ok(rows.every((r) => r.ngo === ngoAddress));
});

test('getCampaignRow enforces NGO ownership', async () => {
  const { getCampaignRow } = await import('../src/store.ts');
  assert.ok(getCampaignRow(1, ngoAddress));
  assert.equal(getCampaignRow(2, ngoAddress), null); // other NGO's campaign
  assert.ok(getCampaignRow(1)); // no filter -> visible
});

test('campaign meta save/get round-trips through the JSON store', async () => {
  const { saveCampaignMeta, getCampaignMeta } = await import('../src/store.ts');
  const meta = {
    title: 'Clean Water for Kandi',
    summary: 'Borehole repair + filter distribution',
    location: 'Kandi, Burkina Faso',
    category: 'Water',
    imageUrl: '',
    ngoName: 'Solar Future Collective',
    milestones: [{ title: 'Drill', description: 'd', requirement: 'r' }],
  };
  saveCampaignMeta(1, meta);
  const got = getCampaignMeta(1);
  assert.equal(got.title, meta.title);
  assert.equal(got.location, meta.location);
  assert.equal(got.milestones.length, 1);
  assert.equal(got.milestones[0]!.title, 'Drill');
});

test('getCampaignMeta returns safe defaults for an unknown campaign', async () => {
  const { getCampaignMeta } = await import('../src/store.ts');
  const meta = getCampaignMeta(999);
  assert.equal(meta.title, 'Untitled campaign');
  assert.deepEqual(meta.milestones, []);
});

// --------------------------------------------------------------- read API

test('GET /api/campaigns lists all campaigns', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/campaigns' });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.length, 3);
});

test('GET /api/campaigns?ngo=<addr> filters by owning NGO', async () => {
  const res = await app.inject({ method: 'GET', url: `/api/campaigns?ngo=${encodeURIComponent(ngoAddress)}` });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.length, 2);
  assert.deepEqual(body.map((b: { campaign: { id: number } }) => b.campaign.id).sort(), [1, 3]);
});

test('GET /api/campaigns/:id returns a detail payload', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/campaigns/1' });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.campaign.id, 1);
  assert.ok(Array.isArray(body.milestones));
  assert.ok(Array.isArray(body.donations));
  assert.equal(body.donations.length, 1);
});

test('GET /api/campaigns/:id 404s for an unknown campaign', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/campaigns/999' });
  assert.equal(res.statusCode, 404);
});

test('GET /api/campaigns/:id/meta returns stored metadata', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/campaigns/1/meta' });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(typeof body.title, 'string');
});

test('GET /api/ngo/campaigns requires the NGO identity', async () => {
  const forbidden = await app.inject({
    method: 'GET',
    url: '/api/ngo/campaigns',
    headers: { 'x-poi-actor': 'donor' },
  });
  assert.equal(forbidden.statusCode, 403);

  const ok = await app.inject({
    method: 'GET',
    url: '/api/ngo/campaigns',
    headers: { 'x-poi-actor': 'ngo' },
  });
  assert.equal(ok.statusCode, 200);
  const body = ok.json();
  assert.equal(body.length, 2);
  assert.ok(body.every((b: { campaign: { ngo: string } }) => b.campaign.ngo === ngoAddress));
});

// ------------------------------------------------------- auditor console

test('GET /api/auditor/queue shows only campaigns the auditor sits on', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/auditor/queue',
    headers: { 'x-poi-actor': 'auditor1' },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.length, 1);
  assert.equal(body[0].campaignId, 3);
  assert.equal(body[0].quorum, 1);
  assert.equal(body[0].pending.length, 1);
  assert.equal(body[0].pending[0].status, 'Pending');
  assert.equal(body[0].alreadyAttested, 0);
});

test('GET /api/auditor/queue is empty for an auditor off the panel', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/auditor/queue',
    headers: { 'x-poi-actor': 'auditor2' },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().length, 0);
});

test('GET /api/auditor/queue rejects non-auditor actors', async () => {
  const res = await app.inject({
    method: 'GET',
    url: '/api/auditor/queue',
    headers: { 'x-poi-actor': 'donor' },
  });
  assert.equal(res.statusCode, 403);
});

// ------------------------------------------------- public portal (P4-T3)

test('GET /api/metadata?hash=<prefix> finds the campaign by metadata hash', async () => {
  // campaign 1 was seeded with metadata_hash 'a'.repeat(64)
  const res = await app.inject({ method: 'GET', url: '/api/metadata?hash=aaaaaaaa' });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.hash, 'aaaaaaaa');
  assert.equal(body.matches.length, 1);
  assert.equal(body.matches[0].campaignId, 1);
  assert.equal(typeof body.matches[0].meta.title, 'string');
});

test('GET /api/metadata?hash=<full 64-hex> exact-matches', async () => {
  const res = await app.inject({ method: 'GET', url: `/api/metadata?hash=${'c'.repeat(64)}` });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.matches.length, 1);
  assert.equal(body.matches[0].campaignId, 3);
});

test('GET /api/metadata?hash=<no match> returns empty matches', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/metadata?hash=deadbeef' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().matches.length, 0);
});

test('GET /api/metadata rejects malformed or missing hashes', async () => {
  const bad = await app.inject({ method: 'GET', url: '/api/metadata?hash=zzz' });
  assert.equal(bad.statusCode, 400);
  const missing = await app.inject({ method: 'GET', url: '/api/metadata' });
  assert.equal(missing.statusCode, 400);
});

test('GET /api/campaigns?status= filters and validates', async () => {
  const active = await app.inject({ method: 'GET', url: '/api/campaigns?status=Active' });
  assert.equal(active.statusCode, 200);
  assert.equal(active.json().length, 3);

  const done = await app.inject({ method: 'GET', url: '/api/campaigns?status=Completed' });
  assert.equal(done.statusCode, 200);
  assert.equal(done.json().length, 0);

  const bogus = await app.inject({ method: 'GET', url: '/api/campaigns?status=Bogus' });
  assert.equal(bogus.statusCode, 400);
});

test('GET /api/campaigns combines ngo + status filters', async () => {
  const res = await app.inject({
    method: 'GET',
    url: `/api/campaigns?ngo=${encodeURIComponent(ngoAddress)}&status=Active`,
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().length, 2);
});

test('GET /api/donors/:address returns portfolio with donations and refunds', async () => {
  const res = await app.inject({ method: 'GET', url: `/api/donors/${donorAddress}` });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.address, donorAddress);
  assert.equal(body.donations.length, 1);
  assert.equal(body.refunds.length, 1);
  assert.equal(body.totals.donated, '500000');
  assert.equal(body.totals.refunded, '100000');
});

test('GET /api/donors/:address rejects a malformed address', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/donors/not-a-stellar-address' });
  assert.equal(res.statusCode, 400);
});

test('GET /api/export/donations.csv returns a well-formed CSV', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/export/donations.csv' });
  assert.equal(res.statusCode, 200);
  assert.match(String(res.headers['content-type']), /text\/csv/);
  const lines = res.body.trim().split('\n');
  assert.ok(lines[0]!.startsWith('campaign_id,'));
  assert.ok(lines.length >= 2, 'expected a header plus at least one row');
  assert.ok(lines[1]!.includes(donorAddress));
});

test('GET /api/export/donations.csv?campaignId= filters rows', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/export/donations.csv?campaignId=2' });
  assert.equal(res.statusCode, 200);
  const lines = res.body.trim().split('\n');
  assert.equal(lines.length, 1, 'campaign 2 has no donations -> header only');
});

// --------------------------------------------------------- metadata writes

test('PUT /api/campaigns/:id/meta lets the owning NGO edit metadata', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/campaigns/1/meta',
    headers: { 'x-poi-actor': 'ngo', 'content-type': 'application/json' },
    payload: {
      title: 'Updated Title',
      summary: 'new summary',
      location: 'nowhere',
      category: 'Education',
      imageUrl: '',
      ngoName: 'Solar Future Collective',
      milestones: [{ title: 'M1', description: '', requirement: '' }],
    },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.title, 'Updated Title');
  assert.equal(body.category, 'Education');
});

test('PUT /api/campaigns/:id/meta rejects a non-NGO actor', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/campaigns/1/meta',
    headers: { 'x-poi-actor': 'donor', 'content-type': 'application/json' },
    payload: { title: 'nope' },
  });
  assert.equal(res.statusCode, 403);
});

test('PUT /api/campaigns/:id/meta rejects editing a foreign campaign', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/campaigns/2/meta',
    headers: { 'x-poi-actor': 'ngo', 'content-type': 'application/json' },
    payload: { title: 'hijack' },
  });
  assert.equal(res.statusCode, 403);
});

test('PUT /api/campaigns/:id/meta requires a title', async () => {
  const res = await app.inject({
    method: 'PUT',
    url: '/api/campaigns/1/meta',
    headers: { 'x-poi-actor': 'ngo', 'content-type': 'application/json' },
    payload: { title: '   ' },
  });
  assert.equal(res.statusCode, 400);
});

// ------------------------------------------------------------ factory launch

test('GET /api/factory reports not configured when FACTORY_ID is empty', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/factory' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { configured: false });
});

test('POST /api/campaigns?viaFactory rejects when no factory is configured', async () => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/campaigns',
    headers: { 'x-poi-actor': 'ngo', 'content-type': 'application/json' },
    payload: {
      title: 'Factory-launched campaign',
      goal: '100',
      deadline: Math.floor(Date.now() / 1000) + 3600,
      milestones: [{ title: 'M1', description: '', requirement: '', amount: '100' }],
      auditors: ['auditor1'],
      quorum: 1,
      maxAttempts: 2,
      viaFactory: true,
    },
  });
  assert.equal(res.statusCode, 400);
  assert.match(res.json().error, /Factory is not configured/);
});