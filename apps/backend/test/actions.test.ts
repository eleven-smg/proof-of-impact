/**
 * Action helper unit tests (offline).
 *
 * Exercises the pure/foundation helpers in actions.ts: sha256 hashing for
 * evidence + requirement hashes, Soroban contract-error decoding into
 * user-facing messages, and actor resolution against the demo keyring.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-actions-'));
process.env.DATA_DIR = tmp;
process.env.DB_PATH = path.join(tmp, 'poi.sqlite');
process.env.KEYS_PATH = path.join(tmp, 'keys.json');
process.env.CONTRACT_ID = '';
process.env.TOKEN_ID = '';
process.env.FACTORY_ID = '';
process.env.LOG_LEVEL = 'silent';

let actions: typeof import('../src/actions.ts');
let signer: typeof import('../src/signer.ts');

before(async () => {
  signer = await import('../src/signer.ts');
  signer.writeKeys(signer.generateKeys());
  actions = await import('../src/actions.ts');
});

test('sha256Hex matches known SHA-256 vectors for strings and buffers', () => {
  assert.equal(
    actions.sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
  assert.equal(
    actions.sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  const buf = Buffer.from('abc', 'utf8');
  assert.equal(actions.sha256Hex(buf), actions.sha256Hex('abc'));
  assert.match(actions.sha256Hex('proof-of-impact'), /^[0-9a-f]{64}$/);
});

test('friendlyError preserves ActionError status and message', () => {
  const err = new actions.ActionError('Campaign is not active.', 409);
  assert.deepEqual(actions.friendlyError(err), { status: 409, message: 'Campaign is not active.' });
});

test('friendlyError decodes known Soroban contract error codes', () => {
  const decode = (code: number) =>
    actions.friendlyError(new Error(`simulation failed: HostError: Error(Contract, #${code})`));
  assert.deepEqual(decode(9), { status: 400, message: 'Only the NGO that owns this campaign can do that.' });
  assert.deepEqual(decode(10), { status: 400, message: "This account is not on the campaign's auditor panel." });
  assert.deepEqual(decode(19), { status: 400, message: 'Refund already claimed for this donor.' });
  assert.deepEqual(decode(29), { status: 400, message: 'Nothing to claim for this donor.' });
});

test('friendlyError falls back cleanly for an unknown contract code', () => {
  assert.deepEqual(actions.friendlyError(new Error('Error(Contract, #999)')), {
    status: 400,
    message: 'Contract error #999',
  });
});

test('friendlyError maps insufficient-balance errors to a 400 test-wallet hint', () => {
  const res = actions.friendlyError(new Error('transaction simulation failed: balance is not sufficient'));
  assert.equal(res.status, 400);
  assert.match(res.message, /Test wallet balance too low/);
});

test('friendlyError returns a truncated 500 for unexpected errors', () => {
  const res = actions.friendlyError(new Error('x'.repeat(500)));
  assert.equal(res.status, 500);
  assert.equal(res.message.length, 300);
  assert.equal(res.message, 'x'.repeat(300));
  assert.deepEqual(actions.friendlyError('plain string failure'), {
    status: 500,
    message: 'plain string failure',
  });
});

test('actorAddress resolves the default, role names, public keys and rejects unknowns', () => {
  const fallback = actions.actorAddress(undefined);
  assert.equal(fallback.role, 'donor');
  assert.equal(fallback.address, signer.publicKey('donor'));

  const byRole = actions.actorAddress('auditor1');
  assert.equal(byRole.role, 'auditor1');
  assert.equal(byRole.address, signer.publicKey('auditor1'));

  const byPublicKey = actions.actorAddress(signer.publicKey('ngo'));
  assert.equal(byPublicKey.role, 'ngo');
  assert.equal(byPublicKey.address, signer.publicKey('ngo'));

  const customFallback = actions.actorAddress(null, 'ngo');
  assert.equal(customFallback.role, 'ngo');

  assert.throws(
    () => actions.actorAddress('not-a-real-actor'),
    (err: unknown) => err instanceof actions.ActionError && err.status === 400 && /Unknown actor/.test(err.message),
  );
});
