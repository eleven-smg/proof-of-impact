/**
 * Materialize data/keys.json for CI deployments.
 *
 * The deployer role comes from the STELLAR_DEPLOYER_SECRET environment
 * variable (a testnet-only account funded via friendbot). Every other role
 * gets a freshly generated testnet key; `scripts/deploy.ts` friendbot-funds
 * them. Secrets are never printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';

const secret = process.env.STELLAR_DEPLOYER_SECRET;
if (!secret || !secret.startsWith('S')) {
  console.error('write-ci-keys: STELLAR_DEPLOYER_SECRET (testnet secret key, S...) is required');
  process.exit(1);
}

const deployer = Keypair.fromSecret(secret);
const roles = ['deployer', 'ngo', 'donor', 'donor2', 'auditor1', 'auditor2', 'auditor3'];
const ring = {};
for (const role of roles) {
  if (role === 'deployer') {
    ring[role] = { public: deployer.publicKey(), secret };
  } else {
    const kp = Keypair.random();
    ring[role] = { public: kp.publicKey(), secret: kp.secret() };
  }
}

fs.mkdirSync('data', { recursive: true });
const out = path.join('data', 'keys.json');
fs.writeFileSync(out, JSON.stringify(ring, null, 2), { mode: 0o600 });
console.log(`write-ci-keys: wrote ${out} (deployer=${deployer.publicKey()})`);