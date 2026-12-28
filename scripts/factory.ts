/**
 * Deploy + exercise the P7-T1 campaign factory on Stellar testnet.
 *
 *   node scripts/factory.ts            # resume-friendly: reuses data/factory.json
 *   node scripts/factory.ts --force    # deploy a fresh factory + first campaign
 *
 * Steps (all real testnet transactions):
 *   1. upload factory.wasm + deploy the factory contract with the deployer key
 *   2. init(admin=deployer, token=TUSD, campaign_contract=<deployed vault>,
 *           quorum=2, max_attempts=3)
 *   3. read back the factory views
 *   4. create_campaign(ngo, goal=1000 TUSD, deadline=now+30d, metadata_hash,
 *           milestones=[600, 400] TUSD, auditors=[auditor1..3]) through the factory
 *   5. read back the new campaign from the real campaign contract and verify
 *      the inherited token / quorum / max_attempts
 *   6. write data/factory.json (gitignored) and the factory section of DEPLOYMENTS.md
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, REPO_ROOT } from '../apps/backend/src/config.ts';
import { deployContract, ensureFunded } from '../apps/backend/src/deployer.ts';
import {
  addrVal,
  bigStr,
  bytesVal,
  hexOf,
  i128Val,
  invokeOn,
  mapVal,
  numOf,
  readViewOn,
  u32Val,
  u64Val,
  vecVal,
} from '../apps/backend/src/chain.ts';
import { keypair, loadKeys } from '../apps/backend/src/signer.ts';

const U = 10_000_000n; // 1 TUSD (7 decimals)
const QUORUM = 2;
const MAX_ATTEMPTS = 3;
const GOAL = 1000n * U;
const MILESTONE_AMOUNTS = [600n * U, 400n * U];
const REQUIRED_WASM_SHA = '052cf2dfc37662f26c5f76d91a2132a2b405bb8cd14617196faa0fef49348e46';

const FORCE = process.argv.includes('--force');
const recordPath = path.join(config.dataDir, 'factory.json');

interface FactoryRecord {
  network: string;
  factoryId: string;
  wasmSha256: string;
  wasmSize: number;
  uploadTxHash: string;
  deployTxHash: string;
  initTxHash: string;
  admin: string;
  token: string;
  campaignContract: string;
  quorum: number;
  maxAttempts: number;
  views: Record<string, unknown>;
  campaign: {
    id: number;
    createTxHash: string;
    ngo: string;
    goal: string;
    deadline: number;
    metadataHash: string;
    milestones: Array<{ amount: string; requirementHash: string }>;
    auditors: string[];
    inherited: Record<string, unknown>;
  };
  updatedAt: string;
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function log(step: string, msg: string) {
  console.log(`[factory] ${step.padEnd(9)} ${msg}`);
}

async function main() {
  if (!config.contractId || !config.tokenId) {
    throw new Error('CONTRACT_ID / TOKEN_ID missing in .env — run `pnpm deploy` first.');
  }
  const keys = loadKeys();
  const deployer = keypair('deployer');
  const ngo = keypair('ngo');

  const existing: FactoryRecord | null = fs.existsSync(recordPath)
    ? (JSON.parse(fs.readFileSync(recordPath, 'utf8')) as FactoryRecord)
    : null;

  if (existing && !FORCE) {
    log('resume', `factory ${existing.factoryId} already recorded in data/factory.json (use --force for a fresh one)`);
    writeDeploymentsMd(existing);
    return;
  }

  // 1. upload + deploy ------------------------------------------------------
  await ensureFunded(keys.deployer.public);
  const wasmPath = path.join(REPO_ROOT, 'contracts/target/wasm32v1-none/release/factory.wasm');
  if (!fs.existsSync(wasmPath)) {
    throw new Error(`factory.wasm not found at ${wasmPath}. Run the stellar contract build first.`);
  }
  const wasm = fs.readFileSync(wasmPath);
  const wasmSha256 = sha256Hex(wasm);
  if (wasmSha256 !== REQUIRED_WASM_SHA) {
    log('warn', `factory.wasm sha256 ${wasmSha256} differs from the pinned ${REQUIRED_WASM_SHA}`);
  }
  log('wasm', `${path.relative(REPO_ROOT, wasmPath)} · ${wasm.length} bytes · sha256 ${wasmSha256}`);

  log('deploy', 'uploading factory.wasm + deploying factory contract…');
  const dep = await deployContract(wasm, deployer);
  log('deploy', `factory contract → ${dep.contractId}`);
  log('deploy', `upload tx ${dep.uploadTxHash}`);
  log('deploy', `deploy tx ${dep.deployTxHash}`);

  // 2. init ----------------------------------------------------------------
  const initRes = await invokeOn(
    dep.contractId,
    'init',
    [
      addrVal(keys.deployer.public),
      addrVal(config.tokenId),
      addrVal(config.contractId),
      u32Val(QUORUM),
      u32Val(MAX_ATTEMPTS),
    ],
    deployer,
  );
  log('init', `tx ${initRes.hash} (ledger ${initRes.ledger})`);

  // 3. read back factory views ---------------------------------------------
  const views = {
    admin: await readViewOn<string>(dep.contractId, 'admin'),
    token: await readViewOn<string>(dep.contractId, 'token'),
    campaign_contract: await readViewOn<string>(dep.contractId, 'campaign_contract'),
    quorum: await readViewOn<number>(dep.contractId, 'quorum'),
    max_attempts: await readViewOn<number>(dep.contractId, 'max_attempts'),
    initialized: await readViewOn<boolean>(dep.contractId, 'initialized'),
  };
  log('views', JSON.stringify(views));
  if (
    views.admin !== keys.deployer.public ||
    views.token !== config.tokenId ||
    views.campaign_contract !== config.contractId ||
    Number(views.quorum) !== QUORUM ||
    Number(views.max_attempts) !== MAX_ATTEMPTS ||
    views.initialized !== true
  ) {
    throw new Error(`factory views mismatch: ${JSON.stringify(views)}`);
  }

  // 4. create the first campaign through the factory ------------------------
  const now = Math.floor(Date.now() / 1000);
  const deadline = now + 30 * 86_400;
  const meta = {
    title: 'Factory-launched campaign: Solar lamps for 3 villages',
    summary:
      'First campaign opened through the Proof of Impact factory. Escrows TUSD and releases two milestone tranches only after 2-of-3 auditor approval.',
    location: 'Volta Region, Ghana',
    category: 'Clean energy',
    ngoName: 'Solar Future Collective',
    milestones: [
      { title: 'Pilot: 120 lamps in Village A' },
      { title: 'Village B and C rollout' },
    ],
    createdBy: 'proof-of-impact factory (P7-T1)',
  };
  const metadataHash = sha256Hex(JSON.stringify(meta));
  const requirementTexts = [
    'Factory milestone 1: supplier invoice + evening installation photos for 120 lamps',
    'Factory milestone 2: delivery notes + geo-tagged photos + training attendance for 240 lamps',
  ];
  const requirementHashes = requirementTexts.map((t) => sha256Hex(t));
  const milestoneVals = MILESTONE_AMOUNTS.map((amount, i) =>
    mapVal([
      ['amount', i128Val(amount)],
      ['requirement_hash', bytesVal(requirementHashes[i]!)],
    ]),
  );
  const auditors = [keys.auditor1.public, keys.auditor2.public, keys.auditor3.public];

  const createRes = await invokeOn(
    dep.contractId,
    'create_campaign',
    [
      addrVal(keys.ngo.public),
      i128Val(GOAL),
      u64Val(deadline),
      bytesVal(metadataHash),
      vecVal(milestoneVals),
      vecVal(auditors.map((a) => addrVal(a))),
    ],
    ngo,
  );
  const campaignId = Number(createRes.result);
  log('create', `tx ${createRes.hash} (ledger ${createRes.ledger}) → campaign #${campaignId}`);
  if (!Number.isInteger(campaignId) || campaignId < 1) {
    throw new Error(`unexpected campaign id from factory: ${String(createRes.result)}`);
  }

  // 5. read back the campaign from the real campaign contract ---------------
  const c = await readViewOn<Record<string, unknown>>(config.contractId, 'get_campaign', [u64Val(campaignId)]);
  const ms = await readViewOn<Array<Record<string, unknown>>>(
    config.contractId,
    'get_milestones',
    [u64Val(campaignId)],
  );
  const inherited = {
    id: Number(c.id),
    ngo: String(c.ngo),
    token: String(c.token),
    goal: bigStr(c.goal),
    deadline: Number(c.deadline),
    metadata_hash: hexOf(c.metadata_hash),
    status: Array.isArray(c.status) ? String(c.status[0]) : String(c.status),
    quorum: numOf(c.quorum),
    max_attempts: numOf(c.max_attempts),
    milestone_count: numOf(c.milestone_count),
    auditors: (c.auditors as unknown[]).map(String),
    milestones: (ms ?? []).map((m) => ({
      amount: bigStr(m.amount),
      requirement_hash: hexOf(m.requirement_hash),
      status: Array.isArray(m.status) ? String(m.status[0]) : String(m.status),
    })),
    deposited: bigStr(c.deposited),
    released: bigStr(c.released),
  };
  log('inherited', JSON.stringify(inherited));

  if (
    inherited.token !== config.tokenId ||
    inherited.quorum !== QUORUM ||
    inherited.max_attempts !== MAX_ATTEMPTS ||
    inherited.ngo !== keys.ngo.public ||
    inherited.goal !== GOAL.toString() ||
    inherited.deadline !== deadline ||
    inherited.metadata_hash !== metadataHash ||
    inherited.milestone_count !== MILESTONE_AMOUNTS.length ||
    JSON.stringify(inherited.auditors) !== JSON.stringify(auditors)
  ) {
    throw new Error(`campaign did not inherit the factory params: ${JSON.stringify(inherited)}`);
  }

  const record: FactoryRecord = {
    network: config.network,
    factoryId: dep.contractId,
    wasmSha256,
    wasmSize: wasm.length,
    uploadTxHash: dep.uploadTxHash,
    deployTxHash: dep.deployTxHash,
    initTxHash: initRes.hash,
    admin: keys.deployer.public,
    token: config.tokenId,
    campaignContract: config.contractId,
    quorum: QUORUM,
    maxAttempts: MAX_ATTEMPTS,
    views,
    campaign: {
      id: campaignId,
      createTxHash: createRes.hash,
      ngo: keys.ngo.public,
      goal: GOAL.toString(),
      deadline,
      metadataHash,
      milestones: MILESTONE_AMOUNTS.map((amount, i) => ({
        amount: amount.toString(),
        requirementHash: requirementHashes[i]!,
      })),
      auditors,
      inherited,
    },
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2));
  writeDeploymentsMd(record);
  log('done', `recorded → ${path.relative(REPO_ROOT, recordPath)} + DEPLOYMENTS.md`);
}

function txLink(hash: string): string {
  return `[\`${hash.slice(0, 10)}…\`](https://stellar.expert/explorer/testnet/tx/${hash}) \`${hash}\``;
}

function writeDeploymentsMd(r: FactoryRecord) {
  const file = path.join(REPO_ROOT, 'DEPLOYMENTS.md');
  const marker = '## Campaign factory (P7-T1)';
  const base = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(marker)[0]!.trimEnd() : '# Deployments';
  const lines = [
    base,
    '',
    marker,
    '',
    '| Field | Value |',
    '|---|---|',
    `| Network | Stellar ${r.network} |`,
    `| Factory contract ID | \`${r.factoryId}\` |`,
    `| Explorer | https://stellar.expert/explorer/testnet/contract/${r.factoryId} |`,
    `| WASM SHA-256 | \`${r.wasmSha256}\` (${r.wasmSize} bytes) |`,
    `| Upload tx | ${txLink(r.uploadTxHash)} |`,
    `| Deploy tx | ${txLink(r.deployTxHash)} |`,
    `| Admin | \`${r.admin}\` |`,
    `| Shared token | \`${r.token}\` |`,
    `| Target campaign contract | \`${r.campaignContract}\` |`,
    `| Shared quorum / max attempts | ${r.quorum} / ${r.maxAttempts} |`,
    `| \`init\` tx | ${txLink(r.initTxHash)} |`,
    '',
    `### First campaign created through the factory (#${r.campaign.id})`,
    '',
    '| Field | Value |',
    '|---|---|',
    `| \`create_campaign\` tx | ${txLink(r.campaign.createTxHash)} |`,
    `| Campaign id | \`${r.campaign.id}\` (read from campaign contract \`get_campaign\`) |`,
    `| NGO | \`${r.campaign.ngo}\` |`,
    `| Goal | \`${r.campaign.goal}\` stroops (1000 TUSD) |`,
    `| Deadline | \`${r.campaign.deadline}\` (${new Date(r.campaign.deadline * 1000).toISOString()}) |`,
    `| Metadata hash | \`${r.campaign.metadataHash}\` |`,
    `| Milestones | ${r.campaign.milestones.map((m, i) => `#${i}: \`${m.amount}\` stroops, requirement \`${m.requirementHash}\``).join('; ')} |`,
    `| Auditors | ${r.campaign.auditors.map((a) => `\`${a}\``).join(', ')} |`,
    `| Inherited token / quorum / max_attempts | \`${String(r.campaign.inherited.token)}\` / ${String(r.campaign.inherited.quorum)} / ${String(r.campaign.inherited.max_attempts)} |`,
    '',
    `_Recorded by \`node scripts/factory.ts\` at ${r.updatedAt}. Testnet only — never real funds._`,
    '',
  ];
  fs.writeFileSync(file, lines.join('\n'));
}

main().catch((err) => {
  console.error('[factory] failed:', err);
  process.exit(1);
});
