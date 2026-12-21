# MAP — Proof of Impact (Stellar Hacks: Full Orbit, Proof of Impact track)

> **North star:** make charitable money move only when reality is verified.
> A donation is not a promise. It is an escrow that unlocks when the books, the photos and the auditors agree.

---

## 1. Problem

- Donors cannot tell whether money was used as promised. Charity "impact reports" are self-reported, slow, and unauditable.
- NGOs live on lumpy funding: a grant lands, then 6 months of silence. Cash-flow whiplash kills programmes.
- Intermediaries (platforms, foundations, fiscal sponsors) add cost and opacity; the audit trail is a PDF in someone's inbox.

## 2. Solution (one paragraph)

**Proof of Impact** is a Soroban campaign vault on Stellar. An NGO opens a campaign with a goal, a deadline and an ordered list of milestones. Donors give **once** or **stream** (linear vesting). Money sits in escrow. When the NGO finishes a milestone it submits an evidence bundle (photos, receipts, invoices); only the SHA-256 hash goes on-chain. A pre-committed auditor panel (e.g. 2-of-3) attests the evidence. On quorum approval the milestone tranche is released to the NGO. On quorum rejection the NGO may resubmit; after `max_attempts` failures the campaign fails and donors reclaim their money pro-rata. After the deadline, anything unreleased is refundable. Every transition emits an on-chain event, so the public ledger *is* the audit trail.

## 3. Users & jobs-to-be-done

| User | JTBD | Surface |
|---|---|---|
| **Donor** (diaspora, DAO, CSR officer, small giver) | "Give me proof before my money moves; let me see the receipts and get out if it goes wrong." | Public campaign page, donor dashboard, refund claim, CSV/impact certificate |
| **NGO / field org** | "Fund the programme continuously and get paid the moment work is verified." | NGO console: create campaign, upload evidence, watch quorum |
| **Auditor** (accountant, local partner, community rep) | "Let me attest evidence with a tamper-evident record of what I approved and why." | Auditor console: queue, evidence viewer, approve/reject + reason |
| **Judge / observer** | "Show me it works in 3 minutes." | Judge Mode (one-click seeded on-chain scenario) + explorer tx links |

## 4. Why Stellar / Soroban

- USDC + near-zero fees + 5s finality = micro-tranches and streams are economically sane (a $3 tranche is not eaten by fees).
- Soroban gives expressive escrow state machines with first-class auth (`require_auth`), custom tokens (SAC), events, and TTL management — no L2 sequencer trust assumptions.
- Stellar's DNA is aid disbursement and remittances (SDF aid programmes, 130+ country anchor network). The buyer already exists.

## 5. Differentiation

Winners in adjacent tracks (ColdProof, Fermata/Tempex, Bido, Gleyo) prove the appetite for *pay-on-proof*. Almost all stop at "escrow releases on a signature".
**Proof of Impact = pay-on-verified-impact:** ordered milestones + independent auditor quorum + evidence hashes on-chain + time-vested streaming donations that can never outrun verification + public refund path when the NGO fails. It is not a donation button; it is an accountability protocol.

## 6. Architecture

```
┌──────────────────────────────┐        ┌─────────────────────────────┐
│  web (Vite + React + TW)     │        │  Soroban testnet            │
│  ├ public campaign pages     │  REST  │  campaign contract          │
│  ├ NGO console               │◄──────►│  ├ campaign escrow          │
│  ├ auditor console           │        │  ├ milestone state machine  │
│  ├ donor dashboard           │        │  ├ auditor quorum           │
│  └ Judge Mode                │        │  ├ linear streams           │
└──────────────┬───────────────┘        │  └ pro-rata refunds         │
               │                        └──────────▲──────────────────┘
               │                                   │ submit / simulate
┌──────────────▼───────────────┐        ┌──────────┴──────────────────┐
│  backend (Fastify, TS)       │        │  @stellar/stellar-sdk       │
│  ├ REST API                  │────────┤  Soroban RPC client         │
│  ├ evidence store (SHA-256)  │        │  (sign + send + poll)       │
│  ├ SQLite index of events    │        └─────────────────────────────┘
│  ├ metadata store (JSON)     │
│  └ demo signer (testnet keys)│        Horizon/explorer links for tx
└──────────────────────────────┘
```

