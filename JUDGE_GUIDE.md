# Judge Guide — Proof of Impact

*Stellar Hacks: Full Orbit · Proof of Impact track. Testnet only — never real funds.*

## 1. What Proof of Impact is

Proof of Impact is a Soroban campaign vault on Stellar: an NGO opens a campaign with an ordered list of milestones, donors give once or **stream** (linear vesting) into escrow, and money only leaves escrow when a pre-committed auditor panel attests the NGO's evidence (only the SHA-256 hash of photos/receipts goes on-chain) and the tranche has vested. If the NGO fails `max_attempts` rejections the campaign becomes **Failed** and donors reclaim their share pro-rata; after the deadline anything unreleased is refundable.

**What you can verify independently:** the live testnet contract IDs, deployment/init/seed transaction hashes (Horizon `successful: true`), the on-chain state projected in the UI (campaigns, milestones, attestations, streams, refunds), and the source code + test suites in this repo. Nothing in the app is mocked: every write goes through `apps/backend/src/chain.ts` → real Soroban RPC → testnet.

## 2. Live testnet artifacts

Stellar testnet. Explorer links use `https://stellar.expert/explorer/testnet/...`. The deployment is recorded in `DEPLOYMENTS.md` and `SUBMISSION.md`; `data/deploy.json`, `data/factory.json` and `data/seed.json` are gitignored runtime records of the same values.

