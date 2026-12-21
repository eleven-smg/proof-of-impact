import fs from 'node:fs';
import path from 'node:path';
import { Keypair } from '@stellar/stellar-sdk';
import { config } from './config.ts';

export type RoleName = 'deployer' | 'ngo' | 'donor' | 'donor2' | 'auditor1' | 'auditor2' | 'auditor3';

export const ROLE_LABELS: Record<RoleName, string> = {
  deployer: 'Platform deployer',
  ngo: 'NGO · Solar Future Collective',
  donor: 'Donor · Amina Diallo',
  donor2: 'Donor · Kofi Mensah',
  auditor1: 'Auditor · Amara Okafor (chartered accountant)',
  auditor2: 'Auditor · Luis Ferreira (independent engineer)',
  auditor3: 'Auditor · Chen Wei (community representative)',
};

export const PUBLIC_ROLES: RoleName[] = ['ngo', 'donor', 'donor2', 'auditor1', 'auditor2', 'auditor3'];

export interface KeyRecord {
  public: string;
  secret: string;
}

export type Keyring = Record<RoleName, KeyRecord>;

let cache: Keyring | null = null;

export function keysExist(): boolean {
  return fs.existsSync(config.keysPath);
}

export function loadKeys(): Keyring {
  if (cache) return cache;
  if (!fs.existsSync(config.keysPath)) {
    throw new Error(
      `No demo keys at ${config.keysPath}. Run \`pnpm setup\` to generate and fund testnet identities.`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(config.keysPath, 'utf8')) as Partial<Keyring>;
  for (const role of Object.keys(ROLE_LABELS) as RoleName[]) {
    if (!raw[role]?.public || !raw[role]?.secret) {
      throw new Error(`Demo keyring is missing role "${role}". Re-run \`pnpm setup\`.`);
    }
  }
  cache = raw as Keyring;
  return cache;
}

export function writeKeys(keyring: Keyring): void {
  fs.mkdirSync(path.dirname(config.keysPath), { recursive: true });
  fs.writeFileSync(config.keysPath, JSON.stringify(keyring, null, 2), { mode: 0o600 });
  cache = keyring;
}

export function generateKeys(): Keyring {
  const make = (): KeyRecord => {
    const kp = Keypair.random();
    return { public: kp.publicKey(), secret: kp.secret() };
  };
  return {
    deployer: make(),
    ngo: make(),
    donor: make(),
    donor2: make(),
    auditor1: make(),
    auditor2: make(),
    auditor3: make(),
  };
}

export function keypair(role: RoleName | string): Keypair {
  const ring = loadKeys();
  const rec = ring[role as RoleName];
  if (!rec) throw new Error(`Unknown role "${role}"`);
  return Keypair.fromSecret(rec.secret);
}

export function publicKey(role: RoleName | string): string {
  return loadKeys()[role as RoleName]?.public ?? '';
}

export function labelFor(address: string): string | null {
  try {
    const ring = loadKeys();
    for (const role of Object.keys(ring) as RoleName[]) {
      if (ring[role].public === address) return ROLE_LABELS[role];
    }
  } catch {
    /* no keyring yet */
  }
  return null;
}

/** Resolve an actor: either a known role name or a raw public key. */
export function resolveActor(actor?: string | null): RoleName {
  if (!actor) return 'donor';
  const ring = loadKeys();
  if (actor in ring) return actor as RoleName;
  for (const role of Object.keys(ring) as RoleName[]) {
    if (ring[role].public === actor) return role;
  }
  throw new Error(`Unknown actor "${actor}"`);
}
