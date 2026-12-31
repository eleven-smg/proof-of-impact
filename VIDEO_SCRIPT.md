# Demo Video Script — Proof of Impact (2–3 minutes)

> **STATUS: RECORDED — 2026-12-29.** The finished video is [`docs/demo/proof-of-impact-demo.mp4`](docs/demo/proof-of-impact-demo.mp4): 3:23, 1920×1080, H.264 video + AAC audio (narrated), recorded from the real running app against the live testnet seed. The script below is kept as the reference walkthrough / narration text.

**Target length:** 2:40–3:00 · **Resolution:** 1280×720 or 1920×1080, browser at 100% zoom · **Audio:** narration below (or on-screen captions if silent).

## Recording setup

```powershell
cd C:\Users\Devine\full-orbit\proof-of-impact
pnpm install                         # if pnpm asks to purge in a non-TTY: $env:CI="true"; pnpm install --frozen-lockfile
node scripts/judge.mjs               # prints "deployment + demo data already present" and starts API :8787 + web :5173
```

- On a fresh clone (no `.env`, no `data/seed.json`) the same command runs `scripts/setup.mjs`, builds/deploys the contract and seeds campaigns A and B on testnet in ~2–3 min. Film that first-run only if you want the "fresh clone" variant in Scene 0; otherwise pre-run it so the seeded state is ready.
- Open **http://localhost:5173** in a browser window sized for recording; keep one terminal visible beside it for commands ending in `node scripts/...`; have **https://stellar.expert/explorer/testnet** ready in a second tab for Scenes 3 and 5.
- With the recorded deployment, Campaign A is **/campaigns/5** and Campaign B is **/campaigns/6** on `http://localhost:5173` (fresh deploy: read IDs from `data/seed.json` or the Dashboard). Before filming Scene 3, confirm "Acting as" is **NGO · Solar Future Collective** (default) so Luis has not yet approved milestone 2; if you re-record Scene 3, milestone 2 is already `Released`, so run `node scripts/seed.ts --force` for a fresh pair first.

## Scene 0 — Start the app (0:00–0:15)

**Terminal:** `node scripts/judge.mjs`

**Expected output:** `Judge Mode: deployment + demo data already present.` then `Starting API + web…` and `Proof of Impact → http://localhost:5173 (API http://127.0.0.1:8787)`. (Fresh-clone variant: `Judge Mode: first run — setting up the testnet deployment and demo campaigns.` followed by deploy + seed logs.)

**Narration:** "Proof of Impact is a Soroban campaign vault on Stellar. Donations sit in escrow and unlock tranche by tranche only when an independent auditor panel verifies the evidence. One command starts the whole app against real Stellar testnet."

## Scene 1 — Public portal and Campaign A (0:15–0:40)

**Clicks:**
1. Open **http://localhost:5173/** — show heading **"Verified donation streams"**, the four stat cards, and the campaign cards **#5 Solar lamps for 3 villages** (`Active`) and **#6 Clean water for Kibera school** (`Failed`).
2. Click the **#5** card (or go to **/campaigns/5**).
3. Point at stat cards **Goal / Deposited / Released / Available now** and the three milestones: `#1` **Released** (200 TUSD), `#2` **In review** (300 TUSD, one approval), `#3` **Locked** (700 TUSD).
4. Click the evidence filename `invoice-SF-2291-suncell.svg` to show the archived invoice; back.

**Expected on screen:** evidence hash prefixes, approvals/rejections, **Streams & vesting** bar at `100% vested · 900s`, **Attestations** with auditor reasons, **Activity** with tx links.

**Narration:** "This is the public portal. Campaigns are read from Stellar testnet state, not a mock. Campaign A has three ordered milestones: the first was verified by two of three auditors and its 200 TUSD tranche was paid automatically. Milestone two has one approval and is waiting for a second auditor. Only the hash of each photo or invoice is on-chain — anyone can re-hash the file and compare."

