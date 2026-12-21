import fs from 'node:fs';
import { config } from './config.ts';
import { attest, claimRefund, createCampaign, donate, streamDonate, submitEvidence, type UploadedFile } from './actions.ts';
import { getMeta, setMeta } from './db.ts';
import { syncOnce } from './indexer.ts';
import {
  blurrySitePhoto,
  poorReceipt,
  receiptInvoice,
  sitePhoto,
  solarFieldPhoto,
} from './seed-evidence.ts';
import { refreshCampaign } from './store.ts';

const U = 10_000_000n;
const amt = (n: number) => (BigInt(n) * U).toString();
const DAY = 86_400;

export interface SeedTx {
  [k: string]: string;
}

export interface SeedFile {
  seededAt: string;
  contractId: string;
  tokenId: string;
  assetMode: string;
  campaigns: {
    A: { id: number; title: string; tx: SeedTx };
    B: { id: number; title: string; tx: SeedTx };
  };
  totals: { txs: number };
}

function svg(name: string, buf: Buffer): UploadedFile {
  return { buffer: buf, filename: name, mime: 'image/svg+xml' };
}

let running: Promise<SeedFile> | null = null;

export async function runSeed(opts: { force?: boolean } = {}): Promise<{ skipped: boolean; seed: SeedFile }> {
  if (!opts.force && fs.existsSync(config.seedPath) && getMeta('seeded_contract') === config.contractId) {
    const existing = JSON.parse(fs.readFileSync(config.seedPath, 'utf8')) as SeedFile;
    return { skipped: true, seed: existing };
  }
  if (running) {
    const seed = await running;
    return { skipped: true, seed };
  }
  running = doSeed().finally(() => {
    running = null;
  });
  const seed = await running;
  return { skipped: false, seed };
}

