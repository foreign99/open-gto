# Open GTO

A free, open-source, browser-only GTO poker trainer for beginner No-Limit Hold'em cash games (**6-max** online and **9-max** live, **100bb** effective stacks).

> **Study Tool Notice:** Open GTO is strictly an off-table study and training tool. Never use solvers or charts during live or online play. Open GTO contains no hand importers, screen readers, or table overlays.

## Architecture

- `/app` — Static Vite + React + TypeScript web application (deployed on Cloudflare Pages with `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers for WASM threads + single-thread fallback).
- `/solver-wasm` — Rust WebAssembly wrapper built on `b-inary/postflop-solver` (`solver-st` single-threaded + `solver-mt` multi-threaded builds).
- `/batch` — Offline native Rust batch-solve CLI (Phase 2).
- `/schema` — Preflop JSON schema, TypeScript types, and strict build-time range validator.
- `/docs` — Engine pin notes, rake assumptions, and Phase 1–4 benchmark logs.

## Prerequisites

- **Node.js** 22+ LTS (with `npm`)
- **Rust** via `rustup` with the pinned nightly toolchain (`rust-toolchain.toml` in `/solver-wasm`)
- **wasm-pack** (`v0.15+`)

## Local Development

```bash
# 1. Install frontend dependencies
cd app
npm install

# 2. Build the WebAssembly solver packages (single-thread + multi-thread)
npm run build:wasm

# 3. Validate preflop ranges and start the dev server (with COOP/COEP headers)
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
