# ROADMAP — Proof of Impact

**Product:** a milestone-gated donation vault + factory on Stellar testnet. Donations sit in escrow and unlock tranche by tranche only when an independent auditor panel verifies hashed evidence; failed or expired campaigns refund donors pro-rata.
**Branch under review:** `orbit/proof-of-impact-v1` (repo `https://github.com/eleven-smg/proof-of-impact`).
**Roadmap rule:** a step is `DONE` only when its verification command/observation has real output. "Written but untested" is `PARTIAL`/`NOT DONE`. Items that need a person or an external account are listed explicitly and never marked done on the owner's behalf.

Last audited: 2026-12-31 (UTC) — see `PROGRESS.md` for the chronological log and `DONE.md` for the final evidence snapshot.

---

## P0 — Vision, scope, roadmap
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P0-1 North-star map, users, architecture, differentiation | `MAP.md` | file review; linked from `README.md` | DONE |
| P0-2 Task queue + trackers (16 tasks, P0–P8) | `QUEUE.json`, `STATE.json`, `PROGRESS.md` | `node -e` status count = 16/16 done | DONE |

## P1 — Repo skeleton, toolchain, testnet deploy
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P1-1 Workspace (pnpm: `packages/shared`, `apps/backend`, `apps/web`, `contracts/*`) | `pnpm-workspace.yaml`, `package.json`, `.gitignore` | `git clone` + `pnpm install --frozen-lockfile` (33 s, clean clone) | DONE |
| P1-2 Campaign crate builds to Soroban wasm (Stellar CLI 30.1.0, `wasm32v1-none`) | `contracts/campaign/`, `scripts/contract-build.mjs` | `contracts/target/wasm32v1-none/release/campaign.optimized.wasm` sha256 `f629d9f5…6489` | DONE |
| P1-3 Testnet identities, demo TUSD SAC, first campaign deploy | `scripts/deploy.ts`, `DEPLOYMENTS.md`, `STATE.json.deployment` | Horizon `successful:true` for upload `cd1d6257…146b`, deploy `9c52de1d…720a`, SAC `04d04624…455e` | DONE |

## P2 — Campaign contract logic
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P2-1 Campaign creation, donations, storage, events, TTL | `contracts/campaign/src/lib.rs`, `types.rs` | `node scripts/contract-test.mjs` → 43/43 | DONE |
| P2-2 Milestone lifecycle, auditor quorum, automatic release, reject/resubmit, fail | `contracts/campaign/src/{lib,test}.rs` | campaign tests 43/43; live seed campaign #6 Failed after 2 rejected rounds | DONE |
| P2-3 Streaming donations + vesting math + available-balance gating | `contracts/campaign/src/{lib,test}.rs` | campaign tests 43/43; live stream 250 TUSD / 900 s on campaign #5 | DONE |

## P3 — Backend indexer and API
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P3-1 Fastify + `node:sqlite` + config + Stellar SDK client | `apps/backend/src/*` | `tsc --noEmit` clean | DONE |
| P3-2 Event indexer + contract state sync + RPC retry for transient errors | `apps/backend/src/indexer.ts`, `chain.ts` (D17) | live `GET /api/health` returns `indexedLedger == latestLedger` | DONE |
| P3-3 REST API surface (campaigns, streams, roles, auditor queue, donors, attest, refund, CSV, metadata, judge resync/seed) | `apps/backend/src/app.ts`, `routes/*` | `node --test "apps/backend/test/*.test.ts"` → 45/45 (2027-01-01; was 28/28) | DONE |

## P4 — Surfaces (NGO, auditor, public portal, metadata)
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P4-1 NGO console (campaign list, metadata editor) | `apps/web/src/pages/Ngo.tsx` | recorded walkthrough `docs/demo/proof-of-impact-demo.mp4`; manual click in headless Chrome | DONE |
| P4-2 Auditor console (queue, evidence, approve/reject with hashed reason) | `apps/web/src/pages/Auditor.tsx` | recorded walkthrough; live attest path in seed txs `e946cd2a…e4d0`, `9c995e29…1a86` | DONE |
| P4-3 Public portal, campaign detail, CSV export, metadata search | `apps/web/src/pages/*` | recorded walkthrough; smoke checks 12/12 | DONE |

