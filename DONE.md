# DONE — Proof of Impact final evidence snapshot

Last verified: 2026-12-31 (UTC). Every item below was checked from this repository or a live response; anything not verified is marked as an open gap.

## Re-verification 2026-12-31 (UTC)
- `pnpm -r typecheck` — shared, backend, web all clean.
- `pnpm --filter @poi/backend test` — **28/28** passed, 0 failed.
- `node scripts/contract-test.mjs` — campaign **43/43**, factory **8/8**, exit 0.
- `node scripts/demo-smoke.ts` — **12/12 PASS** against live testnet (`all live testnet checks passed`).
- `ffprobe docs/demo/proof-of-impact-demo.mp4` — H.264 1920×1080 + AAC, duration 203.328 s, 6,782,165 bytes.
- Hosted URLs re-checked — landing, `app/`, `tour/onboarding.html` all HTTP **200**.
- Local markdown links across all top-level docs — **0 missing**.

## Repository & CI
- Branch: `orbit/proof-of-impact-v1` at `https://github.com/eleven-smg/proof-of-impact`
- Contract + API + Docker CI: GitHub Actions workflow **CI**, run [`52588521249`](https://github.com/eleven-smg/proof-of-impact/actions/runs/52588521249) on commit `916b347` — **completed / success** (backend, contract, docker jobs). Earlier green runs: `52568361698` on `dec9699`, `52517303367` on `404a06d`, `52427989947` on `f21c7b0`.
- GitHub Pages: built from branch `orbit/proof-of-impact-v1`, folder `/docs`, status `built`, URL <https://eleven-smg.github.io/proof-of-impact/> (Pages deployment run `52588518039` success).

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
- `pnpm --filter @poi/backend test` — **28/28** passed, 0 failed.
- `pnpm -r typecheck` — shared, backend, web all Done (clean).
- `node scripts/demo-smoke.ts` — **12/12 PASS** against live testnet (`all live testnet checks passed`).

## Demo video
- `docs/demo/proof-of-impact-demo.mp4` — 1920×1080 H.264 video + AAC stereo audio, duration **203.33 s (3:23)**, size **6,782,165 bytes**; ffprobe verified. Root copy also at `demo-video.mp4`.
- Narration/script reference: `VIDEO_SCRIPT.md` (marked RECORDED).

## Documentation & guided tour
- `README.md`, `JUDGE_GUIDE.md`, `ROADMAP.md`, `SUBMISSION.md`, `DEPLOYMENTS.md`, `DECISIONS.md`, `VIDEO_SCRIPT.md`, `docs/BUILD.md`, `docs/FEATURE-GUIDE.md`, `PROGRESS.md`, this file.
- Guided tour: `docs/tour/onboarding.html` (self-contained, 10 slides, keyboard navigation, no side effects).

## Evaluation rubric (fresh blind judge audit 2026-12-29)
- Audit recorded in `PROGRESS.md` under "P9 final blind judge audit" — score **81/100** (Working product 26/30, Innovation 20/25, Market fit 18/25, Code quality 17/20), PASS with the open gaps below listed honestly.
- Checks performed on the real repo, live testnet smoke (12/12 PASS re-run 2026-12-29), hosted URLs (HTTP 200 re-checked), video metadata (ffprobe), local markdown links (20 checked, 0 missing) and CI API; no mocked transactions.

## 7. DoraHacks BUIDL submission — owner-only steps (not yet submitted)

Creating the "Stellar Hacks: Full Orbit" BUIDL needs an authenticated DoraHacks account; the browser session available to the agent showed only `/login`. The steps below are the standard DoraHacks BUIDL flow (not verified past the login wall):

1. Open <https://dorahacks.io> in your browser and log in (GitHub or email); complete any email verification prompt.
2. Open the "Stellar Hacks: Full Orbit" hackathon page (search the hackathons list for `Stellar Hacks: Full Orbit`), then click **Submit BUIDL** / **Build** on that page.
3. Paste the project name **Proof of Impact** and the one-liner from `SUBMISSION.md` ("Donation streams that unlock only when the books, the photos and the auditors agree.").
4. Paste the description/body from `SUBMISSION.md` (What is real table + lifecycle seed + Links). Markdown tables paste as-is; if the editor is plain text, paste the rows as bullet lines.
5. Add links: GitHub repo `https://github.com/eleven-smg/proof-of-impact` (branch `orbit/proof-of-impact-v1`), hosted app `https://eleven-smg.github.io/proof-of-impact/app/`, tour `https://eleven-smg.github.io/proof-of-impact/tour/onboarding.html`.
6. Add the contract IDs and tx hashes from the "What is real" table (campaign `CAROMWAS…VVRL`, factory `CCK5ICA…VHMFZ`, TUSD SAC `CCSRFIW…KYH`, upload/deploy/init/create txs).
7. Upload the demo video from `docs/demo/proof-of-impact-demo.mp4` (3:23, 1920×1080, 6.78 MB) or paste its repo link if the form asks for a URL.
8. Add tags/technologies if prompted: Stellar, Soroban, Rust, React, TypeScript, Fastify, SQLite. Select the relevant tracks/categories offered by the hackathon.
9. Click **Save draft** first if available, then **Submit** / **Publish**. Copy the resulting BUIDL URL from the browser address bar or confirmation screen.
10. Paste that BUIDL URL into `SUBMISSION.md` (Links section) and into this file (`DONE.md` §7), replace P9-4 status in `ROADMAP.md` with DONE, and commit + push.

## Open gaps (explicitly not done)
- **DoraHacks BUIDL submission (P9-T4)** — NOT SUBMITTED (see §7 above). Creating the "Stellar Hacks: Full Orbit" BUIDL requires an authenticated DoraHacks session; the available browser tabs show `/login` only. All copy is ready in `SUBMISSION.md` for the repo owner to paste after logging in.
- **Manual deploy workflow (P5-2)** — `.github/workflows/deploy.yml` exists but has not been dispatched; needs the `STELLAR_DEPLOYER_SECRET` repository secret.
- **No external NGO pilot / real-user adoption** — seeded testnet demo campaigns only.
- **Demo asset / testnet only** — TUSD is a labelled demo token, no mainnet, no real funds, backend-held demo signing keys.
- **UI coverage** — evidence upload/resubmit and refund claim are API/script-only (no dedicated web buttons); factory launch from the web form is not wired (CLI script only).
- **Static hosted app is read-only** — captures live testnet state; real transactions require running locally with `node scripts/judge.mjs`.

## DoraHacks BUIDL
- **Submission URL:** NOT SUBMITTED yet (requires an authenticated DoraHacks session; see §7 for click-by-click steps). Do not record a URL here until a real confirmation page is seen.

## 7. DoraHacks submission — click-by-click (for the repo owner)

The BUIDL is **not submitted** because creating it needs a signed-in DoraHacks account. Copy is ready in `SUBMISSION.md`.

1. Open <https://dorahacks.io/> in Chrome and sign in with the account that will own the submission (if you see `/login`, log in first).
2. Open the hackathon page "Stellar Hacks: Full Orbit" and click **Submit / Build** (or your profile → Hackathons → Full Orbit → Submit BUIDL).
3. Fill the form from `SUBMISSION.md`:
   - **Project name:** `Proof of Impact`
   - **Tagline / one-liner:** `Donation streams that unlock only when the books, the photos and the auditors agree.`
   - **GitHub repo:** `https://github.com/eleven-smg/proof-of-impact` (branch `orbit/proof-of-impact-v1`)
   - **Demo video:** upload `docs/demo/proof-of-impact-demo.mp4` (3:23, 1080p, narrated)
   - **Live demo:** `https://eleven-smg.github.io/proof-of-impact/app/` (read-only snapshot) and tour `https://eleven-smg.github.io/proof-of-impact/tour/onboarding.html`
   - **Description / "What is real":** paste the tables and lifecycle bullets from `SUBMISSION.md` (contract IDs, TUSD disclosure, 19 seed txs, tests 43+8+28, CI run `52588521249`).
   - **Tags:** Stellar, Soroban, escrow, donations, milestones, streaming, transparency.
4. Click **Submit**. If a wallet/terms confirmation appears, complete it manually.
5. Copy the resulting BUIDL URL into the "DoraHacks BUIDL" line of `SUBMISSION.md` and the `SUBMISSION URL` field in `DONE.md`, then set P9-4 status to DONE in `ROADMAP.md` and `QUEUE.json`.

Optional: add the `STELLAR_DEPLOYER_SECRET` repository secret in GitHub repo Settings → Secrets → Actions so the manual `deploy.yml` workflow can be dispatched.
