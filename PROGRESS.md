# PROGRESS

Newest first. Each entry: what shipped, evidence (tests/tx), next.

---

## 2026-12-20 · P0 — North star locked

- `MAP.md` written: problem, users, architecture, data model, contract interface, primitives, demo script, scope lock, risks, DoD.
- `DECISIONS.md` D1–D11 (single-contract factory, vesting-gated release, reject/resubmit/fail, refund math, token policy, index-not-truth backend, demo signer, local evidence store, repo-local toolchain, sequential milestones, deadline semantics).
- `BACKLOG.md` captures every out-of-scope idea so the queue stays frozen.
- Queue: 24 tasks across P0–P8.
- Environment findings: Node 24.18, pnpm 11.16, stellar CLI 30.1.0, testnet protocol **30**, soroban-sdk latest **30.1.0**. No MSVC C++ tools → native contract tests will use `x86_64-pc-windows-gnu` + WinLibs gcc 16.1 (present on machine).

Next: P1-T1 (skeleton + wasm build).
