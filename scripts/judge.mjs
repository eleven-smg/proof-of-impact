#!/usr/bin/env node
/**
 * Judge Mode launcher: make sure the testnet deployment + demo data exist,
 * then start the app. One command, no questions.
 *
 *   pnpm judge
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
const ready = /^CONTRACT_ID=C/m.test(env) && fs.existsSync(path.join(root, 'data/seed.json'));

if (!ready) {
  console.log('Judge Mode: first run — setting up the testnet deployment and demo campaigns.');
  console.log('This takes ~2-3 minutes (real Stellar testnet transactions).\n');
  const res = spawnSync(process.execPath, [path.join(root, 'scripts/setup.mjs')], { cwd: root, stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status ?? 1);
} else {
  console.log('Judge Mode: deployment + demo data already present.');
}

console.log('\nStarting API + web…\n');
const p = spawn(process.execPath, [path.join(root, 'scripts/dev.mjs')], { cwd: root, stdio: 'inherit' });
p.on('exit', (code) => process.exit(code ?? 0));
