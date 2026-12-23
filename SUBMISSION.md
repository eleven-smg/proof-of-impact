# Proof of Impact — submission (living document)

> Filled in as the build lands. Nothing here is aspirational: every hash is real testnet state.

## One-liner
Donation streams that unlock only when the books, the photos and the auditors agree.

## What is real (verified on Stellar testnet)

| Item | Value | Proof |
|---|---|---|
| Campaign contract ID | `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL` | [explorer](https://stellar.expert/explorer/testnet/contract/CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL) |
| Contract upload tx | `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b` | [tx](https://stellar.expert/explorer/testnet/tx/cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b) |
| Contract deploy tx | `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a` | [tx](https://stellar.expert/explorer/testnet/tx/9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a) · Horizon `successful:true` |
| Contract WASM SHA-256 | `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489` | local `campaign.optimized.wasm` |
| Demo token (TUSD) SAC | `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH` | [explorer](https://stellar.expert/explorer/testnet/contract/CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH) |
| Token SAC deploy tx | `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e` | [tx](https://stellar.expert/explorer/testnet/tx/04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e) · Horizon `successful:true` |
| Token issuer / deployer | `GBADTUTCW3LQ5NFD72HN6AUCOYWHFIM3OVXX5B5UBRVDWDB6N3EY75U7` | testnet-only demo key |

**Token disclosure:** the donation asset is a clearly-labelled **demo** token, symbol `TUSD`, displayed everywhere as **"Test USDC (TUSD)"**. It is **NOT** official USDC and is issued by our own testnet deployer. `ASSET_MODE=demo`.

## Links
- Repo: to be published by orchestrator (local clone; see `README.md` for build + run instructions)
- Live app: local-run — `pnpm install && pnpm dev` (backend `:8787`, web `:5173`); fallback documented in README
- Contract (testnet): `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL`
- Demo video: script prepared; recording pending (H5)

## Build status (evidence-based)
- **Contract:** `campaign` crate compiles to `wasm32v1-none` via `stellar contract build` and is **deployed to testnet** (hashes above). 43 unit tests exist in `contracts/campaign/src/test.rs`; native `cargo test` is blocked by a GNU ld export-ordinal limit on this Windows machine (see DECISIONS D13) — tests to be run via `stellar contract test` / CI Linux.
- **Backend:** Fastify + `node:sqlite` indexer + Soroban RPC client. `tsc --noEmit` clean. 19 API tests green (`apps/backend/test/api.test.ts`).
- **Web:** React app typechecks clean (`tsc --noEmit`).
- **Deployment:** reproducible via `pnpm deploy` (`scripts/deploy.ts`); records written to `DEPLOYMENTS.md`, `data/deploy.json`, `.env`.

## Known gaps (honest list)
- Demo-wallet funding (mint to donor/ngo) needs a trustline first — gated for the e2e lifecycle demo (DECISIONS D14).
- ~~Native contract unit tests need an in-VM or Linux runner~~ **RESOLVED 2026-12-22:** `cargo test -p campaign --target x86_64-pc-windows-gnu --lib` runs the full suite — **43/43 green** (the ordinal limit only blocks the cdylib/DLL link; DECISIONS D13).
- Repo not yet public; demo video not yet recorded.

## Human-only items (need the repo owner)
1. **Push the repo to GitHub** and add the `STELLAR_DEPLOYER_SECRET` repo secret (testnet deployer key) so `deploy.yml` can run. The workflows, Dockerfile and CI keys script are written and locally verified; CI-green and docker-build evidence requires the remote.
2. **Fund the demo wallets** for the e2e lifecycle demo: after push, run the deploy workflow (or locally `pnpm deploy`), then trustline+mint TUSD to donor/ngo (DECISIONS D14).
3. **Record the demo video** (P8) once the e2e lifecycle runs against the deployed contract.