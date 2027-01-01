# Proof of Impact — submission (living document)

> Everything below is real Stellar testnet state. No mocked transactions, no placeholders.

## One-liner
Donation streams that unlock only when the books, the photos and the auditors agree.

## What is real (verified on Stellar testnet)

| Item | Value | Proof |
|---|---|---|
| Campaign contract ID | `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL` | [explorer](https://stellar.expert/explorer/testnet/contract/CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL) |
| Contract upload tx | `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b` | [tx](https://stellar.expert/explorer/testnet/tx/cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b) — Horizon `successful:true` |
| Contract deploy tx | `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a` | [tx](https://stellar.expert/explorer/testnet/tx/9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a) — Horizon `successful:true` |
| Contract WASM SHA-256 | `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489` | `contracts/target/wasm32v1-none/release/campaign.optimized.wasm` (34,603 bytes) |
| Demo token (TUSD) SAC | `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH` | [explorer](https://stellar.expert/explorer/testnet/contract/CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH) |
| Token SAC deploy tx | `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e` | [tx](https://stellar.expert/explorer/testnet/tx/04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e) — Horizon `successful:true` |
| Token issuer / deployer | `GBADTUTCW3LQ5NFD72HN6AUCOYWHFIM3OVXX5B5UBRVDWDB6N3EY75U7` | testnet-only demo key |
| Factory contract ID | `CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ` | [explorer](https://stellar.expert/explorer/testnet/contract/CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ) |
| Factory upload tx | `fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3` | [tx](https://stellar.expert/explorer/testnet/tx/fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3) |
| Factory deploy tx | `47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12` | [tx](https://stellar.expert/explorer/testnet/tx/47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12) |
| Factory `init` tx | `82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107` | [tx](https://stellar.expert/explorer/testnet/tx/82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107) |
| Factory `create_campaign` tx (campaign #1) | `ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104` | [tx](https://stellar.expert/explorer/testnet/tx/ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104) |

**Token disclosure:** the donation asset is a clearly-labelled **demo** token, symbol `TUSD`, displayed as **"Test USDC (TUSD)"**. It is **NOT** official USDC and is issued by our own testnet deployer. `ASSET_MODE=demo`.

### End-to-end lifecycle seed (19 real testnet txs, all Horizon `successful:true`)

- **Campaign A #5 "Solar lamps for 3 villages"** — create (`91766e75…13af`) → donate 500 TUSD (`2a69b157…9afd`) → stream 250 TUSD over 900s (`29aa2351…c0b8`) → milestone #1 evidence (`f0a0eab1…4497`) → 2-of-3 attestations (`e946cd2a…e4d0`, `9c995e29…1a86`) → 200 TUSD released → milestone #2 evidence (`25f79062…3239`) with 1-of-2 approval (`124ea4a4…f1fd`, still pending). On-chain state: `Active`, deposited 750 TUSD, released 200 TUSD.
- **Campaign B #6 "Clean water for Kibera school"** — create (`474554ad…9ac07`) → donations 150 + 100 TUSD (`70da5352…fe57`, `58a18b4b…4592`) → milestone #1 attempt 1 rejected 2-of-3 (`b160782f…0a81`, `ef88ef6b…129f`, `d824f2c9…e37c`) → resubmitted (`d582da54…5ef3`) → attempt 2 rejected 2-of-3 (`5d784304…3844`, `4c74bdd8…2e7e`) → max attempts reached, campaign `Failed`, refund pool open → both donors refunded (`fe0ce429…5af`, `2b481651…e37d0`). On-chain state: `Failed`, deposited 250 TUSD, refunded 250 TUSD.

Full hash-by-hash tables: `DEPLOYMENTS.md` and `JUDGE_GUIDE.md`. Raw seed record: `data/seed.json` (gitignored runtime data).

## Links
- Repo: https://github.com/eleven-smg/proof-of-impact (branch `orbit/proof-of-impact-v1`)
- Hosted read-only snapshot (GitHub Pages): https://eleven-smg.github.io/proof-of-impact/app/ — static capture of live testnet state; writes are disabled
- Hosted guided tour: https://eleven-smg.github.io/proof-of-impact/tour/onboarding.html
- DoraHacks BUIDL (submitted 2027-01-01): https://dorahacks.io/buidl/57889
- Build + run instructions: [`README.md`](README.md)
- Judge walkthrough: [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md)
- Feature guide: [`docs/FEATURE-GUIDE.md`](docs/FEATURE-GUIDE.md) · Roadmap: [`ROADMAP.md`](ROADMAP.md) · Final evidence: [`DONE.md`](DONE.md)
- Demo video: [`docs/demo/proof-of-impact-demo.mp4`](docs/demo/proof-of-impact-demo.mp4) (3:23 narrated 1080p screencast, 1920×1080 H.264 + AAC, of the real running app; narration script in [`VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md))
- Live app (full transactions): run locally — `node scripts/judge.mjs`; backend `127.0.0.1:8787`, web `localhost:5173`

## Build status (evidence-based)
- **Contracts:** Rust/Soroban `campaign` crate (19 public functions) + `factory` crate (shared token/quorum/max_attempts, cross-contract `create_campaign`).
  - `campaign`: **43/43** unit tests green via `node scripts/contract-test.mjs` (`cargo test -p campaign --lib`).
  - `factory`: **8/8** unit tests green, running against the pinned real deployed `campaign.optimized.wasm` fixture (`contractimport!` sha256 `f629d9f5…6489`) so the cross-contract ABI is verified end-to-end.
  - Both wasm artifacts built with Stellar CLI 30.1.0: `campaign.wasm` / `factory.wasm`.
  - Real testnet deploys recorded in `DEPLOYMENTS.md` (campaign, TUSD SAC, factory) with upload/deploy/init/create tx hashes.
- **Backend:** Fastify + `node:sqlite` indexer + Soroban RPC client. `tsc --noEmit` clean. **45/45** backend tests green (`node --test "test/*.test.ts"` across `api.test.ts`, `actions.test.ts`, `store.test.ts`). RPC reads/writes retry transient network errors; demo-token funding via trustline + SAC mint works (`scripts/fund-demo.ts`, resolves DECISIONS D14).
- **Web:** React + Vite, 7 routes (`/`, `/campaigns/:id`, `/create`, `/ngo`, `/auditor`, `/portfolio`, `/metadata`). `tsc --noEmit` clean.
- **Scripts:** `scripts/deploy.ts`, `scripts/factory.ts`, `scripts/fund-demo.ts`, `scripts/seed.ts` (19 real lifecycle txs), `scripts/judge.mjs`, `scripts/setup.mjs`, `scripts/contract-build.mjs`, `scripts/contract-test.mjs`.
- **CI/CD:** `.github/workflows/ci.yml` (backend typecheck+45 tests, contract 43+8 tests, Docker build+health smoke) and manual `deploy.yml`. **Verified green on GitHub:** latest verified run `53143837228` on `f11603e` completed **success** (all three jobs, 45 backend tests); also `53143811369` on `1960315` and `53060838792` on `5c4cc98` succeeded; earlier runs include `52948682198` on `57790d6`, `52945460076` on `b7362f7`, `52588521249` on `916b347` and `52427989947` on `f21c7b0`. The manual `deploy.yml` still needs `STELLAR_DEPLOYER_SECRET`.
- **DoraHacks submission:** **SUBMITTED and publicly listed** — https://dorahacks.io/buidl/57889 (BUIDL id `57889`, application `63647`, Stellar Hacks: Full Orbit hackathon `2507`, track `4848` Default Track; `review_status: 1`, listing status `4`). Proof: `docs/submission/dorahacks-submission.json` and `docs/submission/dorahacks-buidl-57889.png`. The live description was updated on 2027-01-01 (`updated_at` `2027-01-02T00:35:22` DoraHacks local time = `2027-01-01T16:35:22Z`) to use "The opportunity" and "Production readiness" headings with current facts and remaining true gaps.
- **Static hosting:** `scripts/snapshot-api.mjs` + `scripts/build-static.mjs` emit a read-only static snapshot to `docs/app/` (36 captured GET endpoints, HashRouter, relative base, read-only banner); served from GitHub Pages.

## Production readiness
- Demo asset only (`TUSD`), testnet only, keys are local demo keys in gitignored `data/keys.json` (never real funds).
- Evidence files and metadata live in local `data/` storage; only their hashes go on-chain.
- Some actions (evidence upload, refund claim from the portfolio) are available through the API and console views; the web UI does not expose a button for every contract action (see `JUDGE_GUIDE.md`).
- No external NGO pilot or user validation yet.
- GitHub Pages hosts a read-only snapshot; live transactions require running the app locally with `node scripts/judge.mjs`.
- Manual `deploy.yml` workflow has not been dispatched (needs the `STELLAR_DEPLOYER_SECRET` repository secret).

## Optional items
1. Add `STELLAR_DEPLOYER_SECRET` repository secret if the manual deploy workflow should be dispatched from GitHub.
2. Optional: fund a real pilot with an NGO using the factory + campaign contracts.
