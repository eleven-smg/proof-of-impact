# BACKLOG — deliberately out of v1.0

Scope is frozen after P0. Anything new lands here with a one-line "why later".

## Product
- **Matching pool / quadratic funding** — a donor-matching contract that multiplies small donations; needs sybil resistance to be honest. Later.
- **Impact NFT / receipt tokens** — transferable proof-of-donation NFTs; nice for collectors, adds a second contract + metadata hosting. Later.
- **Recurring monthly giving** — needs an automation keeper (Soroban has no native cron). Later, or via a sponsor account with pre-signed auth.
- **MCP tool for impact agents** — expose campaign search + evidence verification to AI agents (Lodestar-style). Strong 2027 angle.
- **Real IPFS/Arweave pinning** — swap `evidenceStore` module for a pinning client; hash seam already exists.
- **Wallet connect (Freighter/Lobstr)** — replace demo signer with real user keys; requires wallet UX + funding flow.
- **Multi-sig NGO treasury** — NGO payout address as a Soroban account/multisig instead of a single key.
- **Auditor staking / slashing** — auditors post a bond; wrong attestations get slashed. Needs an oracle for "wrong".
- **Fiat on/off-ramp** — anchor integration (MoneyGram/SDF ramp). Regulatory surface, out of scope.
- **KYC / charity vetting** — legal entity checks; integrate with a registry later.
- **Mainnet deployment** — audit + legal review first.
- **Mobile native app** — PWA is enough for v1.
- **Email/push notifications** — "your milestone was approved" alerts; needs a mail provider.
- **Fiat FX / multi-currency** — path payments between USDC and local stablecoins; Stellar makes it easy, but not needed for the demo.
- **Partial milestone releases** — split a tranche into sub-tranches; adds state complexity.
- **Donor messaging / comments** — social layer, moderation burden.

## Engineering
- Contract upgrade path / versioning per campaign.
- GraphQL API, websockets for live events (poll is fine at demo scale).
- Postgres + hosted deployment (SQLite + local run is the shipping choice).
- Formal verification (Kani) of refund math.
- Load testing with 10k donors (current design is O(1) per claim, but events volume untested).
- i18n (Spanish/French/Portuguese would matter for real NGO users).
