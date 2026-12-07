# Phase 2 — 5-Flop Calibration & Compression Report

Measured on Windows 11 Desktop (16 logical cores, 64 GiB RAM) using native `open-gto-batch` (`foreign99/postflop-solver` @ `9d1509f`, 16-bit integer mode, `--target-exploit 0.5 --max-iterations 150`).

## Exact Measurements (2026-12-07)

| Formation | Flop | Texture | 16-bit RAM | Time | Exploitability | Flop `.bin` (Raw / Brotli) | Turn Chunks (Brotli Total) | Avg Turn (Br) | Max 5% Drift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `cash-100bb-btn-bb-srp` | `As7d2c` | Ace-high dry | 7.62 GB | 12m 45s | 0.675%* | 8.6 KB / **3.7 KB** | 196 (**952.4 KB**) | 4.9 KB | 3.21% |
| `cash-100bb-btn-bb-3bp` | `KsQd8c` | Broadway | 1.05 GB | 1m 40s | **0.476%** | 7.9 KB / **3.3 KB** | 343 (**645.0 KB**) | 1.9 KB | 7.19% |
| `mtt-40bb-btn-bb-srp` | `JsTs6d` | Two-tone | 2.23 GB | 3m 23s | 0.504% | 11.3 KB / **4.1 KB** | 180 (**785.0 KB**) | 4.4 KB | 5.43% |
| `mtt-40bb-lj-bb-srp` | `KsKd7c` | Paired | 1.44 GB | 2m 06s | 1.415%* | 8.2 KB / **3.7 KB** | 222 (**643.7 KB**) | 2.9 KB | 5.39% |
| `mtt-20bb-btn-bb-srp` | `As9s4s` | Monotone | 0.40 GB | **31.8s** | **0.450%** | 6.5 KB / **2.2 KB** | 69 (**207.5 KB**) | 3.0 KB | 4.49% |

*\*Hit the 150-iteration calibration cap; production batch runs should use `--max-iterations 250` so 100bb SRP and paired boards converge cleanly to ≤ 0.50% pot.*

## Key Engineering Findings

1. **R2 Free-Tier Headroom (50× Better Than Estimated):**
   - Average total Brotli size per spot (Tier A flop + all Tier B turn chunks) is **~0.65 MB**.
   - Full 300-spot catalog (Cash 100bb + MTT 40bb + MTT 20bb) projects to **~195 MB (~0.2 GB)** compressed — ~2% of Cloudflare R2's 10 GB free tier!
2. **Instant Page Loads:**
   - Every Tier A flop file is **2.2–4.1 KB** Brotli; every lazy Tier B turn chunk is **1.9–4.9 KB** Brotli — opens well under the roadmap's 1-second 4G target.
3. **Offline River Abstraction Payoff:**
   - Using `50%, 125%` (no river raise) during offline flop/turn solves cut `cash-100bb-btn-bb-srp` RAM from **13.4 GB → 7.6 GB** (~2× faster), while `manifest.json` preserves full 3-size river trees + raises for live Tier C browser solving (~40 ms on desktop).
4. **Suit Isomorphism Payoff:**
   - On monotone `As9s4s`, suit deduplication reduced stored turn chunks to **69** (`207.5 KB` total Brotli) while supporting all 49 turn cards cleanly via client-side suit remapping.
5. **Estimated Full-Catalog Desktop Compute Time (at `--max-iterations 250`):**
   - Cash 100bb SRP (75–100 flops @ ~15 min): ~18–25 hours
   - Cash 100bb 3BP (25 flops @ ~2 min): ~0.8 hours
   - MTT 40bb (100 flops @ ~3–4 min): ~5–7 hours
   - MTT 20bb (75 flops @ ~0.5 min): ~0.6 hours
   - **Total combined Cash + MTT batch:** ~24–33 hours of unattended desktop compute.
