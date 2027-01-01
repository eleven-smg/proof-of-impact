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
**2026-12-20 · accepted.** `ASSET_MODE=official|demo`. Demo mode issues `TUSD` ("Test USDC (TUSD)") with a faucet script and the UI badges it everywhere. We never call it USDC.
Status: **verified 2026-12-22.** Demo SAC re-issued under symbol `TUSD` → `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH` (SAC deploy tx `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e`, Horizon `successful:true`). Issuer = deployer `GBADTUTCW3LQ5NFD72HN6AUCOYWHFIM3OVXX5B5UBRVDWDB6N3EY75U7`.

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

## D12 — Campaign contract is deployed to testnet (real tx hashes)
**2026-12-22 · accepted.** `campaign.optimized.wasm` (SHA-256 `f629d9f5…36489`) deployed via `scripts/deploy.ts` (SDK `uploadContractWasm` + `createCustomContract`).
- Contract ID: `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL`
- Upload tx: `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b`
- Deploy tx: `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a` (Horizon `successful:true`, 2026-12-22T20:36:27Z)
Why it matters: the earlier blind `stellar contract deploy` CLI retries hit `TxSorobanInvalid` from quote/URL handling; the SDK path in `deployer.ts` submits + polls correctly. Root cause of the CLI failures was shell quoting of the network passphrase + URL, not the wasm.

## D13 — Native contract unit tests hit a GNU ld export-ordinal limit (wasm build is fine)
**2026-12-22 · noted.** `cargo test --target x86_64-pc-windows-gnu` fails at link with `ld.exe: error: export ordinal too large: 84588` (WinLibs gcc 16.1 PE export table limit; the k256/p256 crypto deps generate >65k exported symbols). This is a **native test-binary linker** limit, NOT a wasm-build limitation — `stellar contract build --target wasm32v1-none` produces a valid, deployable `campaign.wasm` (proven by D12). Plan: run the 43 `test.rs` unit tests through `stellar contract test` (in-VM, no native link) or a CI Linux runner; do not record "Rust is broken".

## D14 — Demo-token faucet/mint needs a trustline (funding is a demo-setup step)
**2026-12-22 · noted.** Minting the demo TUSD to donor/ngo via the SAC `mint` entry point returns `Error(Contract, #13)` until the recipient holds a trustline to the issuer. This does not affect the contract deploy (D12) or the token issuance (D5); it only gates funding demo wallets for the end-to-end lifecycle demo. Fix path for the e2e phase: `change_trust` the donor/ngo to the issuer, then issue via a native-asset payment (or a funded SAC `mint`). Logged here so it is not a mystery blocker.

## D15 — Factory contract: runtime invoke_contract forwarder; wasm fixture instead of cargo dev-dep
**2026-12-29 · accepted.** The factory does not link the campaign contract as a Cargo dev-dependency; it forwards calls at runtime via Soroban's `invoke_contract` into an address supplied at deploy time. Why: a dev-dependency would statically link the campaign crate into the factory's native test binary, tripping the same Windows GNU linker export-ordinal limit recorded in D13 (`ld.exe: export ordinal too large`). Instead, the compiled `campaign.optimized.wasm` (the one from D12) is loaded as a test fixture and invoked at runtime, keeping native test binaries free of the duplicated export set. Consequence: factory tests need the built wasm on disk (build-order dependency), and the forwarded calls are exercised end-to-end through the in-VM host rather than through typed Cargo-level bindings.

## D16 — D14 resolution: classic changeTrust via Horizon, then SAC mint
**2026-12-29 · accepted.** Resolves the trustline blocker from D14. Attempting the classic `changeTrust` operation through Soroban RPC fails (Soroban RPC rejects classic operations), so the trustline is established with a **classic transaction via Horizon** (`changeTrust` to the TUSD issuer), and only then does the SAC `mint` entry point succeed. This ordering is baked into `scripts/fund-demo.ts`: classic Horizon trustline first, SAC mint second, for each demo wallet. Consequence: funding the demo wallets now works end-to-end; the actual transaction hashes from these funding runs are recorded in `PROGRESS.md`.

