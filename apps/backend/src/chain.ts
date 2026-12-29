import {
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk';

// Override the SDK's default BASE_FEE (100) to avoid fee overflow when
// many operations are packed into a single transaction (e.g. deploy + mint).
// The SDK sets this to 100 by default, but with 20+ operations in deployment
// scripts, the total fee (BASE_FEE * ops + resourceFee) can exceed uint32 max.
export const BASE_FEE = '10000';
import { config } from './config.ts';
import { keypair } from './signer.ts';

export const server = new rpc.Server(config.rpcUrl, {
  allowHttp: config.rpcUrl.startsWith('http://'),
});

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Transport-level RPC failures (as opposed to deterministic contract errors). */
function isTransientRpcError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.message} ${(err as { cause?: { code?: string } }).cause?.code ?? ''}` : String(err);
  return /fetch failed|connect timeout|timeout|timed out|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket|network|503|429|Account not found/i.test(msg);
}

/** Retry a read-only / transport RPC call with linear backoff. */
export async function withRpcRetry<T>(label: string, fn: () => Promise<T>, attempts = 6): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await sleep(700 * (i + 1));
    }
  }
  throw new Error(`${label} failed after ${attempts} attempts: ${(lastErr as Error)?.message ?? String(lastErr)}`);
}

// ------------------------------------------------------------- scval utils

export const addrVal = (a: string): xdr.ScVal => new Address(a).toScVal();
export const bytesVal = (hex: string): xdr.ScVal => xdr.ScVal.scvBytes(Buffer.from(hex, 'hex'));
export const i128Val = (v: bigint | string | number): xdr.ScVal =>
  nativeToScVal(BigInt(v), { type: 'i128' });
export const u64Val = (v: number | bigint): xdr.ScVal =>
  nativeToScVal(BigInt(v), { type: 'u64' });
export const u32Val = (v: number): xdr.ScVal => nativeToScVal(v, { type: 'u32' });
export const boolVal = (v: boolean): xdr.ScVal => nativeToScVal(v, { type: 'bool' });
export const vecVal = (items: xdr.ScVal[]): xdr.ScVal => xdr.ScVal.scvVec(items);

/** Build a contract struct ScVal from ordered [field, value] pairs. */
export function mapVal(entries: Array<[string, xdr.ScVal]>): xdr.ScVal {
  return xdr.ScVal.scvMap(
    entries.map(([k, v]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v })),
  );
}

export function hexOf(v: unknown): string {
  if (v == null) return '';
  if (Buffer.isBuffer(v)) return v.toString('hex');
  if (v instanceof Uint8Array) return Buffer.from(v).toString('hex');
  if (typeof v === 'string') return v;
  return String(v);
}

/** Soroban unit enum variants decode as ["Variant"]. */
export function asEnum(v: unknown): string {
  if (Array.isArray(v)) return String(v[0] ?? '');
  return String(v ?? '');
}

export function bigStr(v: unknown): string {
  if (typeof v === 'bigint') return v.toString();
  if (v == null) return '0';
  return String(v);
}

export function numOf(v: unknown): number {
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return v;
  return Number(v ?? 0);
}

// ------------------------------------------------------------------ reads

let viewSource: string | null = null;

function sourceAccount(): string {
  if (viewSource) return viewSource;
  try {
    viewSource = keypair('ngo').publicKey();
  } catch {
    viewSource = keypair('deployer').publicKey();
  }
  return viewSource;
}

/**
 * Read-only contract call via simulation. No transaction is submitted, so this
 * is free and safe to poll from the UI.
 */
export async function readView<T = unknown>(
  method: string,
  args: xdr.ScVal[] = [],
): Promise<T> {
  if (!config.contractId) throw new Error('CONTRACT_ID not configured');
  return readViewOn<T>(config.contractId, method, args);
}

/** Read-only simulated call against any contract (e.g. the factory or token SAC). */
export async function readViewOn<T = unknown>(
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
): Promise<T> {
  const account = await withRpcRetry(`getAccount(${sourceAccount().slice(0, 6)}…)`, () =>
    server.getAccount(sourceAccount()),
  );
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await withRpcRetry(`simulate ${method}`, () => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`simulate ${method} failed: ${sim.error}`);
  }
  const retval = sim.result?.retval;
  if (!retval) return undefined as T;
  return scValToNative(retval) as T;
}

// ----------------------------------------------------------------- writes

export interface InvokeResult {
  hash: string;
  ledger: number;
  result: unknown;
}

/**
 * Sign and submit a contract invocation, then wait for the ledger close.
 * Every write in this app goes through here — there is no mock path.
 */
export async function invoke(
  method: string,
  args: xdr.ScVal[],
  signer: Keypair,
): Promise<InvokeResult> {
  if (!config.contractId) throw new Error('CONTRACT_ID not configured');
  return invokeOn(config.contractId, method, args, signer);
}

/** Invoke any contract (e.g. the token SAC) with the same submit + poll flow. */
export async function invokeOn(
  contractId: string,
  method: string,
  args: xdr.ScVal[],
  signer: Keypair,
): Promise<InvokeResult> {
  const contract = new Contract(contractId);
  return submitOp(contract.call(method, ...args), signer, method);
}

/** Prepare (simulate + assemble), sign, submit and poll a single Stellar operation. */
export async function submitOp(
  operation: xdr.Operation,
  signer: Keypair,
  label = 'operation',
): Promise<InvokeResult> {
  const account = await withRpcRetry(`getAccount(${signer.publicKey().slice(0, 6)}…)`, () =>
    server.getAccount(signer.publicKey()),
  );
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(operation)
    .setTimeout(120)
    .build();

  // Retry only transient transport failures; deterministic contract errors are thrown immediately.
  let prepared;
  for (let i = 0; ; i++) {
    try {
      prepared = await server.prepareTransaction(tx);
      break;
    } catch (err) {
      if (i >= 4 || !isTransientRpcError(err)) throw err;
      await sleep(800 * (i + 1));
    }
  }
  prepared.sign(signer);

  let sent;
  for (let i = 0; ; i++) {
    try {
      sent = await server.sendTransaction(prepared);
      break;
    } catch (err) {
      if (i >= 4 || !isTransientRpcError(err)) throw err;
      await sleep(800 * (i + 1));
    }
  }
  if (sent.status === 'ERROR') {
    const detail = sent.errorResult ? sent.errorResult.toXDR('base64') : JSON.stringify(sent);
    throw new Error(`submit ${label} rejected by RPC: ${detail}`);
  }

  const hash = sent.hash;
  for (let i = 0; i < 45; i++) {
    let res;
    try {
      res = await server.getTransaction(hash);
    } catch {
      await sleep(1000);
      continue;
    }
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        hash,
        ledger: res.ledger,
        result: res.returnValue ? scValToNative(res.returnValue) : null,
      };
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error(`transaction ${hash} failed on-chain`);
    }
    await sleep(1000);
  }
  throw new Error(`transaction ${hash} (${label}) was not confirmed within 45s`);
}

export async function latestLedger(): Promise<number> {
  const res = await server.getLatestLedger();
  return res.sequence;
}

/** Horizon account balances (used by setup + donor wallet view). */
export async function horizonAccount(publicKey: string): Promise<unknown> {
  const res = await fetch(`${config.horizonUrl}/accounts/${publicKey}`);
  if (!res.ok) throw new Error(`horizon ${res.status} for ${publicKey}`);
  return res.json();
}
