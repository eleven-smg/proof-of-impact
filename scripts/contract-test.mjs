#!/usr/bin/env node
/**
 * Run the contract unit tests.
 * On Windows without the MSVC C++ toolchain, the default host target cannot
 * link — we automatically use the GNU target (rust-std for
 * x86_64-pc-windows-gnu + any gcc on PATH, e.g. WinLibs).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contracts = path.join(root, 'contracts');
const args = process.argv.slice(2);

let target = null;
if (process.platform === 'win32') {
  const installed = spawnSync('rustup', ['target', 'list', '--installed'], { encoding: 'utf8' });
  if (installed.status === 0 && /x86_64-pc-windows-gnu/.test(installed.stdout)) target = 'x86_64-pc-windows-gnu';
}

// --lib: run only the library unit tests. On Windows the GNU linker cannot
// link the cdylib (DLL) test artifact ("export ordinal too large"), and the
// whole suite lives in the lib anyway (src/test.rs is a #[cfg(test)] module).
// On Linux/macOS --lib is equivalent for this crate.
const cargoArgs = ['test', '-p', 'campaign', '--lib', ...(target ? ['--target', target] : []), ...args];
console.log(`$ cargo ${cargoArgs.join(' ')}`);
const res = spawnSync('cargo', cargoArgs, { cwd: contracts, stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(res.status ?? 1);