async function doSeed(): Promise<SeedFile> {
  const log = (msg: string) => console.log(`[seed] ${msg}`);
  const started = Date.now();
  const now = Math.floor(Date.now() / 1000);
  let txCount = 0;
  const tick = (h: string) => {
    txCount++;
    return h;
  };

  log('Campaign A — Solar lamps for 3 villages');
  const aTx: SeedTx = {};
  const aCreate = await createCampaign({
      title: 'Solar lamps for 3 villages',
      summary:
        'Clean light for 480 students and 1,100 residents across three off-grid villages in the Volta Region. Solar Future Collective gets paid tranche by tranche — only after an independent panel verifies delivery photos and supplier invoices against the on-chain evidence hashes.',
      location: 'Volta Region, Ghana',
      category: 'Clean energy',
      ngoName: 'Solar Future Collective',
      goal: amt(1200),
      deadline: now + 21 * DAY,
      auditors: ['auditor1', 'auditor2', 'auditor3'],
      quorum: 2,
      maxAttempts: 2,
      actor: 'ngo',
      milestones: [
        {
          title: 'Pilot: 120 lamps in Village A',
          description:
            'Procure, deliver and install 120 solar lamps at the Village A school and clinic, and register the first 40 households.',
          requirement:
            'Supplier invoice + evening installation photos showing lamp serials; installation log signed by the school head.',
          amount: amt(200),
        },
        {
          title: 'Village B and C rollout',
          description:
            'Install 240 lamps across Villages B and C, train 6 local technicians and hand over maintenance kits.',
          requirement:
            'Village-level delivery notes, geo-tagged photos of installed lamps, technician training attendance sheet.',
          amount: amt(300),
        },
        {
          title: '12-month maintenance & monitoring',
          description:
            'Fund spare batteries, two maintenance visits and a 12-month uptime report with a household survey.',
          requirement:
            'Quarterly uptime logs signed by technicians, replacement-part receipts, endline household survey.',
          amount: amt(700),
        },
      ],
    });
  const aId = aCreate.campaignId!;
  aTx.create = tick(aCreate.txHash);
  log(`  campaign #${aId} created`);

  aTx.donate = tick((await donate(aId, amt(500), 'donor')).txHash);
  aTx.stream = tick((await streamDonate(aId, amt(250), 900, 'donor2')).txHash);
  log('  funded: 500 once (Amina) + 250 stream over 900s (Kofi)');

  // Milestone 1: evidence -> 2-of-3 quorum -> released during seed
  const a1 = await submitEvidence(
    aId,
    0,
    [
      svg(
        'invoice-SF-2291-suncell.svg',
        receiptInvoice(
          'SF-2291',
          'SunCell Wholesale Ltd · reg. GH-884120',
          [
            ['120 × solar lamp (10W, 3-yr warranty)', 16_800],
            ['Installation & technician training', 2_400],
            ['Transport, Village A', 800],
          ],
          200,
        ),
      ),
      svg('field-photo-village-a-evening.svg', solarFieldPhoto('Village A — evening installation', 32)),
    ],
    '120 lamp serials logged; 32 homes photographed at dusk. Installation log signed by the school head.',
    'ngo',
  );
  aTx.m1Evidence = tick(a1.txHash);
  aTx.m1Attest1 = tick(
    (
      await attest(
        aId,
        0,
        true,
        'Invoice SF-2291 is itemised, serials match the installation log, and evening photos show the lamps lit. Approved.',
        'auditor1',
      )
    ).txHash,
  );
  aTx.m1Attest2 = tick(
    (
      await attest(
        aId,
        0,
        true,
        'Cross-checked supplier invoice against the bank transfer and photo count. Consistent. Approved — release.',
        'auditor2',
      )
    ).txHash,
  );
  log('  milestone 1 verified 2-of-3 → tranche released to NGO');

  // Milestone 2: evidence -> 1-of-2 approvals, still awaiting the second auditor
  const a2 = await submitEvidence(
    aId,
    1,
    [
      svg('delivery-note-villages-bc.svg', sitePhoto('Delivery note + site — Villages B & C', '240 lamps · 6 technicians trained · 2–5 Jan', '240 lamps delivered and installed across 2 villages')),
      svg(
        'invoice-SF-2314-suncell.svg',
        receiptInvoice('SF-2314', 'SunCell Wholesale Ltd · reg. GH-884120', [
          ['240 × solar lamp (10W)', 26_400],
          ['Technician training (6 people)', 2_400],
          ['Maintenance kits', 1_200],
        ], 300),
      ),
    ],
    'Villages B and C installed; delivery notes and training attendance attached.',
    'ngo',
  );
  aTx.m2Evidence = tick(a2.txHash);
  aTx.m2Attest1 = tick(
    (
      await attest(
        aId,
        1,
        true,
        'Delivery notes for 240 lamps and the technician attendance sheet reconcile with the supplier ledger. Approval 1 of 2 — waiting for a second auditor.',
        'auditor1',
      )
    ).txHash,
  );
  log('  milestone 2 pending with 1/2 approvals');

  // ------------------------------------------------------------------ B
  log('Campaign B — Clean water for Kibera school');
  const bTx: SeedTx = {};
  const bCreate = await createCampaign({
      title: 'Clean water for Kibera school',
      summary:
        'A borehole, storage tank and filtration for a 640-pupil primary school in Kibera, Nairobi. Two milestones, both independently audited before a single token moves. This campaign demonstrates the accountability path: weak evidence is rejected twice and donors are refunded.',
      location: 'Kibera, Nairobi, Kenya',
      category: 'Water & sanitation',
      ngoName: 'Solar Future Collective',
      goal: amt(400),
      deadline: now + 14 * DAY,
      auditors: ['auditor1', 'auditor2', 'auditor3'],
      quorum: 2,
      maxAttempts: 2,
      actor: 'ngo',
      milestones: [
        {
          title: 'Borehole survey, permits & test drilling',
          description:
            'Licensed hydrogeologist survey, county abstraction permit and test drilling of the school borehole.',
          requirement: 'Licensed hydrogeologist survey report, county permit, itemised drilling contractor invoice.',
          amount: amt(150),
        },
        {
          title: 'Storage tank, filtration & handover',
          description: '5,000 L storage tank, three-stage filtration, plumbing and handover to the school board.',
          requirement: 'Delivery note + serial numbers for tank and filters, installation photos, water quality lab certificate.',
          amount: amt(250),
        },
      ],
    });
  const bId = bCreate.campaignId!;
  bTx.create = tick(bCreate.txHash);
  log(`  campaign #${bId} created`);

  bTx.donate1 = tick((await donate(bId, amt(150), 'donor')).txHash);
  bTx.donate2 = tick((await donate(bId, amt(100), 'donor2')).txHash);
  log('  funded: 150 (Amina) + 100 (Kofi)');

  // Attempt 1: rejected at quorum
  bTx.m1Evidence1 = tick(
    (
      await submitEvidence(
        bId,
        0,
        [svg('handwritten-receipt-water-costs.svg', poorReceipt())],
        'Receipt for water project costs (attempt 1).',
        'ngo',
      )
    ).txHash,
  );
  bTx.m1Reject1a = tick(
    (
      await attest(
        bId,
        0,
        false,
        'The receipt is an un-itemised handwritten note: no vendor, no registration number, no date. Procurement cannot be verified.',
        'auditor1',
      )
    ).txHash,
  );
  bTx.m1Reject1b = tick(
    (
      await attest(
        bId,
        0,
        false,
        'Agree with auditor 1. Rejected — resubmit with a proper invoice, permit and survey report.',
        'auditor2',
      )
    ).txHash,
  );
  log('  milestone 1 attempt 1 rejected 2-of-3 → returned to NGO');

  // Attempt 2: rejected again -> max_attempts reached -> Failed -> refunds open
  bTx.m1Evidence2 = tick(
    (
      await submitEvidence(
        bId,
        0,
        [svg('site-photo-borehole-claim.svg', blurrySitePhoto())],
        'Photo of the borehole (attempt 2).',
        'ngo',
      )
    ).txHash,
  );
  bTx.m1Reject2a = tick(
    (
      await attest(
        bId,
        0,
        false,
        'Photo is underexposed, carries no geo-tag and does not match the school coordinates. Rejected.',
        'auditor2',
      )
    ).txHash,
  );
  bTx.m1Reject2b = tick(
    (
      await attest(
        bId,
        0,
        false,
        'As community representative I visited the site: no rig, no survey stakes, no permit posted. Rejected.',
        'auditor3',
      )
    ).txHash,
  );
  log('  milestone 1 attempt 2 rejected → max attempts reached → campaign FAILED, refunds open');

  const r1 = await claimRefund(bId, 'donor');
  bTx.refund1 = tick(r1.txHash);
  const r2 = await claimRefund(bId, 'donor2');
  bTx.refund2 = tick(r2.txHash);
  log(`  donors refunded: ${r1.amount} + ${r2.amount} stroops`);

  await syncOnce();
  await refreshCampaign(aId).catch(() => {});
  await refreshCampaign(bId).catch(() => {});

  const seed: SeedFile = {
    seededAt: new Date().toISOString(),
    contractId: config.contractId,
    tokenId: config.tokenId,
    assetMode: config.assetMode,
    campaigns: {
      A: { id: aId, title: 'Solar lamps for 3 villages', tx: aTx },
      B: { id: bId, title: 'Clean water for Kibera school', tx: bTx },
    },
    totals: { txs: txCount },
  };
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(config.seedPath, JSON.stringify(seed, null, 2));
  setMeta('seeded_contract', config.contractId);
  setMeta('seeded_at', seed.seededAt);
  log(`done in ${((Date.now() - started) / 1000).toFixed(0)}s · ${txCount} on-chain txs · A=#${aId}, B=#${bId}`);
  return seed;
}


