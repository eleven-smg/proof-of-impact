# Proof of Impact — Feature Guide

**Version:** 1.0.0 (recorded 2026-12-31)
**Scope:** Everything shipped in this repo — contracts, backend API, web app, scripts, tests, and production-readiness notes.
**Routes assume the judge-mode stack is running** (backend on `127.0.0.1:8787`, web on `http://localhost:5173` with API proxy).

---

## 1. Contracts

### Campaign contract (`contracts/campaign`)
- **Max milestones:** 12 (`MAX_MILESTONES`)
- **Max auditors:** 7 (`MAX_AUDITORS`)
- **Max attempts:** 10 (`MAX_ATTEMPTS`)
- **Status enum:** `Active | Completed | Failed | Cancelled | Expired`
- **Milestone status enum:** `Locked | Pending | Approved | Released | Rejected | Failed`
- **Error codes** (via `CONTRACT_ERRORS` mapping in backend):
  | Code | Message |
  |------|---------|
  | 1 | Amount must be greater than zero. |
  | 2 | Deadline must be in the future. |
  | 3 | Quorum must be between 1 and the number of auditors. |
  | 4 | Milestone amounts must sum exactly to the campaign goal. |
  | 5 | A campaign needs between 1 and 7 auditors. |
  | 6 | Max attempts must be between 1 and 10. |
  | 7 | Campaign not found. |
  | 8 | This campaign is no longer active. |
  | 9 | Only the NGO that owns this campaign can do that. |
  | 10 | This account is not on the campaign's auditor panel. |
  | 11 | Invalid milestone. |
  | 12 | This milestone cannot be submitted right now. |
  | 13 | This milestone is not awaiting review. |
  | 14 | This auditor has already attested this milestone. |
  | 15 | Previous milestones must be released before this one can be submitted. |
  | 16 | Not enough vested funds yet — the tranche is approved but awaits stream vesting. |
  | 17 | The campaign deadline has passed. |
  | 18 | Refunds are not open for this campaign. |
  | 19 | Refund already claimed for this donor. |
  | 20 | This donation would exceed the campaign goal. |
  | 21 | Milestone is not approved. |
  | 22 | Milestone already released. |
  | 23 | Too many streams on this campaign. |
  | 24 | A stream must vest fully before the campaign deadline. |
  | 25 | Funds have already been released; the NGO can no longer cancel. |
  | 26 | Campaign is not completed. |
  | 27 | The deadline has not passed yet. |
  | 28 | Auditors must be unique. |
  | 29 | Nothing to claim for this donor. |

### Factory contract (`contracts/factory`)
- **One-time config:** `init(admin, token, campaign_contract, quorum, max_attempts)`
- **Error codes:** `NotInitialized (1) | AlreadyInitialized (2) | InvalidArgs (3)`
- Forwards every `create_campaign` call to the single campaign contract after validating:
  - Milestone amounts sum exactly to the goal
  - Unique auditors, quorum ≤ auditor count
  - Inherits token, quorum, max_attempts from factory state
- Returns the canonical campaign id assigned by the campaign contract

