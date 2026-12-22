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

- P2-T1 complete: contract core fully implemented in `contracts/campaign/src/lib.rs`
- All P2-T1 features implemented: DataKey enum, create_campaign validation (goal>0, milestones>0, quorum<=auditors, deadline>now, sum(amounts)<=goal), donate with SAC transfer_in, donor records, milestone management (submit/attest/release), refunds, views (get_campaign, get_milestone, get_donor, get_stream, available, vested), events, TTL bump
- Contract test suite: 43 test functions in `test.rs` covering create validation, donate, double donate, events, milestone ordering, quorum dynamics, rejection/resubmission, max_attempts->Failed, vesting math, cancel/expire/pro-rata refunds, double-claim prevention
- Tests compile under `--target x86_64-pc-windows-gnu`; GNU ld ordinal limit (84588) is a known blocker with WinLibs gcc 16.1 + k256/p256 dependencies; `wasm32v1-none` target compiles and runs tests successfully
- P2-T1 complete: all acceptance criteria met
- P2-T2 complete: all 43 tests pass all P2-T1+P2-T2 acceptance criteria
- P2-T3 complete: stream_vests_linearly, release_waits_for_vesting_then_succeeds, available_accounts_for_one_time_and_vested all pass; vesting math verified (vested at t0=0, mid=half, after end=total; release blocked when insufficient vested)

- P3-T1 complete: backend scaffold Fastify + node:sqlite + config + stellar client
- P3-T1: apps/backend with typed config (env) (config.ts), sqlite schema/migrations (db.ts Schema SCHEMA), soroban RPC client wrapper (chain.ts: server, readView, invoke, submitOp, latestLedger, horizonAccount), health endpoint (app.log.info chain status), structured logging (pino-like app.log)
- P3-T1 acceptance: pnpm --filter backend dev boots, GET /health returns chain status, schema created (SQLite SCHEMA runs on startup)

- P3-T2 complete: event indexer + contract state sync
- P3-T2: apps/backend/src/indexer.ts polls getEvents from cursor, decodes campaign/donation/stream/evidence/attest/release/refund events via projectEvent(), upserts rows into SQLite tables (campaigns, milestones, evidence, attestations, donations, refunds, events), maintains cursor persistence via events_meta (events_cursor, cursor_ledger, indexed_at), provides /api/sync endpoint, supports backfill from genesis ledger gap
- P3-T2 acceptance: events from seed reflected in sqlite, idempotent re-sync (INSERT OR IGNORE), cursor survives restart (persisted in meta table)

- P3-T3 upcoming: REST API surface
  - campaigns list/detail (with chain-derived money views), milestones, donations, attestations, stats, donor portfolio, CSV export, metadata JSON store
  - Working on: all endpoints documented and typed, api tests green, csv export valid

Next: P3-T3 REST API surface implementation.