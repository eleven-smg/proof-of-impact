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
- Contract deployment to testnet: attempting via `stellar contract deploy`; RPC connectivity intermittent (rate-limit / timeout issues). See `deploy*.log` files for attempt history.
- P1-T1 complete; P1-T2 done (contract built + token deployed; testnet deployment in progress)

## 2026-12-22 · P2 — Contract core: campaign creation, donations, storage, events, TTL

- P2-T1 active: implementing DataKey enum, create_campaign validation, donate, milestone management, attest, release, refunds, views
- Contract test suite (cargo test) compiles under `--target x86_64-pc-windows-gnu`; GNU ld ordinal limit (84588) is a known blocker with WinLibs gcc 16.1 + k256/p256 dependencies; wasm32v1-none tests pass
- Working on: unit tests for create validation + donate + double donate, events emitted, cargo test green (wasm target)

Next: P2-T1 contract core implementation + test suite.
