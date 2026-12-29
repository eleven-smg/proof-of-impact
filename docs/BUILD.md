# Building and testing the contracts (Windows / Linux / macOS)

The repository contains two Soroban contract crates:
- `contracts/campaign` — the campaign vault (milestones, streams, quorum attestations, refunds).
- `contracts/factory` — shared-config factory that deploys no new code and forwards `create_campaign` to the existing campaign contract via a runtime `invoke_contract` call.

## Prerequisites

- Rust `stable` with the `wasm32v1-none` target
- `stellar-cli` **30.1.0** (`stellar contract build` sets the environment variables `soroban-sdk` 30 requires)
- On Windows: the GNU Rust toolchain (`stable-x86_64-pc-windows-gnu`) plus a `gcc` on `PATH` for native unit tests (`scripts/contract-test.mjs` picks this target automatically).

## Build wasm

```powershell
stellar contract build --manifest-path contracts\Cargo.toml --package campaign --profile release
stellar contract build --manifest-path contracts\Cargo.toml --package factory --profile release
# or both at once:
node scripts/contract-build.mjs
```

Outputs land in `contracts/target/wasm32v1-none/release/`:
- `campaign.wasm` (SHA-256 `f629d9f564810f57c3b1f23335fcac5226a429b5b9cbac5b5edc1d37a1036489` for the deployed revision)
- `factory.wasm` (SHA-256 `052cf2dfc37662f26c5f76d91a2132a2b405bb8cd14617196faa0fef49348e46`)

Plain `cargo build --release --target wasm32v1-none` fails with `soroban-sdk requires stellar-cli v25.2.0+` — that means "use `stellar contract build`", not that Rust is broken.

## Run the contract unit tests

```powershell
node scripts/contract-test.mjs
```

This runs `cargo test -p campaign --lib` and `cargo test -p factory --lib` (adding `--target x86_64-pc-windows-gnu` on Windows). Current results:
- campaign: **43 passed, 0 failed**
- factory: **8 passed, 0 failed**

Why `--lib`: on Windows the GNU linker cannot link the cdylib (DLL) test artifact (`ld.exe: error: export ordinal too large: 84588`); `--lib` links only the native test binary. On Linux/macOS it is equivalent.

Why no `campaign` dev-dependency in `factory`: the factory tests use `soroban_sdk::contractimport!` against the pinned deployed campaign bytecode (`contracts/factory/tests/campaign.wasm`, sha256 `f629d9f5…6489`). That tests the real cross-contract ABI in the Soroban host VM and avoids pulling the campaign `cdylib` into the factory test build (workspace contract crates must not depend on each other with `#[contractimpl]` — LTO would merge two `init` symbols).

## Pinned Windows environment (if `cargo` tries to download a toolchain)

```powershell
$tc = 'C:\Users\Devine\.rustup\toolchains\stable-x86_64-pc-windows-gnu'
$env:CARGO_HOME = 'C:\Users\Devine\.cargo'
$env:RUSTUP_HOME = 'C:\Users\Devine\.rustup'
$env:RUSTUP_TOOLCHAIN = 'stable-x86_64-pc-windows-gnu'
$env:RUSTUP_AUTO_INSTALL = '0'
$env:PATH = "$tc\bin;$env:PATH"
```

## Deploy and exercise on testnet

```powershell
node scripts/deploy.ts          # campaign contract + demo TUSD SAC (reuses .env if present)
node scripts/factory.ts         # factory upload/deploy/init + first campaign (reuses data/factory.json)
node scripts/fund-demo.ts       # trustlines + mint demo TUSD to ngo/donor/donor2
node scripts/seed.ts --force    # full 19-tx lifecycle seed (campaign A active, campaign B failed+refunded)
```

All scripts read the testnet-only role keys from gitignored `data/keys.json` and write records to `DEPLOYMENTS.md`, `data/*.json`.