## Scene 2 — NGO console (0:40–0:55)

**Clicks:**
1. With **"Acting as"** = **NGO · Solar Future Collective**, click **NGO console** in the header (or **/ngo**).
2. Point at `#5` and `#6` cards (raised/goal, % released, escrow balance, status).
3. Click **Edit metadata** on `#5` to reveal the off-chain metadata editor, then **Close editor** without saving (or click **Save metadata** if you want to show the off-chain save note).

**Expected on screen:** editor fields (Title, NGO name, Location, Category, Summary, milestone fields) and button **Save metadata**; the card shows Campaign A and B statuses.

**Narration:** "The NGO console lists the NGO's own campaigns and edits descriptive metadata off-chain — the on-chain hash stays fixed. Evidence submission and resubmission are protocol calls exposed by the backend API today; this UI build focuses on metadata, review, giving and portfolio views."

## Scene 3 — Auditor approves milestone 2 → 300 TUSD released (0:55–1:25)

**Clicks:**
1. In the header **"Acting as"** dropdown choose **"Auditor · Luis Ferreira (independent engineer)"**.
2. Click **Auditor console** (or **/auditor**).
3. Show the queue card `#5 · Solar lamps for 3 villages` → pending milestone **"Village B and C rollout"**, `300.00 TUSD`, pill **In review**, evidence files with hash prefixes, and the line `attempts 1 · approvals 1/2`.
4. In the field **"Reason (hashed on-chain, shown to the NGO)"** type: `Delivery notes for 240 lamps and the training sheet reconcile with the supplier ledger. Approved.`
5. Click **Approve**. The button reads "Signing…" for a few seconds while the real testnet tx confirms.
6. Open **http://localhost:5173/campaigns/5** (link `#5 · Solar lamps for 3 villages`, or the Dashboard card) and scroll to **Milestones**, **Attestations**, **Activity**. Point at milestone #2 now **Released**, `Released` now 500 TUSD, and the newest `release` event.
7. **Explorer overlay:** open the new release tx from the Activity TxLink (or the seeded release tx `9c995e29445e1667836e03f6ed550e263438b4f529965cb11e96274dbf691a86`) and show `successful: true` / contract events. *(The seeded release for milestone 1 is tx `9c995e29…1a86`; the live approval creates a brand-new tx hash — record whichever the Activity list shows.)*

**Expected on-screen result:** queue card disappears; Campaign A milestone index 1 is **Released**, auditors' APPROVE count rises, Released total increases by 300 TUSD, and a new release transaction exists on testnet.

**Narration:** "As Luis, the second auditor, I review the delivery notes and invoice hashes and approve with a reason — only the hash of the reason goes on-chain. That second approval reaches the two-of-three quorum, and inside the same contract call the 300 TUSD tranche is released to the NGO. There is no withdraw button for the NGO: money moves only when verification happens."

## Scene 4 — Donor portfolio, live giving and streaming (1:25–1:55)

