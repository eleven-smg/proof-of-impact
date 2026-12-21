#!/usr/bin/env node
/** Run backend + web together. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) {
  console.error('\n✗ No .env yet. Run `pnpm setup` first (deploys the contract and seeds the demo).\n');
  process.exit(1);
}

const shell = process.platform === 'win32';
const procs = [];
function start(name, args, color) {
  const p = spawn('pnpm', args, { cwd: root, shell, stdio: ['ignore', 'pipe', 'pipe'] });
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

start('api', ['--filter', '@poi/backend', 'dev'], '36');
start('web', ['--filter', '@poi/web', 'dev'], '35');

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
