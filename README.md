# Open GTO

A free, open-source, browser-only GTO poker trainer for beginner No-Limit Hold'em **Cash (100bb)** and **Tournament / MTT ChipEV (40bb & 20bb, 1bb BBA, 0% rake)** games across both **6-max** and **9-max**.

> **Study Tool Notice:** Open GTO is strictly an off-table study and training tool. Never use solvers or charts during live or online play. Open GTO contains no hand importers, screen readers, or table overlays. Solutions represent heads-up baselines; MTT mode models ChipEV (no ICM bubble adjustment).

## Architecture

- `/app` — Full-width static Vite + React + TypeScript web application deployed on Cloudflare Pages with `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers for WASM threads + automatic single-thread fallback.
  - **Preflop Matrix** — 6-max & 9-max Cash (100bb) and MTT ChipEV (40bb & 20bb with All-In shove frequencies), interactive baize seat selector, dual seat labels (`LJ (UTG in 6-max)`), Simplified View default, and tap hand detail.
  - **Postflop Explorer** — Line breadcrumb, plain-English summary card, `<3%` pruned action bar, shared 13x13 matrix with single-hue bet ramp, beginner Hand Groups tab, lazy Tier B turn chunks, and Tier C live in-browser WASM river solving.
  - **WASM Spike** — Built-in river & turn benchmark runner verifying `crossOriginIsolated`, MT/ST speed, memory guard, and exploitability.
- `/solver-wasm` — Rust WebAssembly wrapper built on `b-inary/postflop-solver` (`solver-st` single-threaded + `solver-mt` multi-threaded builds).
- `/batch` — Offline native Rust batch solver CLI (`open-gto-batch`) exporting quantized, Brotli-compressible **OGTO v1** binary chunks (`flop.bin` + lazy suit-isomorphic `turn/<line>/<card>.bin`).
- `/schema` — Preflop JSON schema v2 + build-time validator, `OGTO v1` binary chunk parser, and postflop hand-strength group classifier.
- `/docs` — Engine pin notes, rake/ante assumptions, Phase 1 WASM benchmarks, and Phase 2 5-flop calibration measurements.

## Prerequisites

- **Node.js** 22+ LTS (with `npm`)
- **Rust** via `rustup` (`stable` for `/batch`, plus pinned nightly toolchain in `solver-wasm/rust-toolchain.toml` for `/solver-wasm`)
- **wasm-pack** (`v0.15+`)

## Local Development

```bash
# 1. Install frontend dependencies
cd app
npm install

# 2. Build the WebAssembly solver packages (single-thread + multi-thread)
npm run build:wasm

# 3. (Optional) Solve & export local sample postflop chunks via native Rust CLI
cd ../batch
cargo build --release
./target/release/open-gto-batch calibrate --out ../app/public/chunks/v1

# 4. Validate preflop ranges and start the dev server (with COOP/COEP headers)
cd ../app
npm run dev
```

Run validation, typecheck, unit tests, and production build:

```bash
cd app
npm run validate:ranges
npm run typecheck
npm test
npm run build
```

## License & Third-Party Notices

Copyright (C) 2026 Open GTO Contributors

This program is free software: you can redistribute it and/or modify it under the terms of the **GNU Affero General Public License** as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

See [LICENSE](./LICENSE) for the full license text and [NOTICE](./NOTICE) for upstream attributions (`postflop-solver` and `wasm-postflop` by Wataru Inariba, AGPL-3.0-or-later).
