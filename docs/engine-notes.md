# Engine Pins & Build Notes

## Pinned Upstream Repositories

Development of `b-inary/postflop-solver` and `b-inary/wasm-postflop` was suspended in October 2023. GTO Libre forks and pins exact commits for reproducible builds and AGPL-3.0 compliance:

| Component | Upstream | Fork | Pinned Commit | License |
| --- | --- | --- | --- | --- |
| Solver Engine | `b-inary/postflop-solver` | `foreign99/postflop-solver` | `9d1509fe5077d019825f833eed04b16d342dfda1` | AGPL-3.0-or-later |
| WASM Wrapper | `b-inary/wasm-postflop` | `foreign99/wasm-postflop` | `97360db7644329b1c23a7adf06e9aa59406e4d4b` | AGPL-3.0-or-later |

## Pinned Rust Nightly Toolchain

Defined in `solver-wasm/rust-toolchain.toml`:

- Channel: `nightly-2026-12-01` (`rustc 1.102.0-nightly`)
- Components: `rust-src` (required for `-Z build-std=panic_abort,std` on `wasm32-unknown-unknown` with atomics)
- Targets: `wasm32-unknown-unknown`
- Packager: `wasm-pack 0.15.1`

## Build Modes

1. **`solver-st` (Single-threaded fallback):** Built with `wasm32-unknown-unknown` and `+simd128` (no atomics / `SharedArrayBuffer` required). Runs in any browser, including contexts without `crossOriginIsolated`.
2. **`solver-mt` (Multi-threaded WebAssembly):** Built with `+atomics,+bulk-memory,+mutable-globals,+simd128` and `-Z build-std=panic_abort,std`. Uses `SharedArrayBuffer` and a Rayon thread pool inside Web Workers when `self.crossOriginIsolated === true`.

## Memory Guard Budgets

- Desktop browser budget: **1,024 MB** (32-bit or 16-bit mode depending on tree estimate)
- Mobile browser budget: **300 MB** (16-bit integer mode default to avoid iOS Safari WebKit tab termination)