| Artifact | Value | Explorer |
|---|---|---|
| Campaign contract | `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL` | [contract](https://stellar.expert/explorer/testnet/contract/CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL) |
| Campaign WASM SHA-256 | `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489` | upload tx `cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b` · [tx](https://stellar.expert/explorer/testnet/tx/cd1d625735cb06241bd6bcad189ea3f64030147ebfbfa080a77c05de69d5146b) |
| Campaign deploy tx | `9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a` | [tx](https://stellar.expert/explorer/testnet/tx/9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a) |
| TUSD SAC ("Test USDC (TUSD)", 7 dp) | `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH` | [contract](https://stellar.expert/explorer/testnet/contract/CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH) |
| TUSD SAC deploy tx | `04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e` | [tx](https://stellar.expert/explorer/testnet/tx/04d04624c6091a85b3f677ab3c5001f6cb1561453acb819dcf46a6bff772455e) |
| TUSD issuer / deployer | `GBADTUTCW3LQ5NFD72HN6AUCOYWHFIM3OVXX5B5UBRVDWDB6N3EY75U7` | testnet demo key |
| Factory contract (P7-T1) | `CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ` | [contract](https://stellar.expert/explorer/testnet/contract/CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ) |
| Factory deploy / init txs | upload `fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3` · deploy `47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12` · init `82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107` | [upload](https://stellar.expert/explorer/testnet/tx/fee04fe8bdae3489ff090522c4055faca5c8505670aa66c2668fb36eb0e66ed3) · [deploy](https://stellar.expert/explorer/testnet/tx/47c3df6aa13bf3ed9e351033c737689ab61d942e62c5184b316dc84927dbff12) · [init](https://stellar.expert/explorer/testnet/tx/82129e135d2ed32a694d2cd47a04a083fe31e971f980dcf3b459b7c32eb84107) |
| First campaign via factory (#1) | create tx `ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104` | [tx](https://stellar.expert/explorer/testnet/tx/ecf2064bd883cb70cbbba2cc7f4e5f9e5e625eef6779e093150194950d8c6104) |

> The campaign contract's token is the **demo** TUSD SAC above, issued by our own testnet deployer. It is **not** official USDC (`ASSET_MODE=demo`).

### Seed campaign A — `#5` "Solar lamps for 3 villages" (goal 1200 TUSD, 3 milestones, quorum 2/3, max attempts 2)

| Step | Tx hash | What it proves |
|---|---|---|
| `create` | `91766e75357a14dac7394621e6e3660dce537394275b85bacf0c39ca3da913af` | Campaign #5 opened by the NGO with metadata + requirement hashes anchored |
| `donate` | `2a69b1577ab62a875d27f5b34fe1f8c56f94a2ce5241041a6c996b87b3c79afd` | Amina gives 500 TUSD once into escrow |
| `stream` | `29aa23510a6b0839dacff5b8f1258e856fe74e8ce7ad4193230ecfec7e97c0b8` | Kofi streams 250 TUSD over 900 s (linear vesting) |
| `m1Evidence` | `f0a0eab1a8c4733243686acaa9c968a04e5fd89a5e249592c5fcdd054a0a4497` | NGO submits milestone 1 evidence bundle hash |
| `m1Attest1` | `e946cd2ae397efb29c7b81da8a923773944c2658c532e16604754624c64be4d0` | Auditor Amara approves (1/2) |
| `m1Attest2` | `9c995e29445e1667836e03f6ed550e263438b4f529965cb11e96274dbf691a86` | Auditor Luis approves (2/2) → 200 TUSD tranche released inside this tx |
| `m2Evidence` | `25f790623f533b596b664bd8f92a7cdac911ea836ab1768bdbafc80ae1e73239` | NGO submits milestone 2 evidence (300 TUSD) |
| `m2Attest1` | `124ea4a4c354898703157501b88e64bfba418c64c1e3ab48b9a51903c529f1fd` | Auditor Amara approves (1/2); milestone 2 sits `In review` awaiting a second auditor |

### Seed campaign B — `#6` "Clean water for Kibera school" (goal 400 TUSD, 2 milestones, quorum 2/3, max attempts 2)

| Step | Tx hash | What it proves |
|---|---|---|
| `create` | `474554ade036ad81f1891cd4dbc361cfab42be2fb8c2ea3609732f8afdd9ac07` | Campaign #6 opened |
| `donate1` | `70da53526f85a68dc578fb40e09dc4da6aa9f766e3f68ea5ea93db4b8ca9fe57` | Amina gives 150 TUSD |
| `donate2` | `58a18b4b690a852d992960d9f73f588b436d1dabb45da85bcade227c76784592` | Kofi gives 100 TUSD |
| `m1Evidence1` | `b160782f6a48f286ab9a5c6f8b0d1d8df88ec84824dbff1b82e18e3b99150a81` | Attempt 1: weak handwritten receipt submitted |
| `m1Reject1a` | `ef88ef6bcadd62a93b634c3301a72910c3f255e767b8c25c586e35e1215f129f` | Amara rejects (un-itemised, no vendor/date) |
| `m1Reject1b` | `d824f2c9ea1f5f3e306934516e978f1ad9c6a331f3ace85a21133552aa9fe37c` | Luis rejects → quorum rejection → `Rejected · resubmit` |
| `m1Evidence2` | `d582da5425e52358d8e4f14900c10f9febe760ebfbb4758cc003f40827bb5ef3` | Attempt 2: blurry, un-geotagged site photo |
| `m1Reject2a` | `5d784304cec6dc88dbc09ef157636dc6342a508c66358e777955e697ece03844` | Luis rejects again |
| `m1Reject2b` | `4c74bdd886e22f7f3dd42b8eb8f7f8ad27559d926f7bd35a5387459a09542e7e` | Chen (site visit: no rig, no permit) rejects → `max_attempts` hit → milestone + campaign **Failed**, refunds open |
| `refund1` | `fe0ce4295429824d989c260e631194a661b2f75da6e54d5a524e54a15002b0af` | Amina claims 150 TUSD pro-rata refund |
| `refund2` | `2b48165167a3fde4122232fb266ed8ff9f837d25fb063a3c1229045b810e37d0` | Kofi claims 100 TUSD pro-rata refund |

All 19 seed txs plus the factory txs above are real testnet transactions (19 = 8 for A + 11 for B, matching `data/seed.json` `totals.txs`).

## 3. Five-minute quick start

**Prerequisites:** Node `>=22.6` (the backend runs TypeScript directly and uses `node:sqlite`), pnpm `11.16.0` (`corepack enable` or `npm i -g pnpm@11.16.0`), and a browser. Rust + the `wasm32v1-none` target + `stellar-cli` are needed **only** if no built wasm exists (fresh clone) or you want to rebuild contracts.

```powershell
pnpm install
# If pnpm prints a store "purge" prompt or a TTY error:  $env:CI="true"; pnpm install --frozen-lockfile
node scripts/judge.mjs        # same as: pnpm judge
```

What `node scripts/judge.mjs` does: it checks whether `.env` contains `CONTRACT_ID=C…` **and** `data/seed.json` exists.
- **Present** (this working copy): prints "deployment + demo data already present" and starts `scripts/dev.mjs`.
- **Missing** (fresh clone — `.env` and `data/` are gitignored): it runs `scripts/setup.mjs`, which builds the wasm if absent, generates demo keys, friendbot-funds them, deploys a **fresh** TUSD SAC + campaign contract, and seeds the two campaigns with real testnet transactions (**~2–3 minutes**). The fresh deployment gets new contract IDs, campaign IDs and tx hashes — read them from `data/seed.json` and `DEPLOYMENTS.md`. (You cannot reuse the existing live deployment from a fresh clone because its signing keys in `data/keys.json` are gitignored; you can still inspect the existing deployment read-only on stellar.expert.)

Then open:
- Web app (Vite + React): **http://localhost:5173**
- API health: **http://127.0.0.1:8787/api/health** (backend on `127.0.0.1:8787`)
- Stop both with `Ctrl+C` in the terminal running `judge.mjs`.

> **Routing note:** the web app uses React Router's `BrowserRouter`, so URLs are path-based — `/campaigns/5`, `/auditor`, `/portfolio` — **not** hash routes like `/#/campaign/5`. Campaign IDs `5` and `6` below are from the recorded deployment; on a fresh deployment use the IDs printed by the seed or shown on the Dashboard cards.

## 4. Click-by-click judge walkthrough

Header controls on every page: brand link, nav (`Dashboard`, `New campaign` and `NGO console` only when acting as NGO, `Auditor console` only when auditor, `Donor portfolio` only when a donor, `Metadata` always), and the **"Acting as"** dropdown (demo signer role switch; your choice is stored in `localStorage`; it resets to `ngo` if the keyring changed).

### 4.1 Public portal — Dashboard and campaign detail
1. Open **http://localhost:5173/** → heading **"Verified donation streams"**, four stat cards (Campaigns, Donated, Released, Locked / refunded) and **"Campaigns (N active)"** with a `refresh` link.
2. Each campaign card shows `#id · NGO name`, title, location, status pill, `Raised X of Y` with a progress bar, `released %`, countdown, and `x/y milestones released · N evidence · N attestations`. Click the card **"Solar lamps for 3 villages"** (or open **http://localhost:5173/campaigns/5**).
3. On the detail page you should see: panel link, title, `Active` pill, a **CSV** export button, stat cards **Goal / Deposited / Released / Available now**, then **Milestones** (3 tranches):
   - `#1 Pilot: 120 lamps in Village A` — 200.00 TUSD, pill **Released**, approvals 1 key, evidence hash prefix + clickable evidence files (`invoice-SF-2291-suncell.svg`, `field-photo-village-a-evening.svg`).
   - `#2 Village B and C rollout` — 300.00 TUSD, pill **In review** (status `Pending`), `approvals` shows one short key (Amara), evidence files (`delivery-note-villages-bc.svg`, `invoice-SF-2314-suncell.svg`).
   - `#3 12-month maintenance & monitoring` — 700.00 TUSD, pill **Locked**.
   - Below: **Donations (2)** with kind `once` / `stream 900s` and TxLink, **Streams & vesting (1)** with the amber vesting bar (`100% vested · 900s` once 15 min have passed since seeding), and the right column **Give**, **Attestations (3)** with the auditors' plain-text reasons, and **Activity** (indexed events with tx links).
4. Click an evidence filename to open the archived SVG served by `/api/evidence/<hash>/file`; its SHA-256 is what the evidence bundle hash commits to.

### 4.2 NGO console (campaign A state)
1. Set **"Acting as"** to **"NGO · Solar Future Collective"** (default). Click **NGO console** (http://localhost:5173/ngo).
2. You see `#5 · Solar lamps for 3 villages` and `#6 · Clean water for Kibera school` with `raised / goal`, `% released`, escrow balance and status pill. Click **Edit metadata** to open the off-chain editor (Title, NGO name, Location, Category, Summary, milestone title/description/evidence requirement) → **Save metadata** saves to the SQLite/JSON store only; the on-chain metadata hash is unchanged.
3. Campaign A state to point out: milestone index 0 (#1) **Released** (200 TUSD paid to the NGO), milestone index 1 (#2) **In review** with 1 of 2 approvals (300 TUSD pending), milestone index 2 (#3) **Locked** (700 TUSD). **Honest UI note:** this build's web UI has no evidence-upload or resubmit control; evidence submission exists in the backend (`POST /api/campaigns/:id/milestones/:idx/evidence`, multipart, NGO actor) and the seed script uses it. The NGO console's copy mentioning upload from the campaign page is stale relative to the shipped UI.

### 4.3 Auditor console — approve milestone index 1 to release the 300 TUSD tranche
1. Set **"Acting as"** to **"Auditor · Luis Ferreira (independent engineer)"**. Click **Auditor console** (http://localhost:5173/auditor). (Amara already approved this milestone; picking her gives "This auditor has already attested this milestone." Choose Luis or Chen.)
2. The queue lists **`#5 · Solar lamps for 3 villages`** with a pending card **"Village B and C rollout"**, requirement text, `300.00 TUSD`, pill **In review**, evidence file links with 12-char hash prefixes and Ki–KiB sizes, and the line `attempts 1 · approvals 1/2`.
3. Type a reason of at least 4 characters in **"Reason (hashed on-chain, shown to the NGO)"** — e.g. `Delivery notes for 240 lamps and the training sheet reconcile with the supplier ledger. Approved.` — then click **Approve** (the button is disabled until the reason has 4+ characters; label becomes "Signing…").
4. **Expected result:** one real testnet `attest` tx; quorum 2-of-3 is reached so the contract releases the 300 TUSD tranche in the same transaction (the stream is already fully vested, so no "awaiting funds" pause). The queue reloads and the card disappears. Open **http://localhost:5173/campaigns/5**: `Released` rises from 200 to 500 TUSD, `Available now` falls by 300, milestone #2 shows **Released**, **Attestations** gains Luis's APPROVE, and **Activity** shows the new attest and release events with TxLinks. (The auditor console itself does not toast the tx hash; read it from Activity or the backend log.)
5. **Reject path (optional):** type a reason and click **Reject** as Luis. One rejection alone does not hit quorum — the card stays `In review` showing `approvals 1/2` until a second auditor (switch to **Chen Wei**) also rejects, which moves the milestone to **Rejected · resubmit** and returns it to the NGO. Resubmission is backend/API-only in this build. If a tranche is approved before its stream has vested, the card moves to the "Approved — funds not vested yet" block with a **Try release** button.
6. **Donor portfolio** (§4.4) is unchanged by approval except campaign A's Released total.

### 4.4 Donor portfolio — donations, stream, refunds
1. Set **"Acting as"** to **"Donor · Amina Diallo"** → click **Donor portfolio** (http://localhost:5173/portfolio). Her portfolio loads automatically: Account `GCRWXULD…` label `Donor · Amina Diallo`, **Donated**, **Refunded**, **Still locked*** (labelled an estimate), **Donations (2)** — `campaign #5` `once` 500.00 TUSD and `campaign #6` `once` 150.00 TUSD with tx links — and **Refunds (1)** — `campaign #6` 150.00 TUSD tx link.
2. Switch to **"Donor · Kofi Mensah"**: **Donations (2)** — `campaign #5` `stream 900s` 250.00 TUSD, `campaign #6` `once` 100.00 TUSD — and **Refunds (1)** 100.00 TUSD. Any account can be looked up with the **"Stellar account (G…)"** field + **Look up**, or return with **use my donor identity**.
3. **Live donation test (optional):** as Amina or Kofi, open **/campaigns/5**, use the **Give** card: `Amount (TUSD)` (default 10), `Stream duration (seconds)` (default 604800, hint "0 = 7 days default; streams vest linearly"), buttons **Donate once** and **Stream it**. Success shows `Donation sent — tx …` / `Stream sent — tx …` and the totals/streams refresh. Demo wallets are pre-funded by `node scripts/fund-demo.ts` (trustline + mint: ngo 500, donor 5000, donor2 2000 TUSD). If a wallet is short you get "Test wallet balance too low — run the faucet in Judge Mode."; there is no faucet button in the UI — run `node scripts/fund-demo.ts` instead.
4. **Refund claim:** there is no claim button in the web UI in this build (`api.refund` exists but is unused; the Refunds card on a campaign only lists claims already made). Claims are pull-based via the backend, using the acting donor role:
   ```powershell
   Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/campaigns/6/refund `
     -Headers @{ 'x-poi-actor' = 'donor'; 'content-type' = 'application/json' } -Body '{}'
   ```
   Campaign B's two claims already happened during seeding (`refund1`, `refund2`), so repeating this returns "Refund already claimed for this donor." — that error is itself proof the guard works.

### 4.5 Campaign B — Failed state and donor refunds
1. Open **http://localhost:5173/campaigns/6**. Expect: title **"Clean water for Kibera school"**, status pill **Failed**, Goal 400.00, Deposited 250.00, Released 0.00, and `Available now` at zero (both donor refunds were already claimed during seeding, so the refund pool is drained).
2. **Milestones:** `#1 Borehole survey, permits & test drilling` — 150.00 TUSD, pill **Failed**, `attempts 2`, two rejection keys, evidence hash; `#2 Storage tank, filtration & handover` — 250.00 TUSD, **Locked**. **Attestations (4)** lists four REJECT entries with their reasons (handwritten receipt; no vendor/date; underexposed un-geotagged photo; site visit found no rig/permit). **Activity** shows the rejection, resubmission and failure events with tx links.
3. **Refunds** card: "Refunds are open. Donors can claim their pro-rata share of the unreleased pool." with rows for Amara's and Kofi's addresses, 150.00 and 100.00 TUSD, each with a TxLink. Cross-check in the donor portfolio (§4.4).

### 4.6 Extras worth 30 seconds
- **Metadata** (http://localhost:5173/metadata): paste an 8–64 hex metadata hash prefix from a create tx / stored campaign metadata to find the campaign it belongs to; raw JSON is expandable under `raw JSON`.
- **New campaign** (`/create`, NGO actor only): form with Title, NGO name, Location, Category, Summary, Deadline, Auditor quorum, Max evidence attempts, auditor-panel checkboxes, milestone drafts (`+ Add milestone`); the button **Create campaign (real testnet tx)** is disabled until title, a positive milestone amount and a deadline are set. Goal = sum of milestone amounts.
- **Footer** on every page: "Demo signer — testnet keys only", "Donation asset: Test USDC (TUSD) — … not official USDC", and the campaign contract link + latest ledger.

## 5. Independent verification commands

Run from the repo root unless noted. PowerShell 5.1 syntax.

| Check | Command | Expected |
|---|---|---|
| Horizon tx status | `(Invoke-RestMethod "https://horizon-testnet.stellar.org/transactions/9c52de1dd91c4b69638c49e6ea840265340df57017c8236d02bc8e0db481720a").successful` | `True` (swap in any hash from §2; or `curl -s https://horizon-testnet.stellar.org/transactions/<hash>`) |
| Contract unit tests (43 + 8) | `node scripts/contract-test.mjs` | campaign: `test result: ok. 43 passed; 0 failed`; factory: `test result: ok. 8 passed; 0 failed`; exit 0. Needs Rust/cargo; on Windows the script selects `x86_64-pc-windows-gnu` + `--lib`. |
| Backend API tests (28) | `cd apps/backend; node --test "test/*.test.ts"` (or `pnpm --filter @poi/backend test`) | `pass 28`, `fail 0` |
| Typecheck | `pnpm typecheck` | clean (`tsc --noEmit` for shared/backend/web) |
| Factory resume mode | `node scripts/factory.ts` | `[factory] resume factory CCK5ICA… already recorded in data/factory.json`; rewrites the factory section of `DEPLOYMENTS.md`; no new txs. `--force` deploys a fresh factory (needs `factory.wasm` and keys). |
| Seed idempotence | `node scripts/seed.ts` | `[seed] already seeded on this contract (A=#5, B=#6) — use "pnpm seed -- --force" for fresh campaigns`; exits without sending txs. `--force` creates a new pair. (On a fresh clone without `data/seed.json` it actually seeds.) |
| Demo wallet faucet | `node scripts/fund-demo.ts` | Creates the TUSD trustline if missing and mints only up to target for `ngo` (500), `donor` (5000), `donor2` (2000); idempotent. |
| Chain state read-back | `POST http://127.0.0.1:8787/api/sync` then `GET http://127.0.0.1:8787/api/campaigns/5` | JSON with on-chain-projected milestones/attestations matching §4 |

The contract suite covers create validation, donate/stream, milestone ordering, quorum dynamics, reject/resubmit, `max_attempts` → Failed, vesting math, cancel/expire, pro-rata refunds, double-claim prevention, TTL/events (43 tests in `contracts/campaign/src/test.rs`) and factory init/views/create/inheritance/authorization against the pinned campaign wasm (8 tests in `contracts/factory/src/test.rs`).

## 6. Scoring rubric alignment

- **Working product:** live on Stellar testnet — contract `CAROMWAS…`, factory `CCK5ICA…`, 19 seed transactions for two complete lifecycles (verified-and-released + rejected-to-failed-and-refunded), all with explorer links. The UI drives real transactions (donate, stream, attest) through a Fastify backend and Soroban RPC, with a SQLite read model rebuilt from contract events. 43 + 8 contract tests and 28 backend API tests are green.
- **Innovation:** "pay-on-verified-impact" rather than release-on-signature — ordered milestones, independent auditor quorum with hashed reasons, evidence hashes anchored on-chain (files stay off-chain and re-hashable), linear streaming donations that can never outrun verification (`available = one-time + vested − released − refunds`), automatic release inside the quorum-reaching `attest`, and a public pro-rata refund path when the NGO fails or the deadline passes. A factory contract lets new campaigns inherit audited token/quorum parameters.
- **Market fit:** targets donors (diaspora, DAOs, CSR) who want proof before money moves, NGOs who need continuous tranche funding instead of lumpy grants, and local auditors who want a tamper-evident record. Built on Stellar for USDC-like assets, ~5 s finality and fees low enough for micro-tranches — aligned with Stellar's aid-disbursement and remittance ecosystem. Demo flow maps directly to a real grant cycle.
- **Code quality:** single Rust contract crate with typed errors, `require_auth` per role, explicit state machine, TTL bumps and events, plus a separate factory crate tested against the pinned campaign wasm. TypeScript strict across `packages/shared`, backend and web; backend isolates chain access in `chain.ts` (retry/backoff, simulate→sign→send→poll), maps contract error codes to plain-English messages, and never mocks transactions. Tests cover contract invariants, API authorization/filtering/CSV/portfolios, and the repo ships CI workflows, Dockerfile, `DECISIONS.md`, `MAP.md`, `DEPLOYMENTS.md` and this guide.

## 7. Known limitations and honest gaps

- **Demo video:** recorded from the running app (narrated 1080p screencast, 3:23, 1920×1080 H.264 + AAC) at [`docs/demo/proof-of-impact-demo.mp4`](docs/demo/proof-of-impact-demo.mp4); the scene-by-scene narration script remains in `VIDEO_SCRIPT.md`.
- **Demo token, not USDC.** Donations are `TUSD` ("Test USDC (TUSD)"), a 7-decimal asset issued by our own testnet deployer (`ASSET_MODE=demo`). No real funds, no mainnet.
- **Testnet only, demo signer.** Role keys live in gitignored `data/keys.json` and the backend signs on the user's behalf (no wallet extension, no user-held keys, no KYC).
- **No external NGO pilot or user adoption yet.** Campaigns #1, #5 and #6 are seeded demo campaigns run by the `Solar Future Collective` demo identity.
- **UI gaps versus the protocol:** evidence upload/resubmit and refund-claim buttons exist in the backend API only (no web controls); the "faucet in Judge Mode" error text refers to `scripts/fund-demo.ts` (also CLI-only); there is no in-app Judge Mode button — `node scripts/judge.mjs` is Judge Mode.
- **Evidence and metadata are off-chain** (local `data/evidence`, SQLite/JSON store); only their SHA-256 hashes are anchored on-chain. There is no IPFS pinning or hosting yet.
- **Repo publication / CI:** the repo is public at `eleven-smg/proof-of-impact` and pushed (`orbit/proof-of-impact-v1`); GitHub Actions CI is green (latest verified run `52948682198`, commit `57790d6`: backend, contract and Docker jobs all success; earlier runs `52945460076` on `b7362f7`, `52588521249` on `916b347` and `52517303367` on `404a06d` also succeeded). The manual `deploy.yml` workflow still needs the repo owner to add the `STELLAR_DEPLOYER_SECRET` secret before it can be dispatched; the deployment itself was performed locally with real testnet transactions.
- **Fresh clone ≠ recorded deployment:** `.env` and `data/` are gitignored, so a fresh clone runs `setup.mjs` and produces a new contract/campaign IDs and hashes; the hashes in §2 belong to the recorded deployment.

## 8. Troubleshooting

- **`pnpm install` dies with a TTY / "purge" prompt** (non-interactive shell or CI): run `$env:CI="true"; pnpm install --frozen-lockfile` (bash: `CI=true pnpm install --frozen-lockfile`).
- **Transient Soroban RPC errors (`fetch failed`, timeouts, HTTP 5xx):** the backend retries transport calls — `withRpcRetry` (6 attempts, linear backoff) for reads, 5 prepare/send attempts for writes, then polls `getTransaction` for up to 45 s. If `node scripts/seed.ts` is interrupted mid-way, rerun `node scripts/seed.ts --force` (it creates a fresh campaign pair and overwrites `data/seed.json`; previously partially seeded campaigns stay visible on the dashboard as extra campaigns). If the API index looks stale, `POST http://127.0.0.1:8787/api/sync` or `POST /api/judge/resync`.
- **Contract tests fail to link on Windows** (`export ordinal too large`, GNU ld limit on the cdylib): don't run bare `cargo test`; use `node scripts/contract-test.mjs`, which runs `cargo test -p campaign --lib` (and `-p factory --lib`) with `--target x86_64-pc-windows-gnu` when that target is installed.
- **`✗ No .env yet. Run pnpm setup first`** from `scripts/dev.mjs`: run `node scripts/setup.mjs` (or `node scripts/judge.mjs`, which does it for you). On a fresh clone without wasm this needs Rust + `wasm32v1-none` + `stellar` CLI (or cargo) to build the contracts.
- **Port already in use** (`8787` or `5173`): stop the other process or set `PORT`/use `pnpm --filter @poi/web dev -- --port 5174`; the Vite proxy targets `127.0.0.1:8787`.
- **Actor errors** ("Unknown actor", "Only the NGO identity can…", "This auditor key is not on the campaign panel", "This auditor has already attested this milestone"): switch **"Acting as"** to the right role; after a redeploy the stored actor resets to `ngo`.
- **"Test wallet balance too low"**: run `node scripts/fund-demo.ts` (trustline + mint TUSD), then retry.
- **Wrong/stale campaign IDs:** read `data/seed.json` (`campaigns.A.id`, `campaigns.B.id`) or the Dashboard; fresh deployments number from `#1` upward.
