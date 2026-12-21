#!/usr/bin/env node
/**
 * Build the campaign contract to wasm32v1-none and optimise it.
 * Works from any cwd; requires the Rust `wasm32v1-none` target.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contracts = path.join(root, 'contracts');
const wasm = path.join(contracts, 'target/wasm32v1-none/release/campaign.wasm');

function run(cmd, args, cwd) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

if (!process.argv.includes('--skip-cargo')) {
  run('cargo', ['build', '--release', '--target', 'wasm32v1-none', '-p', 'campaign'], contracts);
}

if (!fs.existsSync(wasm)) {
  console.error(`\nWASM not found at ${wasm}. Is the Rust target installed?  rustup target add wasm32v1-none`);
  process.exit(1);
}

// Optimise with the Stellar CLI when available (shrinks wasm substantially).
const opt = spawnSync('stellar', ['contract', 'optimize', '--wasm', wasm], {
  cwd: contracts,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (opt.status !== 0) {
  console.warn('stellar contract optimize unavailable — continuing with the unoptimised wasm');
}

const size = fs.statSync(wasm).size;
const optimized = wasm.replace(/\.wasm$/, '.optimized.wasm');
console.log(`\nwasm: ${(size / 1024).toFixed(1)} KiB → ${wasm}`);
if (fs.existsSync(optimized)) {
  console.log(`optimized: ${(fs.statSync(optimized).size / 1024).toFixed(1)} KiB → ${optimized}`);
}