**Clicks:**
1. Set **"Acting as"** to **"Donor · Amina Diallo"**, click **Donor portfolio** (**/portfolio**).
2. Show stat cards Account / Donated / Refunded / Still locked*, **Donations (2)** (campaign #5 `once` 500.00 TUSD; campaign #6 `once` 150.00 TUSD) and **Refunds (1)** (campaign #6 150.00 TUSD) with tx links.
3. Switch to **"Donor · Kofi Mensah"**: show campaign #5 `stream 900s` 250.00 TUSD and his 100.00 TUSD refund.
4. Optional live tx (if testnet RPC is responsive): open **/campaigns/5**, as a donor use the **Give** card — set `Amount (TUSD)` to `5`, leave `Stream duration (seconds)` at `604800` — click **Stream it** and show `Stream sent — tx …` plus the new stream bar in **Streams & vesting**. (Don't click if short on time; Scene 3 already showed a live write.)

**Narration:** "Donors get a portfolio: every donation and refund, indexed from testnet events. Amina gave once to both campaigns and was refunded 150 when the water campaign failed. Kofi streamed 250 over fifteen minutes — and a stream can never be withdrawn ahead of verification."

## Scene 5 — Campaign B: Failed campaign and refunds (1:55–2:25)

**Clicks:**
1. Open **http://localhost:5173/campaigns/6** (or click the `#6` Dashboard card).
2. Show status pill **Failed**, Goal 400 / Deposited 250 / Released 0, milestone #1 **Failed** with `attempts 2` and two rejection keys, milestone #2 **Locked**.
3. Scroll to **Attestations (4)** — REJECT entries with reasons (handwritten receipt; no vendor/date; underexposed photo; site visit found no rig or permit).
4. Show the **Refunds** card: "Refunds are open. Donors can claim their pro-rata share of the unreleased pool." with the two refund rows (150.00 TUSD and 100.00 TUSD) and their tx links. Click the 150 TUSD TxLink to show it on stellar.expert (`successful: true`).
5. Show **Activity** for the rejection → resubmission → failure sequence. Optional: run `Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/campaigns/6/refund -Headers @{ 'x-poi-actor' = 'donor'; 'content-type' = 'application/json' } -Body '{}'` — it should return "Refund already claimed for this donor." because both claims happened during seeding.

**Narration:** "This is the accountability path. The NGO submitted weak evidence twice; two auditors rejected each attempt. Hitting the two-attempt limit marks the milestone and campaign Failed and opens refunds. Both donors claimed their full pro-rata share on-chain — 150 and 100 TUSD. Refund claims are pull-based via the backend; the UI shows the indexed receipts."

## Scene 6 — Proof and wrap-up (2:25–2:45)

**Terminal (optional in the same take):** `node scripts/contract-test.mjs` then `cd apps/backend; node --test "test/*.test.ts"`

**Expected output:** campaign `test result: ok. 43 passed; 0 failed`, factory `test result: ok. 8 passed; 0 failed`; backend `pass 28`, `fail 0`. Then show `DEPLOYMENTS.md` or the footer contract link `CAROMWAS…VVRL` on stellar.expert.

**Narration:** "Under the hood: a Soroban campaign contract and a factory contract with 43 and 8 passing Rust tests, 28 backend API tests, and every deployment and seed transaction recorded with its explorer link. Proof of Impact — charitable money moves only when reality is verified. Testnet demo token only, not real funds."

## Acceptance-criteria → scene checklist (for the recorder)

| Acceptance criterion (MAP §13 / submission) | Scene | Status to film |
|---|---|---|
| Contract + factory deployed on testnet; IDs and hashes shown | 0, 6 | Explorer links + footer contract link |
| Contract tests green (≥25; actual 43 campaign + 8 factory) | 6 | Terminal output `43 passed`, `8 passed` |
| Backend test suite green (28) | 6 | Terminal output `pass 28`, `fail 0` |
| Campaign A: milestone 1 released, milestone 2 pending 1/2, milestone 3 locked | 1, 2 | Public detail `/campaigns/5` |
| Auditor quorum approval releases a tranche on-chain | 3 | Approve as Luis → new tx, 300 TUSD released |
| Campaign B: rejected twice → Failed → donors refunded with tx hashes | 4, 5 | `/campaigns/6` + donor portfolio |
| Donor giving + streaming + refund history visible | 4 | `/portfolio` as Amina and Kofi |
| All five surfaces reachable (public portal, NGO console, auditor console, donor portfolio, metadata + create) | 1–4, 6 | Note: evidence upload and refund-claim are API-only in this build — say so, don't fake a button |
| Fresh-clone setup path works | 0 (pre-recording) | Show `node scripts/judge.mjs`; mention fresh clone takes ~2–3 min |
| Demo video itself | this file | **RECORDED — 3:23 narrated 1080p MP4 in `docs/demo/proof-of-impact-demo.mp4`** |
