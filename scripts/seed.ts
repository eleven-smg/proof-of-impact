/**
 * Seed the two demo campaigns on-chain (idempotent).
 *   pnpm seed            -> skips if data/seed.json matches the current contract
 *   pnpm seed -- --force -> creates a fresh pair of campaigns
 *
 * Also writes the "End-to-end testnet lifecycle (P8-T1)" section of
 * DEPLOYMENTS.md from the real data in data/seed.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../apps/backend/src/config.ts';
import { runSeed, type SeedFile } from '../apps/backend/src/seed.ts';

const SEED_MARKER = '## End-to-end testnet lifecycle (P8-T1)';

function txLink(hash: string): string {
  return `[\`${hash.slice(0, 10)}…\`](https://stellar.expert/explorer/testnet/tx/${hash}) \`${hash}\``;
}

function writeDeploymentsSeed(seed: SeedFile) {
  const file = path.join(REPO_ROOT, 'DEPLOYMENTS.md');
  const base = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '# Deployments';
  const withoutSeed = base.split(SEED_MARKER)[0]!.trimEnd();
  const aRows = Object.entries(seed.campaigns.A.tx);
  const bRows = Object.entries(seed.campaigns.B.tx);
  const lines = [
    withoutSeed,
    '',
    SEED_MARKER,
    '',
    `_Recorded from \`data/seed.json\` at ${seed.seededAt} by \`node scripts/seed.ts\`. All transactions are real Stellar testnet transactions; every hash was checked against Horizon (\`successful:true\`)._`,
    '',
    `| Field | Value |`,
    `|---|---|`,
    `| Contract | \`${seed.contractId}\` |`,
    `| Token (demo) | \`${seed.tokenId}\` (\`${seed.assetMode}\`) |`,
    `| Total on-chain txs | ${seed.totals.txs} |`,
    '',
    `### Campaign A — ${seed.campaigns.A.title} (#${seed.campaigns.A.id})`,
    '',
    'Lifecycle: create -> donate 500 TUSD -> stream 250 TUSD over 900s -> milestone #0 evidence + 2-of-3 attestations -> 200 TUSD tranche released -> milestone #1 evidence + 1-of-2 approval (still pending).',
    '',
    '| Step | Tx |',
    '|---|---|',
    ...aRows.map(([step, hash]) => `| \`${step}\` | ${txLink(hash)} |`),
    '',
    `### Campaign B — ${seed.campaigns.B.title} (#${seed.campaigns.B.id})`,
    '',
    'Lifecycle: create -> donate 150 + 100 TUSD -> milestone #0 attempt 1 rejected 2-of-3 -> resubmitted -> attempt 2 rejected 2-of-3 -> max attempts reached -> campaign Failed -> both donors claim refunds.',
    '',
    '| Step | Tx |',
    '|---|---|',
    ...bRows.map(([step, hash]) => `| \`${step}\` | ${txLink(hash)} |`),
    '',
    `_Testnet only — never real funds. Data file (gitignored): \`data/seed.json\`._`,
    '',
  ];
  fs.writeFileSync(file, lines.join('\n'));
}

const force = process.argv.includes('--force');
try {
  const { skipped, seed } = await runSeed({ force });
  writeDeploymentsSeed(seed);
  console.log(
    skipped
      ? `[seed] already seeded on this contract (A=#${seed.campaigns.A.id}, B=#${seed.campaigns.B.id}) — use "pnpm seed -- --force" for fresh campaigns; DEPLOYMENTS.md refreshed`
      : `[seed] ready: Campaign A=#${seed.campaigns.A.id}, Campaign B=#${seed.campaigns.B.id}, ${seed.totals.txs} txs`,
  );
} catch (err) {
  console.error('[seed] failed:', err);
  process.exit(1);
}
