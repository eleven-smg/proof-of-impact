// Builds the read-only static snapshot of the web app into docs/app:
// 1) captures live backend GET responses into apps/web/src/demo-snapshot.json
// 2) runs `vite build --mode static --outDir ../../docs/app --emptyOutDir`
//    with cwd apps/web so relative paths resolve exactly like a normal dev run.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'apps', 'web');
const args = new Set(process.argv.slice(2));

function run(label, command, commandArgs, cwd) {
  console.log(`\n[build-static] ${label}`);
  const res = spawnSync(command, commandArgs, { cwd, stdio: 'inherit' });
  if (res.error) {
    console.error(`[build-static] ${label} failed to start: ${res.error.message}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    console.error(`[build-static] ${label} exited with code ${res.status}`);
    process.exit(res.status ?? 1);
  }
}

if (!args.has('--skip-snapshot')) {
  run('capturing live API snapshot', process.execPath, [path.join(ROOT, 'scripts', 'snapshot-api.mjs')], ROOT);
}

const viteBin = path.join(WEB, 'node_modules', 'vite', 'bin', 'vite.js');
if (!fs.existsSync(viteBin)) {
  console.error(`[build-static] vite not found at ${viteBin} — run pnpm install first.`);
  process.exit(1);
}

run(
  'building static bundle -> docs/app',
  process.execPath,
  [viteBin, 'build', '--mode', 'static', '--outDir', '../../docs/app', '--emptyOutDir'],
  WEB,
);

console.log('\n[build-static] done: docs/app');