### Trust boundaries

- **On-chain (authoritative):** campaign parameters hash, milestone amounts, evidence hashes, attestations, releases, refunds, vesting math.
- **Off-chain (verifiable, not trusted blindly):** evidence files and campaign metadata JSON. Every file's SHA-256 is anchored on-chain; anyone can re-hash the file and compare with the ledger. Backend is a convenience index — it can lie about display but cannot move money or forge a hash match.
- **Auditor keys** are ordinary Stellar accounts listed in the campaign at creation; quorum is enforced by the contract.

## 7. Data model

### On-chain

```rust
Campaign {
  id: u64, ngo: Address, token: Address,
  goal: i128, deadline: u64, metadata_hash: BytesN<32>,
  status: Active | Completed | Failed | Cancelled | Expired,
  total_donated: i128,   // one-time + streamed totals deposited
  total_released: i128,  // paid to NGO against verified milestones
  verified_total: i128,  // sum of approved milestone amounts
  auditors: Vec<Address>, quorum: u32, max_attempts: u32,
  milestone_count: u32, released_count: u32,
  created_at: u64,
}

Milestone {              // keyed (campaign_id, idx)
  amount: i128, requirement_hash: BytesN<32>,
  status: Locked | Pending | Rejected | Approved | Failed,
  attempts: u32, evidence_hash: Option<BytesN<32>>, note_hash: Option<BytesN<32>>,
  approvals: Vec<Address>, rejections: Vec<Address>,
  submitted_at: u64, released_at: u64,
}

Stream {                 // keyed (campaign_id, stream_id)
  donor: Address, total: i128, start: u64, duration: u64,
  withdrawn: i128,     // refunded portion settled at expiry
}

DonorRecord {            // keyed (campaign_id, donor)
  one_time: i128, streams: Vec<u64>, refund_claimed: bool,
}
```

### Off-chain (SQLite, rebuildable from events)

`campaigns`, `milestones`, `donations`, `streams`, `attestations`, `evidence`, `refunds`, `events_seen(cursor)`, `tx_log`.

## 8. Contract interface (public)

```rust
// lifecycle
create_campaign(ngo, token, goal, deadline, metadata_hash, milestones: Vec<MilestoneSpec>,
                auditors: Vec<Address>, quorum, max_attempts) -> u64
donate(campaign_id, donor, amount)
stream_donate(campaign_id, donor, total, duration) -> u64
submit_evidence(campaign_id, milestone_id, ngo, evidence_hash, note_hash)
attest(campaign_id, milestone_id, auditor, approve, reason_hash)
cancel_campaign(campaign_id, ngo)          // only before any release
mark_expired(campaign_id)                  // permissionless after deadline
claim_refund(campaign_id, donor) -> i128
// views
get_campaign(id) -> CampaignView           // includes raised/locked/available/vested
get_milestone(id, idx) -> MilestoneView
get_donor(id, donor) -> DonorView
get_stream(id, stream_id) -> StreamView
list_campaigns() -> Vec<u64>
stats() -> GlobalStats
```

### Rules that matter

1. Milestones are **ordered**: `submit_evidence(i)` requires all `j < i` to be `Approved`.
2. Release is **pull-free** (contract pushes to NGO) and happens **inside** the quorum-reaching `attest` call: `effects → transfer` ordering, `Released` set before the token call.
3. `available(id)` = `one_time_deposits + vested_streams − released − refunds_paid`. Milestone release requires `available >= amount`; streams therefore can never be withdrawn ahead of verification.
4. A rejection at quorum moves the milestone to `Rejected`; `attempts == max_attempts` ⇒ milestone `Failed` and campaign `Failed` ⇒ refunds open.
5. `mark_expired` after `deadline` (if not Completed) ⇒ refunds open.
6. Refund: unvested stream remainder returns 1:1; the rest of the pool is split pro-rata by `one_time + vested` weight. Floor division; dust (< donor count stroops) stays in contract and is reported by `stats()`.
7. Every state change bumps TTLs (instance + touched persistent keys) and emits an event.

