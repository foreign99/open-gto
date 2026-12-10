# GTO Libre

*Find the equilibrium. Take the edge.*

A free poker study tool that runs in your browser. It is for people who know the rules of No-Limit Hold'em, play micro-stakes online or home games, and have never used a solver. A solver is a program that works out how often each action should be used in a spot. GTO Libre shows the results in plain words. (The repository and its storage keys still carry the earlier working name, Open GTO.)

> **Study tool notice:** GTO Libre is for study away from the table. Do not use it during live or online play. It has no hand importers, no tools that read your screen and no overlays, and none will be added.

## What is in this release

Three modes, designed for phones first, plus a page about how the answers are made.

| Mode | What it does |
| --- | --- |
| Learn | Opening charts for six-player and nine-player cash games with 100 big blind stacks. Pick a table size, a seat on the table and a raise size, read the 13 by 13 grid, and choose a hand for a short explanation. |
| Practise | A raise-or-fold drill on those charts, at either table size. Each question shows the table with your seat and the seats that have folded. Sessions of about 20 hands, three kinds of grade (best, fine, mistake, with "rarely right" between fine and mistake), a list of hands to review, and accuracy per seat, kept apart for each table size. Progress is stored in your browser only. |
| Explore | The postflop explorer, shown as a preview. It walks through a few solved spots on the flop, turn and river. Its starting hands were rough estimates, so treat it as a demonstration. |
| About the solver | How the answers are computed, what the model assumes, where it is weak, and the engine benchmark. |

Included: 100 big blind cash opening charts for six-player tables (UTG, HJ, CO, BTN, SB) at three raise sizes (2, 2.5 and 3 big blinds), and for nine-player tables (UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB) at 2.5 big blinds. The small blind raises half a big blind more. The big blind has no opening chart. The app shows whichever raise sizes the data holds for a seat.

Both table sizes are solved. The charts carry a "close" mark on hands where raising and folding are worth almost the same, and a note under each chart on how far to trust it.

Not included: tournament modes are not in the interface. Some code and data files for them remain in the repository, but nothing in the app reaches them. There are no accounts, no streak counters.

## Where the charts come from

The opening charts are computed on the owner's computer, with calibration rounds also on GitHub-hosted machines, with an open-source engine: [`cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) by Morten Victor Nordbye (AGPL-3.0). No vendors, and no bought or copied charts.

