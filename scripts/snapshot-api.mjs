// Captures the live backend's GET responses into apps/web/src/demo-snapshot.json
// so the React app can be built as a read-only static site (GitHub Pages).
// Usage: node scripts/snapshot-api.mjs   (API_BASE overrides http://127.0.0.1:8787)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'apps', 'web', 'src', 'demo-snapshot.json');
const API_BASE = (process.env.API_BASE || 'http://127.0.0.1:8787').replace(/\/+$/, '');

/** Canonical snapshot key: pathname (no trailing slash) + sorted query string. */
function normalizeKey(rawPath) {
  const url = new URL(rawPath, 'http://snapshot.local');
  let pathname = url.pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';
  const params = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const qs = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  return `${pathname}${qs}`;
}

async function fetchJson(rawPath, actor) {
  const headers = actor ? { 'x-poi-actor': actor } : {};
  const res = await fetch(API_BASE + rawPath, { headers });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${rawPath} -> ${res.status}: ${text.slice(0, 200)}`);
  }
  return JSON.parse(text);
}

const snapshot = {};
const order = [];
async function capture(rawPath, actor) {
  const key = normalizeKey(rawPath);
  if (key in snapshot) return snapshot[key];
  const data = await fetchJson(rawPath, actor);
  snapshot[key] = data;
  order.push(key);
  return data;
}

async function main() {
  // 1. Base read endpoints used by the web app.
  const basePaths = [
    ['/api/health'],
    ['/api/roles'],
    ['/api/stats'],
    ['/api/campaigns'],
    ['/api/ngo/campaigns', 'ngo'],
    ['/api/auditor/queue', 'auditor1'],
  ];
  for (const [p, actor] of basePaths) await capture(p, actor);

  // 2. Per-campaign endpoints for every campaign the API lists.
  const campaigns = snapshot['/api/campaigns'] || [];
  const ids = campaigns.map((c) => c?.campaign?.id ?? c?.id).filter((id) => id != null);
  const metadataHashes = new Set();
  for (const id of ids) {
    const detail = await capture(`/api/campaigns/${id}`);
    await capture(`/api/campaigns/${id}/streams`);
    await capture(`/api/campaigns/${id}/meta`);
    const hash = detail?.campaign?.metadataHash;
    if (hash) metadataHashes.add(hash);
  }

  // 3. Donor portfolios for every demo actor that has a Stellar G... address.
  const roles = snapshot['/api/roles'] || [];
  for (const role of roles) {
    if (typeof role?.publicKey === 'string' && /^G[A-Z2-7]{55}$/.test(role.publicKey)) {
      await capture(`/api/donors/${role.publicKey}`, role.role);
    }
  }

  // 4. Metadata search results the UI can reach (full hash + 8-char prefix).
  for (const hash of metadataHashes) {
    await capture(`/api/metadata?hash=${encodeURIComponent(hash)}`);
    await capture(`/api/metadata?hash=${encodeURIComponent(hash.slice(0, 8))}`);
  }

  // Keep keys sorted for a stable diff.
  const sorted = {};
  for (const key of Object.keys(snapshot).sort()) sorted[key] = snapshot[key];
  const json = JSON.stringify(sorted, null, 2) + '\n';
  fs.writeFileSync(OUT, json);

  let total = 0;
  for (const key of Object.keys(sorted)) {
    const bytes = Buffer.byteLength(JSON.stringify(sorted[key]));
    total += bytes;
    console.log(`  ${key}  ${bytes} bytes`);
  }
  console.log(`Captured ${Object.keys(sorted).length} endpoints from ${API_BASE} (${total} bytes) -> ${path.relative(ROOT, OUT)} (${Buffer.byteLength(json)} bytes on disk)`);
  if (ids.length === 0) console.warn('WARNING: /api/campaigns returned no campaigns.');
}

main().catch((err) => {
  console.error('snapshot-api failed:', err.message);
  process.exitCode = 1;
});
