/**
 * Read-only smoke check against the live testnet deployment:
 *
 *   node scripts/demo-smoke.ts   (or `pnpm smoke`)
 *
 * Verifies:
 *  - .env has CONTRACT_ID / TOKEN_ID and data/{deploy,factory,seed}.json exist
 *  - factory view `initialized` is true and points at the configured campaign contract
 *  - seed Campaign A is Active with a released tranche and a pending stream
 *  - seed Campaign B is Failed with donations fully refunded
 *
 * Does not submit any transaction.
 */
import fs from 'node:fs';
import { config } from '../apps/backend/src/config.ts';
import { bigStr, numOf, readView, readViewOn, u64Val } from '../apps/backend/src/chain.ts';

let failures = 0;
function check(label: string, cond: boolean, detail: string) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label.padEnd(34)} ${detail}`);
  if (!cond) failures++;
}

function readJson<T>(name: string): T | null {
  const p = `${config.dataDir}/${name}`;
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8')) as T;
}

function statusOf(c: Record<string, unknown>): string {
  const s = c.status;
  return Array.isArray(s) ? String(s[0]) : String(s);
}

async function main() {
  check('env CONTRACT_ID + TOKEN_ID', Boolean(config.contractId && config.tokenId), `${config.contractId.slice(0, 8)}… / ${config.tokenId.slice(0, 8)}…`);
  const deploy = readJson<{ contractId?: string; tokenId?: string }>('deploy.json');
  const factory = readJson<{ factoryId?: string; campaign?: { id?: number } }>('factory.json');
  const seed = readJson<{ campaigns?: { A?: { id?: number }; B?: { id?: number } } }>('seed.json');
  check('data/deploy.json present', Boolean(deploy?.contractId), deploy?.contractId ?? 'missing');
  check('data/factory.json present', Boolean(factory?.factoryId), factory?.factoryId ?? 'missing');
  check('data/seed.json present', Boolean(seed?.campaigns?.A?.id && seed?.campaigns?.B?.id), `A=#${seed?.campaigns?.A?.id} B=#${seed?.campaigns?.B?.id}`);

  if (factory?.factoryId) {
    const initialized = await readViewOn<boolean>(factory.factoryId, 'initialized');
    const target = await readViewOn<string>(factory.factoryId, 'campaign_contract');
    const quorum = await readViewOn<number>(factory.factoryId, 'quorum');
    const maxAttempts = await readViewOn<number>(factory.factoryId, 'max_attempts');
    check('factory initialized', initialized === true, String(initialized));
    check('factory -> campaign target', target === config.contractId, target);
    check('factory shared policy', Number(quorum) >= 1 && Number(maxAttempts) >= 1, `quorum=${quorum} max_attempts=${maxAttempts}`);
  }

  const aId = seed?.campaigns?.A?.id;
  if (aId) {
    const a = (await readView<Record<string, unknown>>('get_campaign', [u64Val(aId)])) ?? {};
    const ms = (await readView<Array<Record<string, unknown>>>('get_milestones', [u64Val(aId)])) ?? [];
    const streams = (await readView<unknown[]>('get_streams', [u64Val(aId)])) ?? [];
    check(`Campaign A #${aId} status`, statusOf(a) === 'Active', statusOf(a));
    check(`Campaign A #${aId} released tranche`, BigInt(bigStr(a.released)) > 0n, `${bigStr(a.released)} stroops released`);
    check(`Campaign A #${aId} pending milestone + stream`, numOf(a.released_count) === 1 && streams.length >= 1 && ms.length >= 2, `${streams.length} stream(s), ${ms.length} milestone(s)`);
  }

  const bId = seed?.campaigns?.B?.id;
  if (bId) {
    const b = (await readView<Record<string, unknown>>('get_campaign', [u64Val(bId)])) ?? {};
    check(`Campaign B #${bId} status`, statusOf(b) === 'Failed', statusOf(b));
    check(`Campaign B #${bId} fully refunded`, bigStr(b.refunded) === bigStr(b.deposited) && BigInt(bigStr(b.deposited)) > 0n, `${bigStr(b.refunded)} / ${bigStr(b.deposited)} stroops`);
  }

  if (failures) {
    console.error(`\n[demo-smoke] ${failures} check(s) failed`);
    process.exit(1);
  }
  console.log('\n[demo-smoke] all live testnet checks passed');
}

main().catch((err) => {
  console.error('[demo-smoke] failed:', err);
  process.exit(1);
});
