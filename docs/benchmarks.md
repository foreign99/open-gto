# Phase 1 Engine Go/No-Go Spike Benchmarks

Measured against the production build (`vite preview`, `dist/`) running in Chromium with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (`window.crossOriginIsolated === true`, `SharedArrayBuffer` enabled).

- **Engine:** `foreign99/postflop-solver` @ `9d1509fe5077d019825f833eed04b16d342dfda1`
- **Wrapper:** `solver-wasm` (adapted from `foreign99/wasm-postflop` @ `97360db7644329b1c23a7adf06e9aa59406e4d4b`)
- **Toolchain:** `nightly-2026-12-01` (`rustc 1.102.0-nightly`), `wasm-pack 0.15.1`
- **Test Device:** Windows 11 Desktop (16 logical cores, Chromium)

## Measurements (2026-12-07)

| Spot | Street | Mode | 16-bit | Time | Est. Mem | Exploitability | Iterations | Target | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BTN vs BB SRP (`As7d2c9h4s`, 33/66/125%) | River | MT (8T) | No | **0.04s** | 0.2 MB | 0.235% pot | 90 | ≤ 1.0s | **PASS** |
| BTN vs BB SRP (`As7d2c9h4s`, 33/66/125%) | River | ST (1T) | No | **0.03s** | 0.2 MB | 0.235% pot | 90 | ≤ 1.0s | **PASS** |
| BTN vs BB SRP (`As7d2c9h`, 33/66/125%) | Turn | MT (8T) | No | **1.77s** | 32.5 MB | 0.464% pot | 110 | 2–15s | **PASS** |

## Pending Device Checks

- [ ] Laptop browser timing & peak memory
- [ ] iPhone Safari (mobile WebKit) river & turn solve under 300 MB budget with 16-bit mode enabled
