import path from 'node:path';
import process from 'node:process';

/** Repo root, resolved from this file so the backend works from any cwd. */
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

// Load .env from the repo root if present (Node >= 20.12).
try {
  process.loadEnvFile(path.join(REPO_ROOT, '.env'));
} catch {
  /* no .env — rely on process env / defaults */
}

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(REPO_ROOT, 'data');

export const config = {
  repoRoot: REPO_ROOT,
  port: Number(process.env.PORT ?? 8787),
  host: process.env.HOST ?? '127.0.0.1',
  rpcUrl: process.env.SOROBAN_RPC_URL ?? 'https://soroban-testnet.stellar.org',
  horizonUrl: process.env.HORIZON_URL ?? 'https://horizon-testnet.stellar.org',
  friendbotUrl: process.env.FRIENDBOT_URL ?? 'https://friendbot.stellar.org',
  networkPassphrase: process.env.NETWORK_PASSPHRASE ?? 'Test SDF Network ; September 2015',
  network: process.env.NETWORK ?? 'testnet',
  contractId: process.env.CONTRACT_ID ?? '',
  factoryId: process.env.FACTORY_ID ?? '',
  tokenId: process.env.TOKEN_ID ?? '',
  tokenSymbol: process.env.TOKEN_SYMBOL ?? 'TUSD',
  tokenDecimals: Number(process.env.TOKEN_DECIMALS ?? 7),
  assetMode: (process.env.ASSET_MODE ?? 'demo') as 'demo' | 'official',
  dataDir,
  dbPath: process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(dataDir, 'poi.sqlite'),
  evidenceDir: path.join(dataDir, 'evidence'),
  metadataDir: path.join(dataDir, 'metadata'),
  keysPath: process.env.KEYS_PATH
    ? path.resolve(process.env.KEYS_PATH)
    : path.join(dataDir, 'keys.json'),
  seedPath: path.join(dataDir, 'seed.json'),
  explorerBase: 'https://stellar.expert/explorer/testnet',
  /** demo signer is the only signing path in v1 — testnet keys only */
  demoSigner: true,
  indexIntervalMs: Number(process.env.INDEX_INTERVAL_MS ?? 5000),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
} as const;

export function requireChain(): { contractId: string; tokenId: string } {
  if (!config.contractId) {
    throw new Error(
      'CONTRACT_ID is not set. Run `pnpm setup` (or copy .env.example to .env and deploy).',
    );
  }
  return { contractId: config.contractId, tokenId: config.tokenId };
}
