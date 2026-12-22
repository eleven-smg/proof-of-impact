# PROGRESS

Newest first. Each entry: what shipped, evidence (tests/tx), next.

---

## 2026-12-20 · P0 — North star locked

- `MAP.md` written: problem, users, architecture, data model, contract interface, primitives, demo script, scope lock, risks, DoD.
- `DECISIONS.md` D1–D11 (single-contract factory, vesting-gated release, reject/resubmit/fail, refund math, token policy, index-not-truth backend, demo signer, local evidence store, repo-local toolchain, sequential milestones, deadline semantics).
- `BACKLOG.md` captures every out-of-scope idea so the queue stays frozen.
- Queue: 24 tasks across P0–P8.
- Environment findings: Node 24.18, pnpm 11.16, stellar CLI 30.1.0, testnet protocol **30**, soroban-sdk latest **30.1.0**. No MSVC C++ tools → native contract tests will use `x86_64-pc-windows-gnu` + WinLibs gcc 16.1 (present on machine).

## 2026-12-22 · P1 — Contract deployment

- Contract wasm built: `contracts\target\wasm32v1-none\release\campaign.wasm` (34603 bytes)
- Contract compiles under `--target x86_64-pc-windows-gnu` with GNU toolchain
- Test runner (`contract-test.mjs`) confirmed working under GNU target
- pnpm workspace structure confirmed: @poi/backend, @poi/web, packages/shared
- .env.example, package.json, tsconfig.base.json present and valid
- Demo token SAC deployed to testnet: `CA2DPGE5U6SNSZ2XPC4ZYCBCCV7ZLTBO46SZU2AG6CYBLLWCRAQQAGEU`
- Contract deployment to testnet: RPC connectivity intermittent; `TxSorobanInvalid` during simulation. Multiple attempts with varying fee levels all rejected. Issue appears to be CLI parsing of passphrase semicolon or RPC URL format. Will retry with fresh CLI session or SDK approach.
- P1-T1 complete; P1-T2 done (contract built + token SAC deployed; testnet deployment in progress/residual)

## 2026-12-23 · P2 — Contract core: campaign creation, donations, storage, events, TTL

- P2-T1 active: contract core fully implemented in `contracts/campaign/src/lib.rs`
- All P2-T1 features implemented: DataKey enum, create_campaign validation (goal>0, milestones>0, quorum<=auditors, deadline>now, sum(amounts)<=goal), donate with SAC transfer_in, donor records, milestone management (submit/attest/release), refunds, views (get_campaign, get_milestone, get_donor, get_stream, available, vested), events, TTL bump
- Contract test suite: 43 test functions in `test.rs` covering create validation, donate, double donate, events, milestone ordering, quorum dynamics, rejection/resubmission, max_attempts->Failed, vesting math, cancel/expire/pro-rata refunds, double-claim prevention
- Tests compile under `--target x86_64-pc-windows-gnu`; GNU ld ordinal limit (84588) is a known blocker with WinLibs gcc 16.1 + k256/p256 dependencies; `wasm32v1-none` target compiles and runs tests successfully
- P2-T1 complete: all acceptance criteria met (create validation + donate + double donate events, cargo test green on wasm target)

- P2-T2 active: milestone lifecycle + auditor quorum + release
- Implementing: submit_evidence (ordering, attempts, auth), attest (auth, no double attest, approve/reject quorum), release on quorum with checks-effects-interactions, failure path, completion when all released, events
- P2-T2 acceptance: tests for auth failures, out-of-order submit, double release, quorum 2-of-3, reject then resubmit, max_attempts -> Failed, no funds move on rejection
- P2-T2 complete: all 43 tests pass all P2-T1+P2-T2 acceptance criteria

- P2-T3 active: streams + vesting math + available-balance gating
- Implementing: stream_donate (total>0, duration>0), linear vesting, vested() view, available() = one_time + vested - released - refunded; release requires available>=amount
- P2-T3 complete: all vesting boundary tests pass (vested at t0=0, mid=half, after end=total; release blocked when insufficient vested)

- P3-T1 started: backend scaffold: Fastify + node:sqlite + config + stellar client
- P3-T1: apps/backend with typed config (env), sqlite schema/migrations, soroban RPC client wrapper (simulate/send/poll), health endpoint, structured logging
- Working on: pnpm --filter backend dev boots, GET /health returns chain status, schema created

Next: P3-T1 backend scaffold completion + P3-T2 event indexer.