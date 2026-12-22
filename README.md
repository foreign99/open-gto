# GTO Libre

*Find the equilibrium. Take the edge.*

Try it: https://gtolibre.app

[![CI](https://github.com/foreign99/open-gto/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/foreign99/open-gto/actions/workflows/ci.yml)

A free poker study tool that runs in your browser. It is for people who know the rules of No-Limit Hold'em, play micro-stakes online or home games, and have never used a solver. A solver is a program that works out how often each action should be used in a spot. GTO Libre shows the results in plain words. (The repository and its storage keys still carry the earlier working name, Open GTO.)

> **Study tool notice:** GTO Libre is for study away from the table. Do not use it during live or online play. It has no hand importers, no tools that read your screen and no overlays, and none will be added.

> **Beta.** GTO Libre is open for testing while the solves are still running. Charts marked In review will change. Feedback and chart reports: https://discord.gg/E9R2HHGKnS

## Screenshots

<img alt="GTO Libre home page with the Beta badge. The headline reads Unlimited GTO practice, 100% free. Beside it a six-player poker table shows the share of hands raised from each seat (under the gun 18%, hijack 20%, cutoff 27%, button 42%, small blind 44%), next to a 13 by 13 chart of starting hands for the button, which raises 42% of hands." src="./docs/screenshots/home.webp" width="100%" />

| | |
| --- | --- |
| <img alt="Learn, First to act, for the cutoff at a six-player table with a 2.5 big blind raise: raise 26.8% and fold 73.2%, on a 13 by 13 grid with raises in red, folds in blue and white dots on the close decisions. A panel beside the grid explains ace jack offsuit." src="./docs/screenshots/opening-chart.webp" /> | <img alt="Learn, Facing a raise: the hijack facing a raise from under the gun. Three-bet 7.4%, call 1.9%, fold 90.7%, with each hand colored by its most played action and an In review note above the grid." src="./docs/screenshots/after-a-raise.webp" /> |
| Learn, First to act: an opening chart. Red is raise, blue is fold, and a white dot marks a close decision. | Learn, Facing a raise: three-bet, call and fold shares. The In review note means the numbers will change. |
| <img alt="Learn, Any situation: the big blind facing a four-bet to 25 big blinds from the button after its own three-bet. All-in 31.1%, call 15.1%, fold 53.8%. Hands the big blind almost never holds at this point are striped." src="./docs/screenshots/facing-a-four-bet.webp" /> | <img alt="Explore on a solved flop with the button raising and the big blind calling. The button bets a third of the pot with 66.9% of hands, three quarters of the pot with 8% and checks 25.1%, shown on the 13 by 13 grid and by hand type." src="./docs/screenshots/explore.webp" /> |
| Learn, Any situation: the big blind facing a four-bet. Striped hands are ones the big blind almost never holds here. | Explore: a solved flop on the same grid as Learn, with each bet size in its own color. |
| <img alt="Explore in a pot where the big blind re-raised the button: the river, after checks on the flop and turn. A note says the river was solved just now in the browser. The big blind bets a third of the pot 50%, three quarters 6.1% and checks 43.9%." src="./docs/screenshots/explore-river.webp" /> | <img alt="Hands: a six-player table with the button seat selected and a grid of all 52 cards to pick the two hole cards from." src="./docs/screenshots/hands.webp" /> |
| Explore in a three-bet pot: the river is solved in your browser when you reach it. | Hands: recording a hand you played. |

## What is in this release

This is a beta. The page header carries a Beta badge that opens the About page, where a section called "This is a beta" lists what is ready, what is in review and what is not ready yet. The menu has Learn, Practice, Explore and Hands. About and What's next are linked from the footer, and so is Feedback, which opens the Discord server. On a phone a short notice says the layout is still being worked on and is best seen on a larger screen.

| Screen | What it does |
| --- | --- |
| Learn | One page with three modes and a table size switch (six players or nine players) that stays the same when you change mode. The table is shown in every mode. **First to act**: which hands to raise when everyone before you has folded. Pick a seat and a raise size, read the 13 by 13 grid, and choose a hand for a short explanation. **Facing a raise**: fold, call or re-raise when someone raised before you, and when you raised and got re-raised. **Any situation**: choose each seat's action in turn and the next seat's chart appears, so you can follow one hand around the table. Each chart has a Strategy / EV switch: Strategy shows how often each action is used, EV shows what the best action is worth in big blinds. Charts open in the Simplified view, where each hand shows its most played action in one color; a switch above the grid changes to Mixed, which splits each hand by how often every action is used. The totals above the chart and the hand detail are exact in both views. Each chart also has a "Report this chart" button that makes a ready-to-paste note for the Discord server. |
| Start from the basics | Two short interactive lessons, "Seats" and "How to read a chart". About five minutes together. |
| Common spots | Eight situations after the flop that come up again and again, such as top pair on a dry board or a flush draw facing a bet. You pick an action, then see what the solve does. |
| Practice | A raise-or-fold drill on the opening charts, at either table size, and a drill on the charts after a raise (six players only). Each question shows the table with your seat and the seats that have folded. Sessions of about 20 hands, graded best, fine, rarely right or mistake, with a list of hands to review and accuracy per seat, kept apart for each table size. **Drill one spot**: every Learn chart has a "Drill this chart" link that deals hands from that one spot at a table showing each seat's stack and action. After each answer the action buttons show how often the solve takes each action and what it is worth against folding. Deal all hands, only close decisions, or the hands you missed; 20 right in a row marks the spot learned. |
| Explore | The solved flop library. Pick one of 35 heads-up pots (single-raised, three-bet and four-bet), type a flop or choose one from the solved list, and see the strategy on the same grid layout as Learn. Each bet size has its own color. Follow the hand to the turn and river; the river is solved in your browser when you reach it, in every kind of pot. If your exact flop is not in the library, the nearest solved flop is shown. A call or check the library does not store, because it is played less than 3% of the time, shows greyed out with a short note. |
| Hands | Record a hand you played on a table, card by card and bet by bet, then save it and replay it. Hands are saved in your browser. |
| About | How the answers are computed, what the model assumes, where it is weak, the engine benchmark, and the beta section. |
| What's next | The plan for the next releases. |

Included chart data (counts read from the data files in `app/src/data` and `app/public/library`):

- Opening charts for six-player tables (UTG, HJ, CO, BTN, SB) at three raise sizes (2, 2.5 and 3 big blinds): 15 charts. Opening charts for nine-player tables (UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB) at 2.5 big blinds: 8 charts. The small blind raises half a big blind more. The big blind has no opening chart.
- Response charts for six-player tables at 2.5 big blinds: 75 in the data file, of which 43 are shown: 15 for facing a raise (the big blind against a small blind raise included), 15 for facing a three-bet, 2 for facing a four-bet, 9 for facing an all-in four-bet and 2 for facing an all-in five-bet. The other 32 are held back and shown as not ready. Nine-player response charts are not available.
- The 43 response charts carry an "In review" note. They come from a 3,000-pass solve that averages calibration rounds 25 to 28, and that calibration has not met its stop rule yet. Read their shares as provisional.
- A flop library of 3,500 solves: 100 flops for each of 35 heads-up pots, from single-raised pots to four-bet pots. The library is installed into `app/public/library` and is not stored in git (see "Two inputs that are not in git").

The charts carry a "close" mark, a small dot, on hands where the two best actions are worth almost the same, and a note under each chart on how far to trust it.

Not included: tournament modes are not in the interface. Some code and data files for them remain in the repository, but nothing in the app reaches them. There are no accounts and no streak counters. Progress and saved hands are stored in your browser only.

## How the charts are calculated

> **Update, December 2026:** the six-player 2.5bb charts in the beta now come from the average of calibration rounds 25 to 28, run on a second set of sample flops. That calibration has not met its stop rule yet; a full write-up will replace this section when it does.

This is the short version. [`docs/how-the-charts-were-made.md`](./docs/how-the-charts-were-made.md) has the full account, with every number, the mistakes and the failed checks.

### What a chart is

An opening chart answers one question for one seat: with each of the 169 kinds of starting hand, how often should you raise when everyone before you has folded? The answer we look for is a strategy for every seat where no player can do better by changing only their own play. That is what "GTO" (game theory optimal) means.

### How a solver finds it

Nobody can work this out by hand, because the best play for one seat depends on what every other seat does. A solver is a program that plays the game against itself. On each pass it looks at every decision, measures how much better each other action would have done, and shifts its play a little toward the actions that would have done better. After thousands of passes the strategy stops moving. The final solves behind these charts ran 10,000 passes, and 3,000 for the six-player 2.5 big blind charts, which are still in review.

### The shortcut after the flop

Solving all four betting rounds for six players is far more than one computer can do. So the solve covers the betting before the flop exactly, with a few fixed bet sizes, and uses an estimate for everything after the flop.

The estimate works like this. Every hand has some chance of winning if the rest of the cards were dealt with no more betting. In real play a hand rarely collects exactly that share of the pot. A hand that has to act first usually collects less, and a hand that acts last usually collects more. In our first round of measuring, the big blind's hands kept about 68% of their share after calling a button raise, and the button's hands kept about 108%.

We measure those numbers ourselves. A second solver, built for play after the flop, solves 20 sample flops for each common match-up, such as "the button raised and the big blind called". From those solves we read how much each hand really keeps.

### Why it runs in rounds

The two parts depend on each other. Which hands a seat raises changes what happens on the flop, and what happens on the flop changes which hands are worth raising. So the work goes in rounds: solve before the flop, measure the flops with the hands that solve chose, feed the new numbers back in, and solve again.

At first the answers swung back and forth from round to round. To stop that, each round's new numbers are blended half and half with the previous round's. A chart is finished when every seat's share of hands raised moves less than 1 percentage point from one round to the next.

### How much computing it took

| Charts | Work |
| --- | --- |
| Six-player opening charts | 22 rounds and 3,518 flop solves, about 118 hours of machine time. Some ran on one home PC and most on up to 20 free GitHub machines at once. |
| Six-player 2.5 big blind charts and the charts after a raise | A later solve that also measures pots where a raise was re-raised and called. With those measured, most seats raise fewer hands: under the gun went from 22% of hands to 18%. |
| Nine-player opening charts | Another 2,160 flop solves. Only the first three seats (UTG, UTG+1, UTG+2) were measured at nine players. The five later seats reuse numbers from the six-player solve, and their notes say so. |

### The flop library in Explore

Explore uses a different kind of solve. With only two players left, one flop can be solved in full: every hand, through the turn and the river. Each solve starts from the hands our own six-player solve gives the two players, and allows a few bet sizes. In single-raised pots: a third or three quarters of the pot on the flop, two thirds on the turn, three quarters on the river. In three-bet pots: a quarter or two thirds on the flop, two thirds on the turn, three quarters on the river. In four-bet pots: a third on the flop, half on the turn, then all-in. The library keeps the flop and turn strategy; the river is solved again in the browser when you reach it. Actions used less than 3% of the time are merged into the nearest kept one, and a call or check removed that way shows greyed out. The app shows these results as they were solved, or the nearest solved flop when yours is not in the library.

### How far to trust them

- The charts come from a simplified game: a few fixed bet sizes, the small blind cannot just call, at most three players see a flop, and the card room takes 5% of the pot up to 3 big blinds.
- Play after the flop is estimated from 20 sample flops, so hands at the edge of a range carry some error. Hands where the two best actions are within 0.05 big blinds of each other are marked "close". Either choice with a close hand costs very little.
- The solve assumes everyone at the table plays the same balanced strategy. Real opponents do not.
- Running a solve twice gives the same chart, and a solve twice as long changes almost nothing. How wide each seat opens is accurate to about one percent of hands.
- The charts have not been compared with charts from commercial solvers or training sites, and no professional player has checked them. The solver scripts were written and the results reviewed with AI coding assistants. Use the charts to study, not as a guarantee of the best play.

## Where the charts come from

The charts are computed on the owner's computer and on GitHub-hosted machines with an open-source engine: [`cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) by Morten Victor Nordbye (AGPL-3.0). No vendors, and no bought or copied charts.

- **Six-player charts.** They were solved with the public fork [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab) at commit [`ac48c9f`](https://github.com/foreign99/cfr-poker-lab/commit/ac48c9f). The 2.5 big blind charts and the charts after a raise come from a later solve at commit [`4786016`](https://github.com/foreign99/cfr-poker-lab/commit/4786016) (branch `r04-prep`) that also measures three-bet pots. The solver code is not copied into this repository. The chart file keeps the solver's record of how it was made (tables, estimator, iterations, hashes). `npm run convert:solver` turns a solver export into the app's chart file and checks it (see below).
- **Nine-player charts.** They were solved with the same fork at commit [`8b4ff34`](https://github.com/foreign99/cfr-poker-lab/commit/8b4ff34) (branch `nine-seats`).

More detail is in [`docs/preflop-source-and-rake.md`](./docs/preflop-source-and-rake.md).

### Updating the charts from a solver export

```bash
cd app
npm run convert:solver -- --in <export.json> --out src/data/preflop/cash-6max-100bb.json --sha256 <hash of the export>
npm run validate:ranges
```

The step checks the export file's hash, keeps every frequency as the solver wrote it, keeps the provenance, refuses local file paths and cut-off text, and runs the same validator as `validate:ranges`.

## The two engines

GTO Libre uses two open-source solvers, one for each half of the game.

### After the flop: `postflop-solver`

[`postflop-solver`](https://github.com/b-inary/postflop-solver) by Wataru Inariba is a Rust solver for two players from the flop to the river. Its companion [`wasm-postflop`](https://github.com/b-inary/wasm-postflop) compiles it to WebAssembly so it can run inside a browser tab. The author suspended work on both in October 2023 to build a commercial solver, and the last public commits are from that month.

GTO Libre picks up from there. Both projects are forked ([`foreign99/postflop-solver`](https://github.com/foreign99/postflop-solver), [`foreign99/wasm-postflop`](https://github.com/foreign99/wasm-postflop)) and pinned at their last commits, and this repository builds on them:

- `solver-wasm/` builds the engine for today's browsers on a current Rust toolchain, in a single-threaded version that runs anywhere and a multi-threaded one for browsers that allow it.
- `batch/` is a command line tool that solves flops ahead of time on a desktop and writes the library files Explore reads.

The same engine also solves the sample flops that feed the preflop charts. Changes to the engine will be published in the forks under the same license.

In the app, flops and turns in Explore come from the solved library, and rivers are solved in the browser tab. Measured on the production build in Chromium on a 16-core Windows desktop on 7 December 2026 (button against big blind, single-raised pot, bets of 33%, 66% and 125% of the pot):

| Street | Build | Time | Memory | Exploitability |
| --- | --- | --- | --- | --- |
| River | one thread | 0.03 s | 0.2 MB | 0.235% of the pot |
| River | 8 threads | 0.04 s | 0.2 MB | 0.235% of the pot |
| Turn | 8 threads | 1.77 s | 32.5 MB | 0.464% of the pot |

Laptop and phone timings are not measured yet. The full table is in [`docs/benchmarks.md`](./docs/benchmarks.md). The site is static files only: no server runs a solve and no account exists.

### Before the flop: `cfr-poker-lab`

[`cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) by Morten Victor Nordbye solves the betting before the flop for a full table. It is a recent project and its code is not copied into this repository: only its output, the chart files, is here. Our public fork, [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab), adds what the charts needed: rake, the measuring rounds described above, pots where a raise was re-raised, a patch for nine seats, and a workflow that spreads a round of solves over many GitHub machines.

## What comes next

This is a beta. The project will keep changing, and the work already planned is:

- Publish the charts that are held back, once they pass review.
- Measure re-raised pots for the 2 and 3 big blind charts and for nine-player tables, the way the 2.5 big blind charts already are.
- Add seven more lessons after the first two, and common spots for continuation bets and three-bet pots.
- Add an optional sign-in that keeps your saved hands in your own Google Drive, and a way to check the river of a saved hand against a solve.
- Grow the flop library past its 3,500 solves, starting with 300 flops for each pot where the big blind called or re-raised, and later let a desktop browser solve one exact spot with your own bet sizes.
- Compare the charts with published ranges when a verified free source is available.
- Keep developing the two postflop engine forks, since work on their upstream is suspended.

Chart data will be replaced as the solves improve, so hands marked "close" can change from one update to the next. Chart reports and feedback are welcome on [Discord](https://discord.gg/E9R2HHGKnS). Bug reports about the code are welcome as GitHub issues.

## Run it

You need Node.js 22 or later. All commands run from `app/`.

```bash
cd app
npm install
npm run dev          # validates the chart data and the lesson content, then starts the dev server
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint over the app, tests, scripts and the shared schema. |
| `npm run typecheck` | TypeScript, no output files. |
| `npm test` | Unit tests (Vitest). |
| `npm run test:e2e` | Browser tests (Playwright). Locally use the Edge that is already installed: `PW_CHANNEL=msedge npm run test:e2e` (in PowerShell: `$env:PW_CHANNEL='msedge'; npm run test:e2e`). On a build server, run `npx playwright install --with-deps chromium` first. |
| `npm run validate:ranges` | Checks every chart file against the schema. Runs before `dev` and `build`. |
| `npm run validate:content` | Checks the lesson and notes text. Runs before `dev`. `validate:content:release` checks only what is marked ready and runs before `build`. |
| `npm run check:library` | Checks the flop library in `app/public/library`. Runs before `build`. |
| `npm run convert:vs-raise` | Converts a solver export into the charts after a raise and their status file. |
| `npm run preview` | Serves the production build. |
| `npm run convert:solver` | Converts a solver export file into the app's chart data and validates it (see "Where the charts come from"). |
| `npm run build` | Typecheck, validate the charts, then a production build. |

### Two inputs that are not in git

Without them the build or the solver and Explore screens will fail. Both are ignored by git.

- `app/src/wasm/pkg`: the solver compiled to WebAssembly. Build it with `npm run build:wasm`. It needs [`rustup`](https://rustup.rs) (the pinned nightly toolchain in `solver-wasm/rust-toolchain.toml` installs itself) and [`wasm-pack`](https://rustwasm.github.io/wasm-pack/).
- `app/public/library`: the solved flop library Explore reads. Install it with `node scripts/install-library.mjs --from <library folder>` from `app`. The build checks it with `npm run check:library`.

The old `app/public/chunks` folder is no longer used. If a copy is still on your disk, the build leaves it out of `dist`.

## Repository layout

The `main` branch started as one commit per release. The commit-by-commit record of the work before the first beta is on the [`dev-history`](https://github.com/foreign99/open-gto/commits/dev-history) branch, which is kept for reading and is not merged.

| Path | What is in it |
| --- | --- |
| `app/` | The web app (Vite, React, TypeScript, Tailwind). Screens are in `app/src/screens`, shared parts in `app/src/components`, logic in `app/src/lib`, unit tests in `app/tests`, browser tests in `app/e2e`. |
| `solver-wasm/` | The Rust code that builds the solver for the browser, on `postflop-solver`. |
| `batch/` | A command line tool that solves postflop spots ahead of time and writes the data files Explore loads. |
| `schema/` | Shared types and checks for chart data and postflop data files. |
| `docs/` | Engine notes, benchmarks, how the charts were made, the preflop source and rake decision, and the screenshots above. |

## Renaming the product

The name is set in one place, so a rename is a short list of edits. Change these:

1. `PRODUCT_NAME` (and, if the repository moves, `SOURCE_URL`) in `app/src/lib/brand.ts`. Every screen, the footer and the page header read from it. The tagline is `TAGLINE` in the same file. The logo is drawn in `app/src/shell/BrandMark.tsx` and again, with fixed colors, in `app/public/favicon.svg`.
2. The title and description in `app/index.html`. A page head cannot import code, so the name is written out there. A unit test (`app/tests/brand.test.ts`) fails if the title or description no longer contains `PRODUCT_NAME`.
3. The package names: `name` in `app/package.json` and `app/package-lock.json`.
4. This README, `NOTICE`, and the files in `docs/`.

Leave `STORAGE_PREFIX` alone unless you must change it. It starts every browser storage key (for example `opengto.progress.v1`). If it changes after a release, users lose their saved progress and settings, unless you add code that copies the old keys to the new ones first. A unit test pins the full list of keys.

## License and credits

GTO Libre is free software under the **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later). See [LICENSE](./LICENSE) for the full text. Any changes to the solver, including over a network, must be published under the same license.

Built on, and thanks to:

- [`postflop-solver`](https://github.com/b-inary/postflop-solver) and [`wasm-postflop`](https://github.com/b-inary/wasm-postflop) by Wataru Inariba (AGPL-3.0-or-later), pinned at the commits listed in [NOTICE](./NOTICE).
- [`cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) by Morten Victor Nordbye (AGPL-3.0), used to compute the opening charts, through our public fork [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab) at commit [`ac48c9f`](https://github.com/foreign99/cfr-poker-lab/commit/ac48c9f).

Copyright (C) 2026 Open GTO Contributors.