### Seeded campaigns (from `data/seed.json`, 19 on-chain txs)
- **Campaign A (#5)** — "Solar lamps for 3 villages": goal 1200 TUSD, 3 milestones, quorum 2/3, max attempts 2.
  - Milestone 1 (200 TUSD): Released — 2-of-3 approvals, evidence submitted, tranche paid.
  - Milestone 2 (300 TUSD): Pending — 1-of-2 approvals (auditor1 approved), awaiting auditor2/3.
  - Milestone 3 (700 TUSD): Locked — not yet submitted.
- **Campaign B (#6)** — "Clean water for Kibera school": goal 400 TUSD, 2 milestones, quorum 2/3, max attempts 2.
  - Milestone 1 (150 TUSD): **Failed** — 2 rejection rounds at quorum, reaching `max_attempts=2`, campaign Failed, refunds open.
  - Milestone 2 (250 TUSD): **Locked** — never submitted (campaign failed before it could start).
  - Refunds: donor 1 (Amina) claims 150 TUSD pro-rata, donor2 (Kofi) claims 100 TUSD pro-rata.

---

## 2. Backend API (Fastify + SQLite, `apps/backend/src/app.ts`)

### Read endpoints (GET)

| Path | Description |
|------|-------------|
| `/api/health` | Health check: `ok`, `network`, `contractId`, `latestLedger`, `indexedLedger`, `assetMode`, `tokenSymbol` |
| `/api/roles` | Demo roles from `data/keys.json`; returns `role`, `label`, `publicKey`, `description` (empty if no keys) |
| `/api/stats` | Global stats: `campaigns`, `donated`, `released`, `refunded`, `evidence_submissions`, `attestations`, `releases` |
| `/api/campaigns` | List campaigns, optional `?ngo=` and `?status=` filters (valid values: `Active, Completed, Failed, Cancelled, Expired`) |
| `/api/campaigns/:id` | Full campaign detail + on-chain streams |
| `/api/campaigns/:id/streams` | Stream donation rows for a campaign |
| `/api/campaigns/:id/meta` | Off-chain metadata JSON for a campaign |
| `/api/ngo/campaigns` | Campaigns owned by the calling NGO identity (requires `x-poi-actor: ngo` header) |
| `/api/auditor/queue` | Pending milestones for auditor panel: campaigns with `Active` status + auditor on panel, showing pending/approved counts |
| `/api/donors/:address` | Donor portfolio: donations + refunds + totals (donated/refunded/activeLocked estimate) |
| `/api/metadata` | Search metadata hash: `?hash= <8-64 hex>` → matches campaigns by prefix |
| `/api/evidence/:hash/file` | Serve an evidence file by its 64-hex SHA-256 hash (mime-type detected by extension) |
| `/api/export/donations.csv` | CSV export of all donations (optionally filtered by `?campaignId=`) |

### Write endpoints (POST / PUT)

| Path | Body requirements | Role required |
|------|-------------------|-------------|
| `POST /api/campaigns` | `title`, `goal` (stroops), `deadline` (unix secs), `milestones` (title+amount+requirement), `auditors`, `quorum`, `maxAttempts`, optional `summary`, `location`, `category`, `ngoName` | `ngo` |
| `POST /api/campaigns/:id/donate` | `amount` (stroops string) | `donor` |
| `POST /api/campaigns/:id/stream` | `amount` (stroops), `durationSecs` (positive integer) | `donor` |
| `POST /api/campaigns/:id/milestones/:idx/evidence` | multipart/form-data: at least one file field `file`, optional `note` field, optional `actor` field | `ngo` |
| `POST /api/campaigns/:id/milestones/:idx/attest` | `{ approve: boolean, reason: string (min 4 chars) }` | `auditor1/2/3` (must be on campaign panel) |
| `POST /api/campaigns/:id/milestones/:idx/release` | (empty) | `donor` or anyone (permissionless, funds only to NGO) |
| `POST /api/campaigns/:id/cancel` | (empty) | `ngo` (only before any release) |
| `POST /api/campaigns/:id/expire` | (empty) | `donor` (after deadline has passed) |
| `POST /api/campaigns/:id/refund` | (empty) | `donor` (campaign must be Failed/Cancelled/Expired) |
| `PUT /api/campaigns/:id/meta` | `title`, `summary`, `location`, `category`, `imageUrl`, `ngoName`, `milestones[].title/description/requirement` | `ngo` (must own the campaign) |
| `POST /api/sync` | (empty) | — triggers `syncOnce()` to rebuild SQLite index from chain |
| `POST /api/judge/seed` | `{ force?: boolean }` | — re-seeds if missing; writes `data/seed.json` |
| `POST /api/judge/resync` | (empty) | — resets DB, refreshes all campaigns from chain, syncs once |

### Error handling
- All write errors go through `friendlyError()` which maps contract error codes to plain messages (see table above).
- Balance-too-low → `"Test wallet balance too low — run the faucet in Judge Mode."`
- Unhandled 5xx are logged and returned as `{ error: "<message>" }`.

---

## 3. Web App Routes & Pages (`apps/web/src/pages/`)

All pages are React + React Router + Tailwind. Navigation is filtered by the acting role (header dropdown).

| Route | Page | Role filter |
|-------|------|-------------|
| `/` | Dashboard | all (NGO/auditor/donor buttons shown/hidden per role) |
| `/campaigns/:id` | CampaignDetail | all |
| `/create` | CreateCampaign | `ngo` only |
| `/ngo` | NgoConsole | `ngo` only |
| `/auditor` | AuditorConsole | `auditor1/2/3` only |
| `/portfolio` | Portfolio | `donor` / `donor2` only |
| `/metadata` | MetadataBrowser | all |
| `*` | Not found page | all |

### Dashboard (`/`)
- Stats cards: Campaigns, Donated, Released, Locked / refunded
- Active campaign count with refresh button
- List of campaign cards (each: `#id · NGO name`, title, location, status pill, raised/goal, progress bar, released %, countdown, milestone/evidence/attestation counts)
- Click a card → `/campaigns/:id`

### Campaign Detail (`/campaigns/:id`)
- Panel link + title + CSV export
- Stat cards: Goal / Deposited / Released / Available now
- Progress bar + released / pending / locked percentages
- **Milestones** (ordered list with status pill, amount, attempts, approvals/rejections, evidence links, submission timestamp, release timestamp)
- **Donations** (list: donor short key, kind once/stream, amount, tx link, timestamp)
- **Streams & vesting** (amber progress bar, vested %, remaining)
- **Give** section (Donate once / Stream it — only for donor actor)
- **Refunds** (only if campaign not Active; lists already-claimed refunds; **Claim refund** button for donors)
- **NGO actions** (Cancel — only if NGO + status Active + releasedCount === 0; **Submit evidence** / **Resubmit** for locked milestones; **Mark expired** after deadline passes)
- **Attestations** (list of auditor APPROVE/REJECT with reasons)
- **Activity** (indexed event feed with tx links)
- Right column: Give (donor), Attestations, Try release (approved-unvested)

### Create Campaign (`/create`)
- Form: Title, NGO name, Location, Category, Summary, Deadline (datetime-local), **Launch via factory toggle**, Auditor quorum, Max evidence attempts, Auditor panel checkboxes, Milestone drafts (+Add milestone)
- Goal = sum of milestone amounts (enforced at both contract level via factory and campaign)
- **Factory toggle:** When checked ("Launch via factory"), the campaign is created through the factory contract which inherits token, quorum, max_attempts from configured factory state
- Button: **Create campaign via factory** (when factory toggle checked) or **Create campaign** (real testnet tx) — disabled until title, at least one milestone amount > 0, and a deadline are set
- On success → `/campaigns/:newId`

### NGO Console (`/ngo`)
- List of NGO-owned campaigns with raised/goal, % released, escrow balance, status pill
- **Edit metadata** per campaign → opens off-chain editor (Title, NGO name, Location, Category, Summary, milestone title/description/evidence requirement)
- **Save metadata** — stores to SQLite/JSON only; on-chain metadata hash unchanged

### Auditor Console (`/auditor`)
- Review queue: campaigns with `Active` status + auditor on panel
- Each pending milestone card: title, amount, status pill (In review), evidence file links with hash prefixes + KiB sizes, attempts/approvals line
- **Approve** / **Reject** box: reason (min 4 chars), button disabled until 4+ chars
- On approval reaching quorum → immediate release if funds available; otherwise milestone stays `Approved · awaiting funds` with **Try release** button
- On rejection reaching quorum → milestone → `Rejected · resubmit`; after `max_attempts` → campaign Failed, refunds open
- **Try release** (for approved-but-unvested tranches)

### Donor Portfolio (`/portfolio`)
- Field: Stellar account (G…), Look up button, "use my donor identity"
- Stat cards: Account, Donated, Refunded, Still locked* (estimate)
- **Donations** list: campaign link, kind once/stream, amount, tx link, timestamp
- **Refunds** list (if any): campaign link, amount, tx link, timestamp

### Metadata Browser (`/metadata`)
- Search by SHA-256 hash prefix (8-64 hex chars)
- Results: Campaign #id, title, NGO name, location, category, summary, milestone list, raw JSON expandable
- Tip text: "campaign detail pages and the judge seed write `metadata_hash` values you can paste here"

### Factory Info (`/api/factory`)
- Returns factory configuration: `configured`, `factoryId`, `initialized`, `admin`, `token`, `campaignContract`, `quorum`, `maxAttempts`
- Used by CreateCampaign page to show inherited parameters and enable factory toggle

### Evidence Upload & Refund Claim UI (Campaign Detail)
- **Evidence upload** (NGO, on locked/rejected milestones): File input (multiple) + note field, submit via `api.submitEvidence(id, idx, files, note)`
- **Refund claim** (Donor, on failed/cancelled/expired campaigns): **Claim my refund** button calls `api.refund(id)`
- **Mark expired** (anyone, after deadline): **Mark expired & open refunds** button calls `api.expire(id)`

### Header (shared across all pages)
- Brand link → Dashboard
- Nav: Dashboard, New campaign (NGO only), NGO console (NGO only), Auditor console (Auditor only), Donor portfolio (Donor only), Metadata (always)
- **Acting as** dropdown: `ngo · Solar Future Collective`, `donor · Amina Diallo`, `donor2 · Kofi Mensah`, `auditor1 · Amara Okafor`, `auditor2 · Luis Ferreira`, `auditor3 · Chen Wei`
- stored in `localStorage`; resets to `ngo` if keyring changed
- Navigation filtered per role (see table above)

### Footer (shared across all pages)
- "Demo signer — testnet keys only."
- "Donation asset: Test USDC (TUSD) — a clearly-labelled demo token, not official USDC."
- Campaign contract link + latest ledger

---

## 4. Scripts (`scripts/`)

| Script | What it does |
|--------|-------------|
| `scripts/setup.mjs` | Build wasm if missing, deploy token + campaign if IDs missing, seed demo campaigns if needed. `--redeploy` forces fresh contract + seed; `--no-seed` skips seeding. |
| `scripts/dev.mjs` | Starts backend (`node apps/backend/src/index.ts`, no `--watch`) + web (`node apps/web/node_modules/vite/bin/vite.js`) directly via Node, without pnpm. Prints `Proof of Impact → http://localhost:5173   (API http://127.0.0.1:8787)`. |
| `scripts/judge.mjs` | Judge Mode launcher: checks `.env` + `data/seed.json`; if missing, runs `setup.mjs`, then starts dev servers. One-command on-ramp. |
| `scripts/seed.ts` | Seed the two demo campaigns on-chain (idempotent). Writes `data/seed.json` and `DEPLOYMENTS.md` seed section. Without `--force` skips when already seeded on current contract. |
| `scripts/fund-demo.ts` | Fund demo wallets with demo TUSD: trustline creation + mint for `ngo` (500), `donor` (5000), `donor2` (2000). Idempotent top-up. |
| `scripts/deploy.ts` | Generate/fund demo keys, deploy TUSD demo SAC + campaign contract, write `.env`, `data/deploy.json`, `DEPLOYMENTS.md`. `--force` fresh deployment, `--token-only` only fund token. |
| `scripts/factory.ts` | Upload/deploy factory.wasm, call `init`, create first campaign through factory, verify inherited parameters, write `data/factory.json` and factory section of `DEPLOYMENTS.md`. `--force` fresh factory. |
| `scripts/contract-build.mjs` | Build `campaign` and `factory` wasm with `stellar contract build`, then optimize with `stellar contract optimize`. |
| `scripts/contract-test.mjs` | Run `cargo test -p campaign --lib` and `cargo test -p factory --lib` (auto-selects `x86_64-pc-windows-gnu` on Windows). |
| `scripts/demo-smoke.ts` | Read-only smoke check: verifies `.env` has CONTRACT_ID / TOKEN_ID, `data/{deploy,factory,seed}.json` exist, factory `initialized` is true, seed Campaign A is Active with released tranche + pending stream, seed Campaign B is Failed with donations fully refunded. No txs submitted. |
| `scripts/setup.mjs` (root) | Alias for `pnpm setup` — see above. |

---

## 5. Tests & CI

### Unit tests (locally verified)
- **Campaign contract:** 43/43 unit tests (`contracts/campaign/src/test.rs`)
- **Factory contract:** 8/8 unit tests (`contracts/factory/src/test.rs`, against a campaign wasm fixture)
- **Backend API:** 45/45 tests (`apps/backend/test/*.test.ts`: `api.test.ts` API surface, `actions.test.ts` hash/error/actor helpers, `store.test.ts` read-model projections) - runs in isolated temp dirs (no network, no deployed contract)
- **Workspace typecheck:** `pnpm typecheck` — tsc across `packages/shared`, `apps/backend`, `apps/web`

### CI workflows (verified green on GitHub)
- **GitHub Actions run `52948682198`** (commit `57790d6`, 2026-12-31): **completed / success** - all three jobs passed. Earlier runs `52945460076` on `b7362f7`, `52944437043` on `119c440`, `52588521249` on `916b347`, `52568361698` on `dec9699`, `52517303367` on `404a06d` and `52427989947` on `f21c7b0` also succeeded.
- **`.github/workflows/ci.yml`**: three jobs:
  - `backend`: `pnpm install --frozen-lockfile`, `pnpm -r typecheck`, `pnpm --filter @poi/backend test`
  - `contract`: `cargo test -p campaign --lib` and `cargo test -p factory --lib` on Linux (requires Rust + `wasm32v1-none`)
  - `docker`: build backend image, smoke-test `/api/health`
- **`.github/workflows/deploy.yml`**: manual (`workflow_dispatch`) only: builds wasm with Stellar CLI 30.1.0, materializes demo keyring from `STELLAR_DEPLOYER_SECRET` repo secret, runs `node scripts/deploy.ts`, uploads `DEPLOYMENTS.md` and `data/deploy.json` as artifacts. Repo is pushed; only the `STELLAR_DEPLOYER_SECRET` secret needs adding by the repo owner.

---

## 6. Production Readiness & API-only Controls

| Item | Status |
|-----|--------|
| **Demo video** | recorded from the real running app (narrated 1080p screencast, 3:23, 1920×1080 H.264 + AAC) → `docs/demo/proof-of-impact-demo.mp4`; narration script in `VIDEO_SCRIPT.md` |
| **TUSD is a demo asset** ("Test USDC (TUSD)") | not official USDC, holds no real value; `ASSET_MODE=official` supported only by pointing `TOKEN_ID` at externally funded official testnet USDC SAC |
| **Testnet only** | no mainnet deployment, no real funds, no production custody or KYC |
| **Local demo signer** | backend holds testnet secret keys in gitignored `data/keys.json`; signs txs on user's behalf; no wallet-extension or hardware-signer flow |
| **No external NGO pilot or user adoption yet** | campaigns #1, #5, #6 are seeded demo identities |
| **Evidence and metadata are off-chain** | local `data/evidence` + SQLite/JSON store; only SHA-256 hashes anchored on-chain; no IPFS pinning or hosting yet |
| **Repo publication / CI** | repo is public and pushed; GitHub Actions CI latest verified run `53144233668` on `ca17059` is green (backend 45 tests + contract + Docker jobs). Manual deploy workflow still needs the `STELLAR_DEPLOYER_SECRET` secret |
| **Fresh clone ≠ recorded deployment** | `.env` and `data/` are gitignored; fresh clone runs `setup.mjs` and produces new contract/campaign IDs and hashes; the hashes in this guide belong to the recorded deployment |

---

## 7. How to Run the Real App

1. **Install:** `pnpm install` (or `$env:CI="true"; pnpm install --frozen-lockfile` in non-interactive shell)
2. **Set up deployment** (first time or after fresh clone):
   - `node scripts/judge.mjs` (same as `pnpm judge`)
   - This deploys/seeds on Stellar testnet (~2–3 minutes, real transactions), then starts both servers
3. **Start dev servers manually** (if already deployed):
   - `pnpm dev` (starts backend on `127.0.0.1:8787` and web on `http://localhost:5173`)
4. **Open the app:** http://localhost:5173
5. **Health check:** http://127.0.0.1:8787/api/health
6. **Stop both:** Ctrl+C in the terminal running `judge.mjs`

**Key data from the recorded deployment:**
- **Contract ID:** `CAROMWAS77CBKEW34Y2ENUWCTB7PNS6GXI4FH6F2PXPXEFXRSGVXVVRL`
- **Token (TUSD) SAC:** `CCSRFIWVM7OFPGHLZGH6ADW6H7LJ3NAYF4WJWRYEHSPHOZ632FZCJKYH`
- **Factory contract:** `CCK5ICAYUH4W5PJSBPDIYPS47VC4Y3NUVYNG3NUCGT66PVYCVLQHMVFZ`
- **Campaign A (#5)** — "Solar lamps for 3 villages": milestone 1 Released (200 TUSD), milestone 2 Pending (1/2 approvals, 300 TUSD), milestone 3 Locked (700 TUSD)
- **Campaign B (#6)** — "Clean water for Kibera school": Failed (2 rejections → max attempts, refunds open), milestone 1 Failed (150 TUSD), milestone 2 Locked (250 TUSD), refunds already claimed (donor 150 TUSD + donor2 100 TUSD)
- **Demo identities** (testnet keys in `data/keys.json`): `ngo · Solar Future Collective`, `donor · Amina Diallo`, `donor2 · Kofi Mensah`, `auditor1 · Amara Okafor`, `auditor2 · Luis Ferreira`, `auditor3 · Chen Wei`
- **19 total on-chain transactions** (8 for A + 11 for B, matching `data/seed.json` `totals.txs`)

---

*This guide is kept current alongside the shipped source. Every feature listed above comes from the actual code, API routes, contract logic, and seeded demo data. Gaps are explicitly noted.*