## P5 — CI/CD, Docker, packaging
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P5-1 GitHub Actions CI (backend typecheck+tests, contract tests, Docker build+health) | `.github/workflows/ci.yml` | GitHub Actions run `52948682198` on `57790d6`: completed **success** (also `52945460076` on `b7362f7`, `52588521249` on `916b347`, `52568361698` on `dec9699`, `52517303367` on `404a06d`, `52427989947` on `f21c7b0`: success) | DONE |
| P5-2 Manual deploy workflow (artifact upload, `STELLAR_DEPLOYER_SECRET` needed only to run it) | `.github/workflows/deploy.yml` | file review; not triggered (needs repo secret) | PARTIAL |
| P5-3 Dockerfile for backend | `Dockerfile` | built and health-checked in CI `docker` job on every push | DONE |

## P6 — React web app completeness
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P6-1 React 19 + Vite 8 app, 7 routes (`/`, `/campaigns/:id`, `/create`, `/ngo`, `/auditor`, `/portfolio`, `/metadata`) | `apps/web/src/*` | `tsc --noEmit` clean; `vite build` succeeds; recorded walkthrough | DONE |
| P6-2 Live write paths from UI that exist today (give once, stream, attest) go through backend → Soroban RPC, no mocks | `apps/web/src/lib/api.ts`, `apps/backend/src/chain.ts` | seed tx hashes on Horizon; backend tests 45/45 (2027-01-01) | DONE |
| P6-3 Read-only static snapshot build for public hosting (GitHub Pages, hash routing, banner) | `scripts/snapshot-api.mjs`, `scripts/build-static.mjs`, `docs/app/` | build output in `docs/app/`; Pages URL verified (see P9-2) | DONE |

## P7 — Factory (multi-campaign)
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P7-1 Factory contract: `init`, views, `create_campaign` cross-contract forwarder, shared token/quorum/max_attempts | `contracts/factory/src/lib.rs` | factory tests **8/8** against pinned `campaign.optimized.wasm` fixture (`contractimport!` sha256 `f629d9f5…6489`) | DONE |
| P7-2 Factory deployed on testnet + campaign #1 created through it | `scripts/factory.ts`, `STATE.json.deployment.factory`, `DEPLOYMENTS.md` | factory `CCK5ICA…VHMFZ`; Horizon `successful:true` for upload `fee04fe8…6ed3`, deploy `47c3df6a…ff12`, init `82129e13…4107`, create `ecf2064b…6104` | DONE |

## P8 — End-to-end testnet lifecycle, evidence, docs
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P8-1 Demo TUSD funding (classic trustline + SAC mint) | `scripts/fund-demo.ts` | 6 Horizon-verified txs in `STATE.json.deployment.fund_demo_txs` | DONE |
| P8-2 Seeded full lifecycle (19 txs): Campaign A #5 Active (200 released, M2 1/2, M3 locked, stream 250/900s); Campaign B #6 Failed + 250 refunded | `scripts/seed.ts`, `data/seed.json`, `DEPLOYMENTS.md` | 19/19 `successful:true` on Horizon; `node scripts/demo-smoke.ts` → **12/12 PASS** | DONE |
| P8-3 README, judge guide, build recipe, deployments, decisions, submission, video script | `README.md`, `JUDGE_GUIDE.md`, `docs/BUILD.md`, `DEPLOYMENTS.md`, `DECISIONS.md` (D1–D18), `SUBMISSION.md`, `VIDEO_SCRIPT.md` | file review; clean clone contains all docs | DONE |
| P8-4 Feature guide + guided tour (house rule) | `docs/FEATURE-GUIDE.md`, `docs/tour/onboarding.html` | 10-slide self-contained tour, arrow-key nav, JS syntax checked | DONE |

