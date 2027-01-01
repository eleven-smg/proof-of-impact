# Proof of Impact

Donation streams that unlock only when the books, the photos and the auditors agree.

Proof of Impact is a Soroban campaign vault on Stellar. An NGO opens a campaign with a goal, a deadline and an ordered list of milestones. Donors give once or stream their gift linearly over time; the money sits in escrow. When the NGO finishes a milestone it submits an evidence bundle (invoices, receipts, photos), and only the SHA-256 hashes go on-chain. A pre-committed auditor panel attests; on quorum the milestone tranche is released to the NGO, and streams can never be spent ahead of verification. Rejections return the milestone for another attempt, and after `max_attempts` failures - or after the deadline, or an NGO cancel before any release - donors claim pro-rata refunds. Every transition emits an event, so the public ledger is the audit trail.

## Project docs

- [`docs/FEATURE-GUIDE.md`](docs/FEATURE-GUIDE.md) — complete feature inventory of the shipped build (contract, backend, web, scripts, tests, CI) plus production-readiness notes and API-only controls.
- [`docs/tour/onboarding.html`](docs/tour/onboarding.html) — self-contained 10-slide visual tour (opens by double-click, arrow keys / Back / Next, read-only mockups built from the shipped UI source).
- [`ROADMAP.md`](ROADMAP.md) — numbered phases/steps with real verification evidence and honest statuses.
- [`DONE.md`](DONE.md) — final evidence snapshot (contract IDs, tx hashes, tests, CI run, recorded video, hosted links, DoraHacks submission evidence).
- [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) / [`SUBMISSION.md`](SUBMISSION.md) / [`DEPLOYMENTS.md`](DEPLOYMENTS.md) / [`DECISIONS.md`](DECISIONS.md).
- [`docs/demo/proof-of-impact-demo.mp4`](docs/demo/proof-of-impact-demo.mp4) — 3:23 narrated 1080p screencast (1920×1080, H.264 + AAC) recorded from the real running app against the testnet seed; narration script: [`VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md).

## What works now

### Campaign contract (`contracts/campaign`)

- **Lifecycle:** `create_campaign`, `donate` (one-time), `stream_donate` (linear vesting over a duration, max 200 streams per campaign), `submit_evidence`, `attest`, `release`, `cancel_campaign`, `mark_expired`, `claim_refund`.
- **Milestone rules:** ordered milestones (up to 12), `submit_evidence(i)` requires all earlier milestones approved, up to 7 unique auditors, quorum enforced by `require_auth`, max attempts up to 10.
- **Quorum and release:** approval quorum inside `attest` immediately attempts to pay the milestone if funds are available; otherwise it stays `Approved` and anyone can call permissionless `release` once the tranche has vested. Rejection at quorum moves the milestone to `Rejected`; reaching `max_attempts` marks the milestone and campaign `Failed` and opens refunds.
- **Refunds:** unvested stream remainder returns 1:1; the remaining pool is split pro-rata by `one_time + vested` weight. `cancel_campaign` works only before any release; `mark_expired` opens refunds after the deadline.
- **Views:** `get_campaign`, `get_milestones`, `get_streams`, `get_donor`, `vested`, `available`, `campaign_count`, `list_campaigns`, `stats`, `auditors`.
- **TTL and events:** every state change bumps TTLs and publishes contract events used by the backend indexer.

### Factory contract (`contracts/factory`)

- `init(admin, token, campaign_contract, quorum, max_attempts)` - one-time configuration; stores shared token, vault contract, quorum and max attempts.
- `create_campaign(ngo, goal, deadline, metadata_hash, milestones, auditors)` - validates inputs (milestone sum equals goal, unique auditors, quorum, limits) and forwards to the single campaign contract, which assigns the canonical campaign id.
- Views: `admin`, `token`, `campaign_contract`, `quorum`, `max_attempts`, `initialized`; errors `NotInitialized`, `AlreadyInitialized`, `InvalidArgs`.

### Backend API (`apps/backend`, Fastify + `node:sqlite`)

- **Read API:** `GET /api/health`, `/api/roles`, `/api/stats`, `/api/campaigns` (filters `?ngo=` and `?status=`), `/api/campaigns/:id`, `/api/campaigns/:id/streams`, `/api/campaigns/:id/meta`, `/api/ngo/campaigns`, `/api/auditor/queue`, `/api/donors/:address`, `/api/metadata?hash=`, `/api/evidence/:hash/file`, `/api/export/donations.csv`.
- **Write API:** `POST /api/campaigns`, `/api/campaigns/:id/donate`, `/stream`, `/milestones/:idx/evidence` (multipart upload, hashes stored on-chain), `/attest`, `/release`, `/cancel`, `/expire`, `/refund`; `PUT /api/campaigns/:id/meta`; `POST /api/sync`.
- **Judge utilities:** `POST /api/judge/seed` (`{ force }`) and `POST /api/judge/resync`.
- **Indexer and signer:** polls Soroban RPC events into a rebuildable SQLite index, serves the local evidence store, keeps campaign metadata JSON, and signs testnet transactions with the demo role keys from gitignored `data/keys.json` (`x-poi-actor` header or `actor` field selects the role).

### Web app (`apps/web`, React + Vite + Tailwind)

- Pages: Dashboard (`/`), Campaign detail (`/campaigns/:id`), New campaign (`/create`), NGO console (`/ngo`), Auditor console (`/auditor`), Donor portfolio (`/portfolio`), Metadata browser (`/metadata`).
- Header role selector ("Acting as") switches between the six demo roles; navigation is filtered by role.
- Campaign detail shows escrow/release figures, milestone statuses and evidence links, streams with live vesting, donations, attestations, activity feed, one-time and streaming donation forms (donors), CSV export, and cancel for the NGO before any release.
- Create campaign builds an on-chain campaign; NGO console edits metadata; Auditor console shows the pending queue with approve/reject reasons and a "Try release" action for approved-but-unvested tranches; Donor portfolio shows indexed donations and refunds.
- Not wired as UI buttons (available through the API/scripts): evidence upload, refund claim, expiry, factory launch, judge seed/resync. The web "New campaign" form calls the campaign contract directly; the factory is driven by `scripts/factory.ts`.

### Scripts and Judge mode

- `scripts/setup.mjs`, `deploy.ts`, `factory.ts`, `fund-demo.ts`, `seed.ts`, `judge.mjs`, `dev.mjs`, `contract-build.mjs`, `contract-test.mjs`, plus root `pnpm` wrappers.
- `pnpm judge` ensures the deployment and seeded demo exist, then starts the backend on `127.0.0.1:8787` and the Vite web server on `http://localhost:5173` (which proxies `/api`).
- Seeded on-chain campaigns: A (#5) shows a released milestone, a pending milestone at 1-of-2 approvals, and a locked milestone; B (#6) shows two rejected evidence rounds ending in a failed campaign and donor refunds.

## Architecture

```
  +------------------------------+   REST /api    +-------------------------------+
  |  Web: React + Vite + Tailwind| <------------> |  Backend: Fastify + TS        |
  |  dashboard, campaign pages,  |   proxy :5173  |  - REST API + demo signer     |
  |  NGO/auditor/donor consoles, |                |  - HTTP/JSON metadata store   |
  |  metadata browser            |                |  - local evidence files       |
  +------------------------------+                |  - SQLite event indexer       |
                                                  +---------------+---------------+
                                                                  | @stellar/stellar-sdk
                                                                  | Soroban RPC (simulate,
                                                                  | sign, send, poll)
                                                                  v
  +-------------------------------------------------------------------------------------------+
  |  Stellar testnet (protocol 30)                                                             |
  |  - Campaign vault: CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL                 |
  |  - TUSD demo SAC:  CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH                 |
  |  - Factory:        CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ                 |
  |  - Horizon / Stellar Expert links for accounts and transactions                            |
  +-------------------------------------------------------------------------------------------+
```

On-chain state is authoritative: campaign parameters, milestone amounts and requirement hashes, evidence/reason hashes, attestations, stream vesting, releases and refunds. Off-chain evidence files and metadata are convenience data; anyone can re-hash a file and compare it with the on-chain hash.

## Live Stellar testnet deployment

All addresses and transactions below are real Stellar testnet state. Testnet only - never real funds. Source files: `DEPLOYMENTS.md`, `data/deploy.json`, `data/factory.json`, `data/seed.json`.

| Item | Value |
|---|---|
| Network | Stellar testnet (protocol 30), `https://soroban-testnet.stellar.org` |
| Deployer / token issuer | `GBADTUTCW3LQ5NFD72HN6AUCOYWHFIM3OVXX5B5UBRVDWDB6N3EY75U7` |
| Campaign contract | `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL` |
| Campaign WASM SHA-256 | `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489` |
| Campaign upload tx | `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b` |
| Campaign deploy tx | `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a` |
| Donation token | `TUSD`, 7 decimals, `ASSET_MODE=demo` ("Test USDC (TUSD)", NOT official USDC) |
| TUSD SAC contract | `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH` |
| TUSD SAC deploy tx | `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e` |
| Factory contract | `CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ` |
| Factory WASM SHA-256 | `052cf2dfc37662f26c5f76d91a2132a2b405bb8cd14617196faa0fef49348e46` (6313 bytes) |
| Factory upload tx | `fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3` |
| Factory deploy tx | `47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12` |
| Factory `init` tx | `82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107` |
| Factory `create_campaign` tx | `ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104` (campaign #1) |

Factory configuration: admin = deployer; shared token = TUSD SAC; target campaign contract = vault above; shared quorum 2; shared max attempts 3. Campaign #1 created through the factory: goal `10000000000` stroops (1000 TUSD), deadline `1801092941` (2027-01-27T23:35:41Z), metadata hash `8365ec26e4c90576d9a8dfbc4107ac472781b0a357d184cda901e9f19c65bf51`, milestones `6000000000` (`78c59a6e4c91406088c6f1fb53b5ad310c6f7ae62d5ebf98da5efaa049b700cf`) and `4000000000` (`38faf055ee4526840d020a4857342d7a52e74f6f09d233725d7bf7b4ceba752c`).

Demo identities (testnet-only keys in gitignored `data/keys.json`): `ngo` Solar Future Collective, `donor` Amina Diallo, `donor2` Kofi Mensah, `auditor1` Amara Okafor, `auditor2` Luis Ferreira, `auditor3` Chen Wei. Public keys are listed in `DEPLOYMENTS.md`.

### Seeded demo campaigns (from `data/seed.json`, seeded 2026-12-28T23:50:55.318Z)

Campaign A is #5 "Solar lamps for 3 villages" (goal 1200 TUSD, 3 milestones, quorum 2, max attempts 2). Campaign B is #6 "Clean water for Kibera school" (goal 400 TUSD, 2 milestones, quorum 2, max attempts 2). 19 transactions total.

| Campaign | Step | Transaction hash |
|---|---|---|
| A #5 | `create` | `91766e75357a14dac7394621e6e3660dce537394275b85bacf0c39ca3da913af` |
| A #5 | `donate` (500 TUSD, donor) | `2a69b1577ab62a875d27f5b34fe1f8c56f94a2ce5241041a6c996b87b3c79afd` |
| A #5 | `stream` (250 TUSD over 900s, donor2) | `29aa23510a6b0839dacff5b8f1258e856fe74e8ce7ad4193230ecfec7e97c0b8` |
| A #5 | M1 evidence | `f0a0eab1a8c4733243686acaa9c968a04e5fd89a5e249592c5fcdd054a0a4497` |
| A #5 | M1 attestation 1 (approve) | `e946cd2ae397efb29c7b81da8a923773944c2658c532e16604754624c64be4d0` |
| A #5 | M1 attestation 2 (approve, quorum, release) | `9c995e29445e1667836e03f6ed550e263438b4f529965cb11e96274dbf691a86` |
| A #5 | M2 evidence | `25f790623f533b596b664bd8f92a7cdac911ea836ab1768bdbafc80ae1e73239` |
| A #5 | M2 attestation 1 (approve, 1 of 2) | `124ea4a4c354898703157501b88e64bfba418c64c1e3ab48b9a51903c529f1fd` |
| B #6 | `create` | `474554ade036ad81f1891cd4dbc361cfab42be2fb8c2ea3609732f8afdd9ac07` |
| B #6 | `donate1` (150 TUSD, donor) | `70da53526f85a68dc578fb40e09dc4da6aa9f766e3f68ea5ea93db4b8ca9fe57` |
| B #6 | `donate2` (100 TUSD, donor2) | `58a18b4b690a852d992960d9f73f588b436d1dabb45da85bcade227c76784592` |
| B #6 | M1 evidence, attempt 1 | `b160782f6a48f286ab9a5c6f8b0d1d8df88ec84824dbff1b82e18e3b99150a81` |
| B #6 | M1 rejection 1a | `ef88ef6bcadd62a93b634c3301a72910c3f255e767b8c25c586e35e1215f129f` |
| B #6 | M1 rejection 1b (quorum) | `d824f2c9ea1f5f3e306934516e978f1ad9c6a331f3ace85a21133552aa9fe37c` |
| B #6 | M1 evidence, attempt 2 | `d582da5425e52358d8e4f14900c10f9febe760ebfbb4758cc003f40827bb5ef3` |
| B #6 | M1 rejection 2a | `5d784304cec6dc88dbc09ef157636dc6342a508c66358e777955e697ece03844` |
| B #6 | M1 rejection 2b (quorum, max attempts, campaign Failed) | `4c74bdd886e22f7f3dd42b8eb8f7f8ad27559d926f7bd35a5387459a09542e7e` |
| B #6 | Refund 1 (`donor`) | `fe0ce4295429824d989c260e631194a661b2f75da6e54d5a524e54a15002b0af` |
| B #6 | Refund 2 (`donor2`) | `2b48165167a3fde4122232fb266ed8ff9f837d25fb063a3c1229045b810e37d0` |

Transaction explorer path: `https://stellar.expert/explorer/testnet/tx/<hash>`.

## Prerequisites and how to run

Prerequisites:

- **Node.js >= 22.6** (developed and tested on Node 24; the backend runs TypeScript directly and uses built-in `node:sqlite`).
- **pnpm 11.16.0** (`packageManager` is pinned in `package.json`).
- **Rust toolchain** with the `wasm32v1-none` target and **Stellar CLI 30.1.0** for building/deploying contracts. On Windows native contract tests use the `x86_64-pc-windows-gnu` target plus gcc (WinLibs); `scripts/contract-test.mjs` selects it automatically. See [`docs/BUILD.md`](docs/BUILD.md) for the Windows setup.
- Network access to Stellar testnet RPC, Horizon and Friendbot for deploy/seed/judge flows.

Install and environment:

```powershell
pnpm install
# Non-interactive machines may need: $env:CI = "true"; pnpm install
# or: pnpm install --config.confirmModulesPurge=false
```

Copy `.env.example` to `.env` only if you want to point at an existing deployment; otherwise `pnpm deploy` / `node scripts/setup.mjs` writes `.env` for you. Key variables: `CONTRACT_ID`, `TOKEN_ID`, `TOKEN_SYMBOL=TUSD`, `TOKEN_DECIMALS=7`, `ASSET_MODE=demo`, `PORT=8787`, `HOST=127.0.0.1`; optional `DATA_DIR`, `DB_PATH`, `KEYS_PATH`, `INDEX_INTERVAL_MS`, `CORS_ORIGIN`. `.env` and `data/` (keys, SQLite, evidence, seed records) are gitignored.

Commands (run from repo root):

| Command | What it does |
|---|---|
| `node scripts/setup.mjs` / `pnpm setup` | One-shot setup: build wasm if missing, deploy token + campaign if `.env` lacks IDs, seed demo campaigns if needed. `--redeploy` forces a fresh contract and seed; `--no-seed` skips seeding. |
| `node scripts/judge.mjs` / `pnpm judge` | Judge launcher: runs setup if `.env` or `data/seed.json` is missing, then starts API (`127.0.0.1:8787`) and web (`localhost:5173`). |
| `pnpm dev` | Starts backend and web dev servers (requires `.env`). |
| `pnpm test` | Runs contract tests (`pnpm test:contract`) then backend tests. |
| `pnpm test:contract` / `node scripts/contract-test.mjs` | `cargo test -p campaign --lib` and `cargo test -p factory --lib` (adds the GNU target on Windows). |
| `pnpm --filter @poi/backend test` | Backend API tests via `node --test "test/*.test.ts"`. |
| `node scripts/contract-build.mjs` / `pnpm contract:build` | Builds `campaign` and `factory` wasm with `stellar contract build`, then optimizes with `stellar contract optimize`. |
| `node scripts/deploy.ts` / `pnpm deploy` | Generates/funds demo keys, deploys the TUSD demo SAC and campaign contract, writes `.env`, `data/deploy.json`, `DEPLOYMENTS.md`. Flags: `--force` (fresh deployment), `--token-only`. |
| `node scripts/factory.ts` | Uploads/deploys `factory.wasm`, calls `init`, creates the first campaign through the factory, verifies inherited parameters, writes `data/factory.json` and the factory section of `DEPLOYMENTS.md`. Resume-friendly; `--force` for a fresh factory. Requires built `factory.wasm` and `CONTRACT_ID`/`TOKEN_ID`. |
| `node scripts/fund-demo.ts` | Creates TUSD trustlines and mints demo TUSD for `ngo` (500), `donor` (5000), `donor2` (2000). Idempotent top-up. |
| `node scripts/seed.ts --force` (or `pnpm seed -- --force`) | Creates a fresh pair of demo campaigns on-chain and records hashes in `data/seed.json`. Without `--force` skips when already seeded on the current contract. |
| `pnpm smoke` | Runs `scripts/demo-smoke.ts`. |
| `pnpm typecheck` / `pnpm build` | Workspace typecheck / production web build. |

Docker (backend only): `docker build -t proof-of-impact-backend .` then run with `--env-file .env -p 8787:8787 -v poi-data:/app/data`.

## Judge and demo walkthrough

1. Run `node scripts/judge.mjs` (or `pnpm judge`). On the first run it deploys/seeds on testnet (takes a few minutes, real transactions); afterwards it reuses the existing deployment and starts the servers. Open `http://localhost:5173`; health is at `http://127.0.0.1:8787/api/health`. Full judge steps live in `JUDGE_GUIDE.md`.
2. Use the header "Acting as" selector to change role. It is populated by `GET /api/roles` from the demo keys in `data/keys.json`; roles are testnet-only and need no wallet extension.
3. Open campaign A (#5, "Solar lamps for 3 villages"): milestone 1 is verified and released, milestone 2 is pending with 1 of 2 required approvals, milestone 3 is locked. Inspect milestone evidence links, attestations, streams/vesting, donations and activity with tx hashes.
4. To drive a release live: switch to `auditor2` (Luis Ferreira) or `auditor3` (Chen Wei), open the Auditor console (`/auditor`), enter a reason and approve the pending milestone 2. The second approval reaches quorum and `attest` pays the tranche immediately if `available` covers it; if the streamed portion has not vested enough yet, the milestone stays Approved and "Try release" (or anyone calling `release`) pays it once vested. Switch to a donor role on the campaign page to give once or start a stream and watch vesting.
5. Open campaign B (#6, "Clean water for Kibera school"): evidence for milestone 1 was rejected twice (2-of-3 quorum each time), reaching `max_attempts = 2`, so the campaign is Failed and refunds are open. The seeded transactions include the two pro-rata refunds (`refund1`, `refund2`), also visible in the Donor portfolio for each donor role. On a fresh failed/cancelled/expired campaign, a donor claims with `POST /api/campaigns/:id/refund` (or `claim_refund` on-chain).
6. Other surfaces: create a campaign as `ngo` at `/create`; edit off-chain metadata in the NGO console (`/ngo`); check the donor portfolio (`/portfolio`); search metadata hashes (`/metadata`); download donations as CSV from the campaign page. `POST /api/judge/resync` rebuilds the SQLite index from chain; `POST /api/judge/seed` re-seeds.

## Tests and CI

Locally verified test totals (run on this repository):

- Campaign contract: **43/43** unit tests (`contracts/campaign/src/test.rs`).
- Factory contract: **8/8** unit tests (`contracts/factory/src/test.rs`, against a campaign wasm fixture).
- Backend: **45/45** tests (`apps/backend/test/` — `api.test.ts`, `actions.test.ts`, `store.test.ts`), plus workspace typechecks.
- DoraHacks BUIDL: **submitted** 2027-01-01 — <https://dorahacks.io/buidl/57889> (hackathon `2507` Stellar Hacks: Full Orbit, application `63647`; proof in `docs/submission/dorahacks-submission.json`).

CI workflows are configured in `.github/workflows` and verified green on GitHub — **latest verified run `53143837228` on commit `f11603e`: completed / success** (all three jobs, 45 backend tests); earlier runs `53143811369` on `1960315` and `53060838792` on `5c4cc98` also succeeded, plus `52948682198` on `57790d6`, `52945460076` on `b7362f7`, `52588521249` on `916b347`, `52517303367` on `404a06d` and `52427989947` on `f21c7b0`:

- `ci.yml` (on push and pull request) has three jobs: `backend` (`pnpm install --frozen-lockfile`, `pnpm -r typecheck`, `pnpm --filter @poi/backend test`), `contract` (`cargo test -p campaign --lib` and `cargo test -p factory --lib` on Linux), and `docker` (build the backend image and smoke-test `/api/health`).
- `deploy.yml` is manual (`workflow_dispatch`) only: builds the wasm with Stellar CLI 30.1.0, materializes the demo keyring from the `STELLAR_DEPLOYER_SECRET` repository secret, runs `node scripts/deploy.ts`, and uploads `DEPLOYMENTS.md` and `data/deploy.json` as artifacts. It needs the repo owner to add the `STELLAR_DEPLOYER_SECRET` secret before dispatch; the recorded deployment was performed locally with real testnet transactions.

## Production readiness

- **Demo video** — recorded (`docs/demo/proof-of-impact-demo.mp4`, 3:23 narrated 1080p screencast, 1920×1080 H.264 + AAC, of the real app against the testnet seed; narration script in `VIDEO_SCRIPT.md`).
- **TUSD is a demo asset**, issued by our testnet deployer and labelled "Test USDC (TUSD)". It is not official USDC and holds no real value. `ASSET_MODE=official` is supported only by pointing `TOKEN_ID` at an externally funded official testnet USDC SAC.
- **Testnet only** - no mainnet deployment, no real funds, no production custody or KYC.
- **Local demo signer** - the backend holds testnet secret keys in gitignored `data/keys.json` and signs transactions on behalf of roles. There is no wallet-extension or hardware-signer flow.
- **No external NGO validation yet** - the NGO, donors and auditors are demo identities; no real NGO has piloted or validated the workflow.
- **Evidence storage is local** - files live under `data/evidence`; only SHA-256 hashes are on-chain (no IPFS pinning).
- **Web UI coverage** - evidence upload, refund claim, expiry, factory launch and judge seed/resync are implemented in the contract/API/scripts but have no dedicated buttons in the web app. The web "New campaign" form calls the campaign contract directly; factory-created campaigns come from `scripts/factory.ts`.
- **CI green; manual deploy workflow not dispatched** — CI (`backend`, `contract`, `docker`) passed on GitHub; the manual `deploy.yml` still needs `STELLAR_DEPLOYER_SECRET` to be added by the repo owner.