## D17 — Transient RPC "Account not found" fixed by withRpcRetry
**2026-12-29 · noted.** The Soroban RPC/Horizon occasionally returned "Account not found" for accounts that demonstrably exist — a transient node/ledger-sync artifact, not a real missing account. Fix: a `withRpcRetry` wrapper in `apps/backend/src/chain.ts` retries such transient errors before surfacing them, so demo runs and scripts no longer fail on a single bad RPC response. Consequence: chain calls are slightly slower on flaky nodes but no longer hard-fail; genuine account errors still surface after the retry budget is exhausted.

## D18 — Human-only items: video and GitHub CI push verification (superseded by D21)
**2026-12-29 — superseded by D21.** Both items were completed later the same day: the narrated 1080p demo video is committed at `docs/demo/proof-of-impact-demo.mp4` (3:23, H.264 + AAC, verified with ffprobe/volumedetect), and GitHub Actions CI is green on pushed commits (e.g., run `52588521249` on `916b347`, success; later runs also green). DoraHacks BUIDL submission was the only human-login item (completed later — see D22).

## D21 — Video, Pages, CI and remaining human-only item (supersedes D18)
**2026-12-29 — accepted.** (1) Demo video recorded and committed: `docs/demo/proof-of-impact-demo.mp4` is 1920×1080 H.264 with AAC narration, duration 3:23.33, 6,782,165 bytes; audio verified non-silent (`mean_volume -24.3 dB`, `max_volume -5.1 dB`). (2) GitHub Pages is live from branch `orbit/proof-of-impact-v1` path `/docs`: landing page, `app/` static snapshot and `tour/onboarding.html` all returned HTTP 200. (3) GitHub Actions CI run `52588521249` on `916b347` completed success for backend, contract and Docker jobs. (4) The DoraHacks "Stellar Hacks: Full Orbit" BUIDL submission required an authenticated DoraHacks session and was completed later on 2027-01-01 (see D22).

## D19 — Local launcher spawns Node/Vite directly, no backend --watch
**2026-12-29 — accepted.** `scripts/dev.mjs` previously ran `pnpm`/`node --watch apps/backend/src/index.ts`; in the judge flow this caused repeated backend restarts (watch triggered by runtime SQLite/data files) and concurrent pnpm runs could corrupt node_modules. Now it spawns `process.execPath` for the API and the Vite JS entry directly, without `--watch`. Result: `node scripts/judge.mjs` reliably serves web `:5173` and API `:8787` and stayed stable while recording the demo video.

## D20 — Static read-only snapshot for public hosting
**2026-12-29 — accepted.** GitHub Pages only serves static files, so `scripts/snapshot-api.mjs` captures every GET the UI calls (36 endpoints from the live seeded backend) into `apps/web/src/demo-snapshot.json`. The `static` Vite mode (`VITE_STATIC_SNAPSHOT=1`, `VITE_BASE=./`, HashRouter, relative asset base) serves GETs from that snapshot, rejects writes with a clear Read-only error, and shows a read-only banner.

## D22 — DoraHacks BUIDL submitted via the signed-in platform API (supersedes D21 item 4)
**2027-01-01 — accepted.** The Proof of Impact BUIDL was created and published on DoraHacks for Stellar Hacks: Full Orbit (`2507`, track `4848` Default Track) using the signed-in `eleven-smg` session from a same-origin browser fetch: `POST /api/v1/hub/buidls/v2` → `201` (buidl `57889`), then `POST /api/v1/hub/hackathons/2507/publish-buidl` → `200 {"success":true}` (application `63647`). Public URL: <https://dorahacks.io/buidl/57889>. Verification: `GET /api/v1/hub/buidls/57889` returns `review_status: 1`, and `GET /api/v1/hub/hackathons/2507/buidls` lists entry `63647` with `status: 4`. Proof saved in `docs/submission/dorahacks-submission.json` + screenshots. Consequence: no human-login items remain on the submission path.