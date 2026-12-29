import crypto from 'node:crypto';
import { Address, Asset, Horizon, Keypair, Operation, TransactionBuilder, hash as sha256, xdr } from '@stellar/stellar-sdk';
import { config } from './config.ts';
import { BASE_FEE, addrVal, i128Val, invokeOn, submitOp } from './chain.ts';

export { sha256 };

/** Friendbot-fund a testnet account if it does not exist yet. */
export async function ensureFunded(publicKey: string): Promise<'existing' | 'funded'> {
  const existing = await fetch(`${config.horizonUrl}/accounts/${publicKey}`);
  if (existing.ok) return 'existing';
  const fb = await fetch(`${config.friendbotUrl}/?addr=${encodeURIComponent(publicKey)}`);
  if (!fb.ok) throw new Error(`friendbot failed for ${publicKey}: ${fb.status} ${await fb.text()}`);
  for (let i = 0; i < 20; i++) {
    const check = await fetch(`${config.horizonUrl}/accounts/${publicKey}`);
    if (check.ok) return 'funded';
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`account ${publicKey} was funded but Horizon has not indexed it yet`);
}

/** Deploy the demo token SAC (deterministic contract id for the asset). */
export async function deploySac(code: string, issuer: Keypair): Promise<{ tokenId: string; txHash: string | null }> {
  const asset = new Asset(code, issuer.publicKey());
  const tokenId = asset.contractId(config.networkPassphrase);
  const existing = await fetch(`${config.rpcUrl}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getLedgerEntries',
      params: { keys: [contractDataKey(tokenId)] },
    }),
  }).then((r) => r.json() as Promise<{ result?: { entries?: unknown[] } }>);
  if (existing.result?.entries?.length) return { tokenId, txHash: null };

  const res = await submitOp(Operation.createStellarAssetContract({ asset }), issuer, 'createStellarAssetContract');
  return { tokenId, txHash: res.hash };
}

/** Ledger key for a contract's instance entry (used to check existence). */
function contractDataKey(contractId: string): string {
  const key = xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(contractId).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent
    }),
  );
  return key.toXDR('base64');
}

/**
 * Create a classic trustline for asset `code`/`issuerPublic` on the holder's
 * account (needed before SAC mint — DECISIONS D14).
 * Classic operations cannot go through Soroban RPC's prepareTransaction, so
 * this submits directly to Horizon.
 */
export async function changeTrust(code: string, issuerPublic: string, holder: Keypair): Promise<string> {
  const asset = new Asset(code, issuerPublic);
  const horizon = new Horizon.Server(config.horizonUrl);
  const account = await horizon.loadAccount(holder.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(60)
    .build();
  tx.sign(holder);
  const res = await horizon.submitTransaction(tx);
  return res.hash;
}

export async function mintToken(tokenId: string, to: string, amount: bigint, issuer: Keypair): Promise<string> {
  const res = await invokeOn(tokenId, 'mint', [addrVal(to), i128Val(amount)], issuer);
  return res.hash;
}

/** Upload wasm and deploy a contract instance; returns the on-chain ids/hashes. */
export async function deployContract(
  wasm: Buffer,
  deployer: Keypair,
): Promise<{ contractId: string; wasmHash: string; uploadTxHash: string; deployTxHash: string }> {
  const upload = await submitOp(Operation.uploadContractWasm({ wasm }), deployer, 'uploadContractWasm');
  const wasmHash = Buffer.from(sha256(wasm)).toString('hex');
  const salt = crypto.randomBytes(32);
  const deploy = await submitOp(
    Operation.createCustomContract({ address: new Address(deployer.publicKey()), wasmHash: Buffer.from(wasmHash, 'hex'), salt }),
    deployer,
    'createCustomContract',
  );
  const contractId = String(deploy.result ?? '');
  if (!/^C[A-Z2-7]{55}$/.test(contractId)) {
    throw new Error(`unexpected deploy return value: ${String(deploy.result)}`);
  }
  return { contractId, wasmHash, uploadTxHash: upload.hash, deployTxHash: deploy.hash };
}
