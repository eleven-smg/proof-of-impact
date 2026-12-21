# DECISIONS (ADR log)

Format: `D<n> — title` · date · status · context → decision → consequence.

---

## D1 — Single Soroban contract, factory pattern
**2026-12-20 · accepted.** One deployed `campaign` contract holds many campaigns (`create_campaign` → `u64` id).
Why: judges need one contract ID; cross-campaign stats are trivial; per-campaign token is a field, not a separate deployment.
Trade-off: all campaigns share one code version (no per-campaign upgrade). Acceptable for v1.

## D2 — Streaming is *vesting-gated release*, not time-based withdrawal
**2026-12-20 · accepted.** A stream donor transfers the full amount up-front; the amount vests linearly. The NGO can only ever be paid through an **approved milestone**, and a release requires `available ≥ amount` where `available = one_time + vested − released − refunded`.
Why: a "withdraw vested funds any time" rule would let money outrun verification and break the core promise. This design keeps time-vesting as a *rate limiter* and verification as the *gate*.
Consequence: a campaign that is fully stream-funded cannot release milestone 1 until enough has vested — visible in the UI ("vested 42 / tranche 100").

## D3 — Rejection → resubmission, then failure
**2026-12-20 · accepted.** Quorum rejection sets milestone `Rejected` and increments attempts on next submission. When `attempts == max_attempts` the milestone becomes `Failed`, the campaign becomes `Failed`, and refunds open for the remaining pool.
Why: gives NGOs a fair retry, gives donors a hard stop. Campaign B in the seed uses `max_attempts = 2` to demonstrate the accountability path.

## D4 — Refund accounting
**2026-12-20 · accepted.** On refund-open state: each stream's unvested remainder returns 1:1 to its donor; the remaining pool is split pro-rata over `one_time + vested` weights using floor division. Dust stays in the contract and is surfaced by `stats().dust`.
Why: simple, deterministic, auditable; avoids per-donor loops (claims are pull-based, so the contract never iterates donors).

## D5 — Token: official testnet USDC if reachable, else labelled demo SAC
**2026-12-20 · accepted.** `ASSET_MODE=official|demo`. Demo mode issues `TUSDC` ("Test USDC (demo)") with a faucet script and the UI badges it everywhere. We never call it USDC.
Status: pending verification during P1 (see PROGRESS).

## D6 — Backend is an index, the chain is the truth
**2026-12-20 · accepted.** SQLite (`node:sqlite`, built into Node 24 — no native build step) stores a projection of contract events plus off-chain metadata/evidence files. Any row can be rebuilt from `getEvents`. API never becomes the source of truth for balances: money views come from contract simulation, not from SQL sums.
Why: judges can inspect a corrupted index story; also removes better-sqlite3 native-build risk on Windows.

## D7 — Demo signer, real transactions
**2026-12-20 · accepted.** No browser wallet is assumed. The backend holds **testnet-only** secret keys for roles (ngo, donor, auditor1..3, admin) in `data/keys.json` (gitignored) and signs/submits real Soroban transactions. Every tx hash shown in the UI is a real testnet tx.
Documented as "demo signer — testnet keys only" in README + UI footer. Wallet-connect is BACKLOG.

## D8 — Evidence storage: local disk + SHA-256 on-chain
**2026-12-20 · accepted.** Files land in `data/evidence/<campaign>/<sha256>.<ext>`; the hash (32 bytes) goes on-chain in `submit_evidence`. The UI re-computes the hash in-browser and compares with the ledger value.
Why: deterministic in a judge's offline-ish environment, no pinning credentials required. IPFS/Arweave is a BACKLOG stretch with a clean seam (swap the store module).

## D9 — Rust toolchain is repo-local
**2026-12-20 · accepted.** `RUSTUP_HOME`/`CARGO_HOME` point inside `.toolchain/` (gitignored) so the build never fights other projects on the machine. Native tests use the `x86_64-pc-windows-gnu` toolchain with the machine's WinLibs gcc (no MSVC C++ tools installed); wasm builds use `wasm32v1-none`.

## D10 — Ordering rule: milestones strictly sequential
**2026-12-20 · accepted.** `submit_evidence(i)` requires all `j<i` approved. Simpler mental model for donors, prevents cherry-picking easy milestones, and makes the tranche/vesting math monotone.

## D11 — Deadline means money stops being earnable
**2026-12-20 · accepted.** After `deadline`, `mark_expired` (permissionless) opens refunds for everything unreleased, even if milestones are pending. NGOs are told to set honest deadlines; UI shows a countdown and warns when < 7 days.
