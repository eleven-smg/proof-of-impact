# DONE — Proof of Impact final evidence snapshot

Last verified: 2027-01-01 (UTC). Every item below was checked from this repository or a live response; anything not verified is marked as an open gap.

## DoraHacks submission (2027-01-01, VERIFIED)
- **Submitted and publicly listed:** <https://dorahacks.io/buidl/57889> (DoraHacks build page <https://dorahacks.io/build/57889>)
- **BUIDL id:** `57889` · **Application id:** `63647` · **Owner:** `362389` (`eleven-smg`)
- **Hackathon:** Stellar Hacks: Full Orbit (`2507`), track `4848` Default Track · **Submitted:** `2027-01-01T13:03:34Z` (submit_time `1798808614`)
- **Status:** `review_status: 1` (approved), hackathon listing entry `63647` has `status: 4` and is publicly listed; `GET /api/v1/hub/hackathons/2507/buidls` returns it at the top.
- **Linked from the BUIDL:** repo `https://github.com/eleven-smg/proof-of-impact`, live static snapshot `https://eleven-smg.github.io/proof-of-impact/app/`, tour `https://eleven-smg.github.io/proof-of-impact/tour/onboarding.html`, narrated video `https://eleven-smg.github.io/proof-of-impact/demo/proof-of-impact-demo.mp4`.
- **Proof artifacts:** `docs/submission/dorahacks-submission.json`, `docs/submission/dorahacks-buidl-57889.png`, `docs/submission/dorahacks-buidl-57889-full.png`.

## Re-verification 2027-01-01 (UTC)
- `pnpm -r typecheck` — shared, backend, web all clean.
- `pnpm --filter @poi/backend test` — **45/45** passed, 0 failed (5 test files core: `api.test.ts`, `actions.test.ts`, `store.test.ts`, `campaign/test.rs`, `factory/test.rs`). Added `actions.test.ts` (7 tests) + `store.test.ts` (9 tests) on 2027-01-01.
- `node scripts/contract-test.mjs` — campaign **43/43**, factory **8/8**, exit 0.
- `node scripts/demo-smoke.ts` — **12/12 PASS** against live testnet (`all live testnet checks passed`).
- `ffprobe docs/demo/proof-of-impact-demo.mp4` — H.264 1920×1080 + AAC, duration 203.328 s, 6,782,165 bytes.
- Hosted URLs re-checked — landing, `app/`, `tour/onboarding.html` and `demo/proof-of-impact-demo.mp4` all HTTP **200**.
- DoraHacks API re-checked 2027-01-01 — BUIDL `57889` approved/listed, application `63647` status 4 on hackathon `2507`.
- Local markdown links across all top-level docs — **0 missing**.

## Re-verification 2026-12-31 (UTC)
- `pnpm -r typecheck` — shared, backend, web all clean.
- `pnpm --filter @poi/backend test` — **28/28** passed, 0 failed (before the 2027-01-01 test additions; now 45/45).
- `node scripts/contract-test.mjs` — campaign **43/43**, factory **8/8**, exit 0.
- `node scripts/demo-smoke.ts` — **12/12 PASS** against live testnet (`all live testnet checks passed`).
- `ffprobe docs/demo/proof-of-impact-demo.mp4` — H.264 1920×1080 + AAC, duration 203.328 s, 6,782,165 bytes.
- Hosted URLs re-checked — landing, `app/`, `tour/onboarding.html` and `demo/proof-of-impact-demo.mp4` all HTTP **200**.
- Local markdown links across all top-level docs — **0 missing**.