- **Six-player charts: solved.** They were solved with the public fork [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab) at commit [`ac48c9f`](https://github.com/foreign99/cfr-poker-lab/commit/ac48c9f). The 2.5 big blind charts and the charts for facing a raise come from a later solve at commit [`5d31ac5`](https://github.com/foreign99/cfr-poker-lab/commit/5d31ac5) that also measures three-bet pots. The solver code is not copied into this repository. The chart file keeps the solver's record of how it was made (tables, estimator, iterations, hashes). `npm run convert:solver` turns a solver export into the app's chart file and checks it (see below).
- **Nine-player charts: solved.** They were solved with the same fork at commit [`8b4ff34`](https://github.com/foreign99/cfr-poker-lab/commit/8b4ff34) (branch `nine-seats`). Only UTG, UTG+1 and UTG+2 were measured at nine players; the other seats reuse part of the six-player model, and their notes say so. [`docs/how-the-charts-were-made.md`](./docs/how-the-charts-were-made.md) tells the whole story for readers who do not play poker.

The details are in [`docs/preflop-source-and-rake.md`](./docs/preflop-source-and-rake.md) and [`docs/plans/v1-beginner-release-plan.md`](./docs/plans/v1-beginner-release-plan.md).

### Updating the charts from a solver export

```bash
cd app
npm run convert:solver -- --in <export.json> --out src/data/preflop/cash-6max-100bb.json --sha256 <hash of the export>
npm run validate:ranges
```

The step checks the export file's hash, keeps every frequency as the solver wrote it, keeps the provenance, refuses local file paths and cut-off text, and runs the same validator as `validate:ranges`.

## Run it

You need Node.js 22 or later. All commands run from `app/`.

```bash
cd app
npm install
npm run dev          # validates the chart data, then starts the dev server
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint over the app, tests, scripts and the shared schema. |
| `npm run typecheck` | TypeScript, no output files. |
| `npm test` | Unit tests (Vitest). |
| `npm run test:e2e` | Browser tests (Playwright). Locally use the Edge that is already installed: `PW_CHANNEL=msedge npm run test:e2e` (in PowerShell: `$env:PW_CHANNEL='msedge'; npm run test:e2e`). On a build server, run `npx playwright install --with-deps chromium` first. |
| `npm run validate:ranges` | Checks every chart file against the schema. Runs before `dev` and `build`. |
| `npm run convert:solver` | Converts a solver export file into the app's chart data and validates it (see "Where the charts come from"). |
| `npm run build` | Typecheck, validate the charts, then a production build. |

### Two inputs that are not in git

Without them the build or the solver and Explore screens will fail. Both are ignored by git.

- `app/src/wasm/pkg`: the solver compiled to WebAssembly. Build it with `npm run build:wasm`. It needs [`rustup`](https://rustup.rs) (the pinned nightly toolchain in `solver-wasm/rust-toolchain.toml` installs itself) and [`wasm-pack`](https://rustwasm.github.io/wasm-pack/).
- `app/public/library`: the solved flop library Explore reads. Install it with `node scripts/install-library.mjs --from <library folder>` from `app`. The build checks it with `npm run check:library`.

The old `app/public/chunks` folder is no longer used. If a copy is still on your disk, the build leaves it out of `dist`.

## Repository layout

| Path | What is in it |
| --- | --- |
| `app/` | The web app (Vite, React, TypeScript, Tailwind). Screens are in `app/src/screens`, shared parts in `app/src/components`, logic in `app/src/lib`, unit tests in `app/tests`, browser tests in `app/e2e`. |
| `solver-wasm/` | The Rust code that builds the solver for the browser, on `postflop-solver`. |
| `batch/` | A command line tool that solves postflop spots ahead of time and writes the data files Explore loads. |
| `schema/` | Shared types and checks for chart data and postflop data files. |
| `docs/` | Engine notes, benchmarks, the preflop source and rake decision, and the release plan. |

## Renaming the product

The name is set in one place, so a rename is a short list of edits. Change these:

1. `PRODUCT_NAME` (and, if the repository moves, `SOURCE_URL`) in `app/src/lib/brand.ts`. Every screen, the footer and the page header read from it. The tagline is `TAGLINE` in the same file. The logo is drawn in `app/src/shell/BrandMark.tsx` and again, with fixed colours, in `app/public/favicon.svg`.
2. The title and description in `app/index.html`. A page head cannot import code, so the name is written out there. A unit test (`app/tests/brand.test.ts`) fails if the title or description no longer contains `PRODUCT_NAME`.
3. The package names: `name` in `app/package.json` and `app/package-lock.json`.
4. This README, `NOTICE`, and the files in `docs/`.

Leave `STORAGE_PREFIX` alone unless you must change it. It starts every browser storage key (for example `opengto.progress.v1`). If it changes after a release, users lose their saved progress and settings, unless you add code that copies the old keys to the new ones first. A unit test pins the full list of keys.

## Licence and credits

GTO Libre is free software under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later). See [LICENSE](./LICENSE) for the full text. Any changes to the solver, including over a network, must be published under the same licence.

Built on, and thanks to:

- [`postflop-solver`](https://github.com/b-inary/postflop-solver) and [`wasm-postflop`](https://github.com/b-inary/wasm-postflop) by Wataru Inariba (AGPL-3.0-or-later), pinned at the commits listed in [NOTICE](./NOTICE).
- [`cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) by Morten Victor Nordbye (AGPL-3.0), used to compute the opening charts, through our public fork [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab) at commit [`ac48c9f`](https://github.com/foreign99/cfr-poker-lab/commit/ac48c9f).

Copyright (C) 2026 Open GTO Contributors.
