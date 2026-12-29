#!/usr/bin/env node
/** Run backend + web together (no pnpm needed at runtime). */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) {
  console.error('\n✗ No .env yet. Run `node scripts/setup.mjs` first (deploys the contract and seeds the demo).\n');
  process.exit(1);
}

const apiEntry = path.join(root, 'apps/backend/src/index.ts');
const viteBin = path.join(root, 'apps/web/node_modules/vite/bin/vite.js');
if (!fs.existsSync(viteBin)) {
  console.error('\n✗ Dependencies missing (apps/web/node_modules/vite not found). Run `pnpm install` once, then retry.\n');
  process.exit(1);
}

const procs = [];
function start(name, command, args, color, cwd) {
  const p = spawn(command, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = `\x1b[${color}m[${name}]\x1b[0m`;
  const pipe = (stream, out) =>
    stream.on('data', (buf) => {
      for (const line of buf.toString().split(/\r?\n/)) if (line.trim()) out.write(`${tag} ${line}\n`);
    });
  pipe(p.stdout, process.stdout);
  pipe(p.stderr, process.stderr);
  p.on('exit', (code) => {
    if (code !== 0 && code !== null) console.log(`${tag} exited with ${code}`);
  });
  procs.push(p);
  return p;
}

start('api', process.execPath, [apiEntry], '36', root);
start('web', process.execPath, [viteBin], '35', path.join(root, 'apps/web'));

setTimeout(() => {
  console.log('\n  Proof of Impact → http://localhost:5173   (API http://127.0.0.1:8787)\n');
}, 2500);

const shutdown = () => {
  for (const p of procs) {
    try {
      p.kill();
    } catch {
      /* ignore */
    }
  }
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
