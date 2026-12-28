#!/usr/bin/env node
/**
 * Build the Soroban contracts to wasm32v1-none and optimise them.
 * Uses the Stellar CLI (`stellar contract build`) because soroban-sdk 30
 * requires the build environment it sets (see BUILD-RECIPE.md / DECISIONS D12).
 * Works from any cwd; requires the Rust `wasm32v1-none` target and stellar-cli.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contracts = path.join(root, 'contracts');
const releaseDir = path.join(contracts, 'target/wasm32v1-none/release');
const packages = ['campaign', 'factory'];

function run(cmd, args, cwd) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  return res.status ?? 1;
}

const stellarBin = process.env.STELLAR_BIN || 'stellar';
const hasStellar = spawnSync(stellarBin, ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' }).status === 0;

let failed = false;
for (const pkg of packages) {
  const wasm = path.join(releaseDir, `${pkg}.wasm`);
  if (!process.argv.includes('--skip-cargo')) {
    if (hasStellar) {
      const status = run(
        stellarBin,
        ['contract', 'build', '--manifest-path', path.join(contracts, 'Cargo.toml'), '--package', pkg, '--profile', 'release'],
        contracts,
      );
      if (status !== 0 && !fs.existsSync(wasm)) failed = true;
    } else {
      const status = run('cargo', ['build', '--release', '--target', 'wasm32v1-none', '-p', pkg], contracts);
      if (status !== 0 && !fs.existsSync(wasm)) failed = true;
    }
  }

  if (!fs.existsSync(wasm)) {
    console.error(`\nWASM not found at ${wasm}. Is the Rust target installed?  rustup target add wasm32v1-none`);
    failed = true;
    continue;
  }

  // Optimise with the Stellar CLI when available (shrinks wasm substantially).
  if (hasStellar) {
    const opt = spawnSync(stellarBin, ['contract', 'optimize', '--wasm', wasm], {
      cwd: contracts,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (opt.status !== 0) {
      console.warn(`stellar contract optimize unavailable for ${pkg} — continuing with the unoptimised wasm`);
    }
  }

  const size = fs.statSync(wasm).size;
  const optimized = wasm.replace(/\.wasm$/, '.optimized.wasm');
  console.log(`\n${pkg} wasm: ${(size / 1024).toFixed(1)} KiB → ${wasm}`);
  if (fs.existsSync(optimized)) {
    console.log(`${pkg} optimized: ${(fs.statSync(optimized).size / 1024).toFixed(1)} KiB → ${optimized}`);
  }
}

process.exit(failed ? 1 : 0);
