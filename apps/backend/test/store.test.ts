/**
 * Store projection tests.
 *
 * Runs fully offline against an isolated temp data dir: generated demo keys,
 * campaigns/milestones/evidence/attestations/donations/refunds/events seeded
 * straight into SQLite. CONTRACT_ID is empty so any chain read short-circuits.
 * Covers the read-model mappers behind the REST API and the static snapshot.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-store-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'poi.sqlite');
process.env.KEYS_PATH = path.join(tmp, 'keys.json');
process.env.CONTRACT_ID = '';
process.env.TOKEN_ID = '';
process.env.FACTORY_ID = '';
process.env.LOG_LEVEL = 'silent';

const OTHER_NGO = `G${'B'.repeat(55)}`;
const H1 = '11'.repeat(32);
const H2 = '22'.repeat(32);

let store: typeof import('../src/store.ts');
let signer: typeof import('../src/signer.ts');
let ngoAddress: string;
let donorAddress: string;
let donor2Address: string;
let auditor1Address: string;
let auditor2Address: string;

before(async () => {
  signer = await import('../src/signer.ts');
  const ring = signer.generateKeys();
  signer.writeKeys(ring);
  ngoAddress = signer.publicKey('ngo');
  donorAddress = signer.publicKey('donor');
  donor2Address = signer.publicKey('donor2');
  auditor1Address = signer.publicKey('auditor1');
  auditor2Address = signer.publicKey('auditor2');

  const { db } = await import('../src/db.ts');
  const handle = db();

  const insertCampaign = handle.prepare(
    `INSERT INTO campaigns (id, ngo, token, goal, deadline, metadata_hash, status, deposited, released,
       refunded, verified_total, one_time_total, quorum, max_attempts, milestone_count, released_count,
       donor_count, created_at, refund_open_at, refund_pool, refund_weight, vested, available, balance,
       auditors, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  insertCampaign.run(
    10, ngoAddress, 'TOKEN', '1000', 4102444800, 'a'.repeat(64), 'Active', '600', '200',
    '0', '400', '500', 2, 3, 3, 1, 2, 100, 0, '0', '0', '250', '200', '400',
    JSON.stringify([auditor1Address, auditor2Address]), 100,
  );
  insertCampaign.run(
    11, OTHER_NGO, 'TOKEN', '2000', 4102444800, 'b'.repeat(64), 'Failed', '300', '0',
    '300', '0', '0', 2, 3, 1, 0, 1, 200, 250, '300', '300', '0', '0', '0',
    '[]', 200,
  );

  const insertMilestone = handle.prepare(
    `INSERT INTO milestones (campaign_id, idx, amount, requirement_hash, status, attempts, approvals,
       rejections, submitted_at, released_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  );
  insertMilestone.run(10, 0, '200', 'c'.repeat(64), 'Released', 1, '["aud1","aud2"]', '[]', 110, 120);
  insertMilestone.run(10, 1, '200', 'd'.repeat(64), 'Pending', 1, '[]', '[]', 130, 0);
  insertMilestone.run(10, 2, '600', 'e'.repeat(64), 'Locked', 0, '[]', '[]', 0, 0);
  insertMilestone.run(11, 0, '300', 'f'.repeat(64), 'Failed', 2, '[]', '[]', 210, 0);

  const insertEvidence = handle.prepare(
    `INSERT INTO evidence (campaign_id, milestone_idx, hash, filename, mime, size, note, uploader, tx_hash, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  );
  insertEvidence.run(10, 0, H1, 'receipt.pdf', 'application/pdf', 500, 'M1 receipt', ngoAddress, 'EVTX1', 111);
  insertEvidence.run(10, 1, H2, 'photos.pdf', 'application/pdf', 1234, 'M2 photos', ngoAddress, 'EVTX2', 131);

  const insertAttestation = handle.prepare(
    `INSERT INTO attestations (campaign_id, milestone_idx, auditor, approve, reason, reason_hash, tx_hash, ledger, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  insertAttestation.run(10, 0, auditor1Address, 1, 'verified', 'r1', 'ATT1', 121, 121);
  insertAttestation.run(10, 0, auditor2Address, 1, 'ok', 'r2', 'ATT2', 122, 122);

  const insertDonation = handle.prepare(
    `INSERT INTO donations (campaign_id, donor, amount, kind, stream_id, duration, tx_hash, ledger, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  insertDonation.run(10, donorAddress, '400', 'once', null, null, 'DON1', 110, 110);
  insertDonation.run(10, donor2Address, '200', 'stream', 0, 900, 'DON2', 111, 111);
  insertDonation.run(11, donorAddress, '300', 'once', null, null, 'DON3', 210, 210);

  handle
    .prepare(
      `INSERT INTO refunds (campaign_id, donor, amount, tx_hash, ledger, created_at)
       VALUES (?,?,?,?,?,?)`,
    )
    .run(11, donorAddress, '300', 'REF1', 260, 260);

  const insertEvent = handle.prepare(
    `INSERT INTO events (id, ledger, tx_hash, topic, campaign_id, payload, summary, closed_at)
     VALUES (?,?,?,?,?,?,?,?)`,
  );
  insertEvent.run('ev-1', 5, 'TX5', 'donation', 10, '{}', 'Donated 400', 150);
  insertEvent.run('ev-2', 7, 'TX7', 'evidence', 10, '{}', 'Evidence submitted', 170);
  insertEvent.run('ev-3', 6, 'TX6', 'attest', 10, '{}', 'Attested', 160);
  insertEvent.run('ev-4', 9, 'TX9', 'refund', 11, '{}', 'Refunded', 190);

  store = await import('../src/store.ts');
});

test('campaign meta defaults to empty and round-trips saved metadata', () => {
  assert.equal(store.getCampaignMeta(999).title, 'Untitled campaign');
  assert.deepEqual(store.getCampaignMeta(999).milestones, []);

  store.saveCampaignMeta(10, {
    title: 'Solar Lamps',
    summary: 'Light for three villages',
    location: 'Kenya',
    category: 'Energy',
    imageUrl: 'https://example.org/lamp.png',
    ngoName: 'Solar Future Collective',
    milestones: [
      { title: 'Buy lamps', description: 'Purchase kits', requirement: 'receipts' },
      { title: 'Install lamps', description: 'Photo proof', requirement: 'GPS photos' },
      { title: 'Report', description: 'Final report', requirement: 'PDF' },
    ],
  });

  const meta = store.getCampaignMeta(10);
  assert.equal(meta.title, 'Solar Lamps');
  assert.equal(meta.location, 'Kenya');
  assert.equal(meta.milestones.length, 3);
  assert.equal(meta.milestones[1]?.title, 'Install lamps');
});

test('campaign rows map columns, filter by NGO and order by id', () => {
  assert.equal(store.getCampaignRow(404), null);

  const c10 = store.getCampaignRow(10);
  assert.ok(c10);
  assert.equal(c10.status, 'Active');
  assert.equal(c10.goal, '1000');
  assert.equal(c10.deposited, '600');
  assert.equal(c10.available, '200');
  assert.deepEqual(c10.auditors, [auditor1Address, auditor2Address]);
  assert.equal(c10.maxAttempts, 3);
  assert.equal(c10.quorum, 2);

  assert.equal(store.getCampaignRow(10, ngoAddress)?.id, 10);
  assert.equal(store.getCampaignRow(10, OTHER_NGO), null);

  assert.deepEqual(
    store.listCampaignRows().map((c) => c.id),
    [10, 11],
  );
  assert.deepEqual(
    store.listCampaignRows(OTHER_NGO).map((c) => c.id),
    [11],
  );
});

test('milestone rows are ordered and attach metadata plus evidence', () => {
  const ms = store.getMilestoneRows(10);
  assert.equal(ms.length, 3);
  assert.deepEqual(
    ms.map((m) => m.idx),
    [0, 1, 2],
  );
  assert.deepEqual(
    ms.map((m) => m.status),
    ['Released', 'Pending', 'Locked'],
  );
  assert.equal(ms[0]?.meta?.title, 'Buy lamps');
  assert.equal(ms[1]?.meta?.title, 'Install lamps');
  assert.equal(ms[1]?.evidence.length, 1);
  assert.equal(ms[1]?.evidence[0]?.hash, H2);
  assert.equal(ms[1]?.evidence[0]?.url, `/api/evidence/${H2}/file`);
  assert.deepEqual(ms[0]?.approvals, ['aud1', 'aud2']);
});

test('evidence, attestations, donations and refunds filter correctly', () => {
  const allEvidence = store.getEvidenceFor(10);
  assert.equal(allEvidence.length, 2);
  assert.equal(allEvidence[0]?.hash, H2);
  assert.equal(store.getEvidenceFor(10, 0).length, 1);
  assert.equal(store.getEvidenceFor(10, 0)[0]?.filename, 'receipt.pdf');

  const attestations = store.getAttestations(10);
  assert.equal(attestations.length, 2);
  assert.equal(attestations[0]?.txHash, 'ATT2');
  assert.equal(attestations[0]?.approve, true);
  assert.equal(attestations[0]?.auditorLabel, signer.ROLE_LABELS.auditor2);

  const donations = store.getDonations(10);
  assert.equal(donations.length, 2);
  assert.equal(donations[0]?.txHash, 'DON2');
  assert.equal(donations[0]?.kind, 'stream');
  assert.equal(donations[0]?.duration, 900);
  assert.equal(donations[0]?.donorLabel, signer.ROLE_LABELS.donor2);
  assert.equal(store.getDonations(undefined, donorAddress).length, 2);
  assert.equal(store.getDonations(11).length, 1);

  const refunds = store.getRefunds(11);
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0]?.amount, '300');
  assert.equal(store.getRefunds(undefined, donorAddress).length, 1);
  assert.equal(store.getRefunds(10).length, 0);
});

test('campaignSummary computes progress percentages and counts', () => {
  const summary = store.campaignSummary(store.getCampaignRow(10)!);
  assert.equal(summary.meta.title, 'Solar Lamps');
  assert.deepEqual(summary.progress, {
    raisedPct: 60,
    releasedPct: 20,
    pendingPct: 20,
    lockedPct: 60,
  });
  assert.deepEqual(summary.counts, {
    evidence: 2,
    attestations: 2,
    pendingMilestones: 1,
    releasedMilestones: 1,
    lockedMilestones: 1,
    rejectedMilestones: 0,
  });
});

test('campaignDetail aggregates the full projection', () => {
  assert.equal(store.campaignDetail(404), null);
  const detail = store.campaignDetail(10);
  assert.ok(detail);
  assert.equal(detail.campaign.id, 10);
  assert.equal(detail.milestones.length, 3);
  assert.equal(detail.evidence.length, 2);
  assert.equal(detail.attestations.length, 2);
  assert.equal(detail.donations.length, 2);
  assert.equal(detail.refunds.length, 0);
  assert.equal(detail.activity.length, 3);
  assert.deepEqual(detail.streams, []);
});

test('activity orders newest ledger first and respects the limit', () => {
  const all = store.getActivity(10);
  assert.deepEqual(
    all.map((a) => a.id),
    ['ev-2', 'ev-3', 'ev-1'],
  );
  assert.equal(all[0]?.summary, 'Evidence submitted');
  assert.equal(store.getActivity(10, 2).length, 2);
  assert.equal(store.getActivity(11).length, 1);
});

test('describeActor returns a role label or a short address', () => {
  assert.equal(store.describeActor(auditor1Address), signer.ROLE_LABELS.auditor1);
  assert.equal(store.describeActor(OTHER_NGO), `${OTHER_NGO.slice(0, 4)}…${OTHER_NGO.slice(-4)}`);
});
