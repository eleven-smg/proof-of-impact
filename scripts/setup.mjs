#!/usr/bin/env node
/**
 * One-command setup: build wasm (if needed) → deploy → seed.
 *   pnpm setup            → deploy if needed, seed if needed
 *   pnpm setup --redeploy → force a fresh contract deployment + seed
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const redeploy = args.includes('--redeploy');
const skipSeed = args.includes('--no-seed');

const envFile = path.join(root, '.env');
const wasm = path.join(root, 'contracts/target/wasm32v1-none/release/campaign.optimized.wasm');
const wasmFallback = path.join(root, 'contracts/target/wasm32v1-none/release/campaign.wasm');

function step(label, script, extra = []) {
  console.log(`\n━━━ ${label} ━━━`);
  const res = spawnSync(process.execPath, [path.join(root, script), ...extra], {
    cwd: root,
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const envText = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
const hasContract = /^CONTRACT_ID=C/m.test(envText);
const hasToken = /^TOKEN_ID=C/m.test(envText);

if (!fs.existsSync(wasm) && !fs.existsSync(wasmFallback)) {
  step('Building the Soroban contract (wasm32v1-none)', 'scripts/contract-build.mjs');
}

if (redeploy || !hasContract || !hasToken) {
  step(redeploy ? 'Deploying a fresh testnet contract' : 'Deploying to Stellar testnet', 'scripts/deploy.ts', redeploy ? ['--force'] : []);
} else {
  console.log('✓ .env already has CONTRACT_ID + TOKEN_ID — skipping deploy (use --redeploy for a fresh contract)');
}

if (!skipSeed) {
  step('Seeding demo campaigns on-chain', 'scripts/seed.ts', redeploy ? ['--force'] : []);
}

console.log('\n✓ Setup complete. Start everything with:  pnpm dev');