## Repository & CI
- Branch: `orbit/proof-of-impact-v1` at `https://github.com/eleven-smg/proof-of-impact`
- Contract + API + Docker CI: GitHub Actions workflow **CI**, run [`53143837228`](https://github.com/eleven-smg/proof-of-impact/actions/runs/53143837228) on commit `f11603e` (after adding `actions.test.ts` + `store.test.ts`: 45 backend tests green in CI) - **completed / success** (backend, contract, docker jobs); also [`53143811369`](https://github.com/eleven-smg/proof-of-impact/actions/runs/53143811369) on `1960315` success and `53060838792` on `5c4cc98` success. Earlier green runs include `52948682198` on `57790d6`, `52945460076` on `b7362f7`, `52588521249` on `916b347`, `52568361698` on `dec9699`, `52517303367` on `404a06d`, `52427989947` on `f21c7b0`.
- GitHub Pages: built from branch `orbit/proof-of-impact-v1`, folder `/docs`, status `built`, URL <https://eleven-smg.github.io/proof-of-impact/> (Pages deployment run `53143836639` on `f11603e` success; also `53060836932` on `5c4cc98`).

## Hosted links (HTTP 200 verified 2026-12-29)
- Landing page: <https://eleven-smg.github.io/proof-of-impact/> → **200**
- Read-only static app snapshot: <https://eleven-smg.github.io/proof-of-impact/app/> → **200**
- Guided tour: <https://eleven-smg.github.io/proof-of-impact/tour/onboarding.html> → **200**

## On-chain testnet evidence (Stellar testnet, Horizon `successful:true`)
- Campaign contract: `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL`
  - upload `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b`
  - deploy `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a`
  - wasm sha256 `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489`
- Demo token TUSD SAC: `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH`
  - SAC deploy `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e`
- Factory contract: `CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ`
  - upload `fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3`
  - deploy `47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12`
  - init `82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107`
  - create_campaign (campaign #1) `ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104`
- Demo funding: 6 trustline/mint transactions recorded in `STATE.json.deployment.fund_demo_txs`.
- Seeded lifecycle: 19 transactions, all Horizon `successful:true` (`2026-12-28T23:46:16Z`–`23:50:21Z`), Campaign A #5 Active (750 deposited, 200 released, stream 250/900s), Campaign B #6 Failed (250 deposited, 250 refunded). Full hashes in `DEPLOYMENTS.md` and `data/seed.json` (runtime data, gitignored).

## Tests re-run for this snapshot (2026-12-29)
- `node scripts/contract-test.mjs` — campaign **43/43** passed, factory **8/8** passed, exit 0.
- `pnpm --filter @poi/backend test` — **28/28** passed, 0 failed (now **45/45** after the 2027-01-01 additions: `apps/backend/test/actions.test.ts` + `apps/backend/test/store.test.ts`).
- `pnpm -r typecheck` — shared, backend, web all Done (clean).
- `node scripts/demo-smoke.ts` — **12/12 PASS** against live testnet (`all live testnet checks passed`).

## Demo video
- `docs/demo/proof-of-impact-demo.mp4` — 1920×1080 H.264 video + AAC stereo audio, duration **203.33 s (3:23)**, size **6,782,165 bytes**; ffprobe verified. Root copy also at `demo-video.mp4`.
- Narration/script reference: `VIDEO_SCRIPT.md` (marked RECORDED).

## Documentation & guided tour
- `README.md`, `JUDGE_GUIDE.md`, `ROADMAP.md`, `SUBMISSION.md`, `DEPLOYMENTS.md`, `DECISIONS.md`, `VIDEO_SCRIPT.md`, `docs/BUILD.md`, `docs/FEATURE-GUIDE.md`, `PROGRESS.md`, this file.
- Guided tour: `docs/tour/onboarding.html` (self-contained, 10 slides, keyboard navigation, no side effects).

## Evaluation rubric (fresh blind judge audit 2026-12-29)
- Audit recorded in `PROGRESS.md` under "P9 final blind judge audit" — score **81/100** (Working product 26/30, Innovation 20/25, Market fit 18/25, Code quality 17/20), PASS with the production-readiness items below.
- Checks performed on the real repo, live testnet smoke (12/12 PASS re-run 2026-12-29), hosted URLs (HTTP 200 re-checked), video metadata (ffprobe), local markdown links (20 checked, 0 missing) and CI API; no mocked transactions.

## Production readiness (current gaps)
- **Manual deploy workflow (P5-2)** — `.github/workflows/deploy.yml` exists but has not been dispatched; needs the `STELLAR_DEPLOYER_SECRET` repository secret.
- **No external NGO pilot / real-user adoption** — seeded testnet demo campaigns only.
- **Demo asset / testnet only** — TUSD is a labelled demo token, no mainnet, no real funds, backend-held demo signing keys.
- **UI coverage** — evidence upload/resubmit and refund claim are API/script-only (no dedicated web buttons); factory launch from the web form is not wired (CLI script only).
- **Static hosted app is read-only** — captures live testnet state; real transactions require running locally with `node scripts/judge.mjs`.

## 7. DoraHacks submission — completed evidence

Submitted **2027-01-01** via the signed-in DoraHacks session (`eleven-smg`, owner `362389`) using the platform's own API; verified publicly visible afterwards.

- **BUIDL URL:** <https://dorahacks.io/buidl/57889>
- **Build page:** <https://dorahacks.io/build/57889>
- **Hackathon entry:** Stellar Hacks: Full Orbit (`2507`), application `63647`, track `4848` Default Track, entry status `4` (published), submit time `1798808614` (`2027-01-01T13:03:34Z`).
- **Review status:** `review_status: 1` (approved) — the public page renders the full "Proof of Impact" BUIDL and the hackathon list includes it.
- **Submitted fields:** name `Proof of Impact`; vision "Donation streams that unlock only when the books, the photos and the auditors agree."; GitHub repo; live snapshot URL; hosted video URL; tour URL; team description; full description with contract IDs, TUSD disclosure, 19 lifecycle txs, test counts and production-readiness notes.
- **API evidence:** create `POST /api/v1/hub/buidls/v2` → `201` (buidl `57889`); publish `POST /api/v1/hub/hackathons/2507/publish-buidl` with `{"buidl_id":57889,"answer":"[]","bounty_ids":[],"track_ids":[4848]}` → `200 {"success":true,"result":{"id":63647,...}}`; verify `GET /api/v1/hub/buidls/57889` → `200` with owner `362389` and `review_status: 1`; `GET /api/v1/hub/hackathons/2507/buidls` → entry `63647` (buidl `57889`, status `4`, track `4848`) listed; `GET /api/v1/hub/buidls?owner=362389` → includes `57889 Proof of Impact`.
- **Description update (2027-01-01):** `PATCH /api/v1/hub/buidls/v2/57889` with the signed-in session cookie + `x-csrf-token` returned `200`; re-fetch `GET /api/v1/hub/buidls/57889` shows `updated_at: 2027-01-02T00:35:22` (DoraHacks +8 = `2027-01-01T16:35:22Z`), `review_status: 1`, description length `4873` chars with `## The opportunity` and `## Production readiness` headings, and no `## The problem` or `Honest limits` headings. Saved fields re-verified: `demo_url` `https://eleven-smg.github.io/proof-of-impact/app/`, `demo_video_url` `https://eleven-smg.github.io/proof-of-impact/demo/proof-of-impact-demo.mp4`, `github_url` `https://github.com/eleven-smg/proof-of-impact`; `GET /api/v1/hub/hackathons/2507/buidls?search=Proof%20of%20Impact` returns entry `63647` (buidl `57889`, status `4`, track `4848`, submit_time `1798808614`) with those URLs. All public URLs HTTP 200 on 2027-01-01T17:37:01Z (landing, `/app/`, `/tour/onboarding.html`, `/demo/proof-of-impact-demo.mp4`, `/submission/dorahacks-submission.json`, GitHub repo, `https://dorahacks.io/buidl/57889`).
- **Files:** `docs/submission/dorahacks-submission.json`, `docs/submission/dorahacks-buidl-57889.png`, `docs/submission/dorahacks-buidl-57889-full.png`.
- **Trackers:** `ROADMAP.md` P9-4 = DONE, `QUEUE.json` P9-T4 = done (23/23), `STATE.json` `dorahacks` updated, `SUBMISSION.md` updated.

Optional: add the `STELLAR_DEPLOYER_SECRET` repository secret in GitHub repo Settings → Secrets → Actions so the manual `deploy.yml` workflow can be dispatched.