## 9. Stellar primitives used

- Soroban smart contract (Rust, `soroban-sdk`), deployed to **testnet**, invoked via `soroban-rpc` (`simulateTransaction` → `sendTransaction` → `getTransaction`).
- Stellar Asset Contract (SAC) for the donation token: official testnet USDC if obtainable, otherwise a clearly-labelled **Test USDC (demo)** SAC issued by our script (`ASSET_MODE=demo`).
- `require_auth` on NGO / donor / auditor; `Address` role separation across distinct testnet keypairs.
- Contract events as the indexer's source of truth; Horizon/Stellar Expert links for humans.
- TTL extension for long-lived campaigns.

## 10. Demo script (3 minutes)

1. Judge Mode → Campaign A *Solar lamps for 3 villages*: 3 milestones; M1 **verified & released** (2/3 auditors), M2 **pending** (1/3), M3 **locked**. Show evidence gallery + hashes + tx hashes.
2. Donate 25 test-USDC once → progress bar, escrow balance.
3. Start a stream (100 over 60s) → live vested counter ticks; point out NGO **cannot** withdraw it until a milestone is approved.
4. As NGO, submit M2 evidence (upload photo/receipt) → hash appears, tx link.
5. As auditor #2, approve → quorum reached → tranche released; NGO balance + released counter move. Show the `release` event tx.
6. Campaign B *Clean water*: evidence rejected twice → campaign **Failed** → donors claim pro-rata refunds → show refund tx + donor receipt.
7. Impact dashboard: donated / released-only-after-verification / locked / evidence count / auditor actions. Impact certificate page with tx hash.

## 11. Scope lock (v1.0)

IN: single `campaign` contract (create/donate/stream/milestone/attest/release/expire/cancel/refund/views), Rust unit tests, testnet deploy, Fastify backend + SQLite index + local evidence store + SHA-256 anchoring, React frontend (public, NGO, auditor, donor, dashboard, judge mode), seed + judge scripts, CI, docs, demo video script, submission assets.

OUT (→ `BACKLOG.md`): matching pool / quadratic funding, impact NFTs, MCP tool, real IPFS pinning, recurring monthly giving, fiat on/off-ramp, KYC/vetting, mainnet, mobile app, multi-sig NGO treasuries, fiat FX, email notifications.

## 12. Risks & fallbacks (log in DECISIONS.md)

| Risk | Fallback |
|---|---|
| Official testnet USDC not obtainable | Deploy `Test USDC (demo)` SAC via script; `ASSET_MODE` switch; never called official |
| Rust wasm build/toolchain blocks | Repo-local rustup toolchain (already provisioned); if deploy still blocked, keep tested source + deploy minimal contract; never fake a tx |
| No wallet extension in judge's browser | Server-side demo signer with distinct testnet role keys; signed txs are real, keys are testnet-only |
| IPFS unavailable | Local evidence store + on-chain SHA-256; hash verification UI |
| No hosting credentials | `pnpm judge` local one-command run; hosting flagged as human follow-up |
| Windows without MSVC linker | Use `stable-x86_64-pc-windows-gnu` + bundled WinLibs gcc for native tests |

## 13. Definition of Done (v1.0)

- Contract deployed to testnet; IDs + deploy/invoke tx hashes in README and SUBMISSION.md.
- `cargo test` green (≥ 25 tests covering auth, ordering, double-release, quorum, reject/resubmit, vesting math, refunds, invalid transitions) and `pnpm test` green for backend.
- Judge Mode produces real on-chain state for Campaign A (released/pending/locked) and Campaign B (failed + refunded) with verifiable tx hashes.
- Frontend covers all five surfaces, responsive, no dead buttons.
- README (architecture, run, walkthrough, limitations), JUDGE_GUIDE, SUBMISSION, demo script, CI workflow, `.env.example`.
- Fresh clone → `pnpm setup && pnpm seed && pnpm dev` works.
