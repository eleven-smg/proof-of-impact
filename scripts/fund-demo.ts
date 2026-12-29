/**
 * Fund the demo wallets with demo TUSD on Stellar testnet (solves D14).
 *
 *   node scripts/fund-demo.ts
 *
 * For the three roles that move demo tokens (ngo, donor, donor2):
 *   1. create the TUSD trustline (classic `changeTrust`, signed by the role)
 *   2. mint demo TUSD through the deployed SAC `mint` (signed by the issuer/deployer)
 *
 * Idempotent: skips a trustline that already exists and only tops up balances
 * below the target. Prints public addresses + tx hashes only, never secrets.
 */
import { config } from '../apps/backend/src/config.ts';
import { addrVal, i128Val, invokeOn } from '../apps/backend/src/chain.ts';
import { changeTrust } from '../apps/backend/src/deployer.ts';
import { keypair, loadKeys, type RoleName } from '../apps/backend/src/signer.ts';

const U = 10_000_000n;
const TARGETS: Array<{ role: RoleName; amount: bigint }> = [
  { role: 'ngo', amount: 500n * U },
  { role: 'donor', amount: 5000n * U },
  { role: 'donor2', amount: 2000n * U },
];

interface HorizonBalance {
  asset_type: string;
  asset_code?: string;
  asset_issuer?: string;
  balance: string;
}

async function balances(publicKey: string): Promise<HorizonBalance[] | null> {
  const res = await fetch(`${config.horizonUrl}/accounts/${publicKey}`);
  if (!res.ok) return null;
  const json = (await res.json()) as { balances?: HorizonBalance[] };
  return json.balances ?? [];
}

async function main() {
  const keys = loadKeys();
  const issuer = keypair('deployer');
  if (!config.tokenId) throw new Error('TOKEN_ID missing in .env');
  const symbol = config.tokenSymbol;

  for (const { role, amount } of TARGETS) {
    const kp = keypair(role);
    const pub = kp.publicKey();
    let bals = await balances(pub);
    if (!bals) throw new Error(`${role} account ${pub} is not funded on testnet`);

    const line = bals.find((b) => b.asset_code === symbol && b.asset_issuer === issuer.publicKey());
    if (!line) {
      const txHash = await changeTrust(symbol, issuer.publicKey(), kp);
      console.log(`[fund] ${role.padEnd(7)} trustline ${symbol} created · tx ${txHash}`);
      bals = (await balances(pub)) ?? [];
    } else {
      console.log(`[fund] ${role.padEnd(7)} trustline ${symbol} already present`);
    }

    const held = BigInt(Math.round(Number(bals.find((b) => b.asset_code === symbol && b.asset_issuer === issuer.publicKey())?.balance ?? '0') * 1e7));
    if (held < amount) {
      const topUp = amount - held;
      const res = await invokeOn(config.tokenId, 'mint', [addrVal(pub), i128Val(topUp)], issuer);
      console.log(`[fund] ${role.padEnd(7)} minted ${Number(topUp) / 1e7} ${symbol} · tx ${res.hash}`);
    } else {
      console.log(`[fund] ${role.padEnd(7)} already holds ${Number(held) / 1e7} ${symbol}`);
    }
  }
  console.log('[fund] demo wallets funded');
}

main().catch((err) => {
  console.error('[fund] failed:', err);
  process.exit(1);
});