## P9 — Distribution and final audit (2026-12-29 gap fill)
| Step | Owner artifact | Verification | Status |
|---|---|---|---|
| P9-1 Fix `scripts/dev.mjs` / `node scripts/judge.mjs` so the app starts without pnpm/TTY issues and without `--watch` restarts | `scripts/dev.mjs` | `node scripts/judge.mjs` → web 200 on :5173, API 200 `/api/health` | DONE |
| P9-2 Host static read-only snapshot + guided tour on GitHub Pages | `docs/app/`, `docs/tour/onboarding.html`, GitHub Pages settings | HTTP 200 on landing, `app/`, JS asset and `tour/onboarding.html` (2026-12-29, see `DONE.md`) | DONE |
| P9-3 Record real demo video from the running app (headless Chrome frames + ffmpeg), commit to `docs/demo/` | `docs/demo/proof-of-impact-demo.mp4`, recording script note in `VIDEO_SCRIPT.md` | ffprobe 3:23.33, 1920×1080 H.264 + AAC; volumedetect non-silent; committed and served from Pages | DONE |
| P9-4 Submit/edit the "Stellar Hacks: Full Orbit" BUIDL on DoraHacks (GitHub repo, description, contract IDs/txs, video, live URL) | DoraHacks submission (URL recorded in `SUBMISSION.md` / `DONE.md`) | SUBMITTED 2027-01-01: https://dorahacks.io/buidl/57889 (buidl `57889`, application `63647`, hackathon `2507`, track `4848`); `review_status: 1`, listing status `4`; proof `docs/submission/dorahacks-submission.json` + screenshots | DONE |
| P9-5 Final docs pass: stale claims fixed (repo pushed, CI green, video recorded), links to feature guide/tour/roadmap/DONE | `README.md`, `JUDGE_GUIDE.md`, `SUBMISSION.md`, `docs/FEATURE-GUIDE.md`, `DONE.md`, `STATE.json`, `PROGRESS.md` | grep for stale phrases clean; local markdown links 0 missing; `DONE.md` exists with real hashes/IDs/URLs | DONE |
| P9-6 Fresh blind judge audit (rubric 30/25/25/20), fix gaps, record score | `PROGRESS.md` audit section, `DONE.md` | audit recorded 2026-12-29: **81/100 PASS** (Working product 26/30, Innovation 20/25, Market fit 18/25, Code quality 17/20); independent second-pass audit 2026-12-31: **84/100 PASS** (27/30, 21/25, 20/25, 16/20) with flagged fixes applied; tests/Pages/video/links re-verified | DONE |
| P9-7 `DONE.md` + `STATE.json.next_up = COMPLETE` + final push with green CI | `DONE.md`, `STATE.json`, git | clean tree, `origin` == local HEAD, CI run `53143837228` on `f11603e` completed **success** (and `53143811369` on `1960315`); Pages run `53143836639` success; final docs/tracker commit pushed with CI verified green | DONE |

---

## Production readiness — remaining gaps
1. **No external NGO pilot / real-user validation** — campaigns #1, #4, #5, #6 are seeded testnet demo campaigns run by demo identities. (#4 is an interrupted earlier seed run kept as harmless on-chain history; #5/#6 are the complete recorded lifecycle.)
2. **UI coverage** — evidence upload/resubmit and refund claim exist in contract/API/scripts but have no dedicated web buttons; factory launch from the web form is not wired (CLI script only).
3. **Demo asset / testnet only** — `TUSD` is a clearly labelled demo SAC ("Test USDC (TUSD)"), no mainnet, no real funds, no wallet-extension signing (backend demo signer).
4. **Evidence/metadata storage is local** — only SHA-256 hashes are on-chain; no IPFS pinning.
5. **Manual deploy workflow not executed on GitHub** — needs `STELLAR_DEPLOYER_SECRET` repository secret; CI itself is green.
6. **Static hosted app is a read-only snapshot** — GitHub Pages shows captured real testnet state; live transactions require running locally (`node scripts/judge.mjs`).
