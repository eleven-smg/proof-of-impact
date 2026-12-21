/**
 * Seed the two demo campaigns on-chain (idempotent).
 *   pnpm seed            → skips if data/seed.json matches the current contract
 *   pnpm seed -- --force → creates a fresh pair of campaigns
 */
import { runSeed } from '../apps/backend/src/seed.ts';

const force = process.argv.includes('--force');
try {
  const { skipped, seed } = await runSeed({ force });
  console.log(
    skipped
      ? `[seed] already seeded on this contract (A=#${seed.campaigns.A.id}, B=#${seed.campaigns.B.id}) — use "pnpm seed -- --force" for fresh campaigns`
      : `[seed] ready: Campaign A=#${seed.campaigns.A.id}, Campaign B=#${seed.campaigns.B.id}, ${seed.totals.txs} txs`,
  );
} catch (err) {
  console.error('[seed] failed:', err);
  process.exit(1);
}
