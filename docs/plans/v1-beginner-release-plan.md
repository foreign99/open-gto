# GTO Libre (formerly Open GTO) v1 beginner release plan (swarm handoff)

Agreed with the owner on 7 December 2026 after a design interview. Baseline: branch `main` at the commit "feat(ui): nordic theme, 14px grid, home, guide".

**Status when work paused (evening of 7 December 2026, to save usage).** Everything below is local; nothing is pushed.

- **Integration branch `v1/beginner-release`** (worktree `C:\Projects\sandbox\open-gto-wt\int`): 29 commits ahead of `main`, clean, gate green: lint 0 errors with no rule overrides, typecheck clean, 218 unit tests, build passes. Merged: G00, B01, B10, B11, B12, B13 (with the Opus review fixes, B13b), B15, B16.
- **Stopped mid-task, saved as unreviewed snapshots on their own branches, not merged:**
  - `v1/B20` (commit `f9316ff`): the phone, consistency and accessibility pass. 24 files changed. Lint, typecheck, tests and build have not been run on it.
  - `v1/B21` (commit `43bc1c0`): the Playwright suite. New `app/e2e/` and config. One file was mid-rewrite when stopped and may be truncated.
  - To resume either: continue from the snapshot in its worktree (`C:\Projects\sandbox\open-gto-wt\B20` or `B21`) with the brief in section 6, or discard the snapshot and rerun the brief.
- **Solver track** (`C:\Projects\sandbox\preflop-trial`):
  - A1 is done. Report: `results\REPORT.md`. Verdict: the engine works, but its simple "flat" mode is not publishable (it never opens suited connectors, borderline hands move with iteration count, raise size barely matters). Calibration (A4) is therefore required before any chart is published.
  - A2 was stopped part-way. Done and committed on branch `open-gto-rake` in the clone: rake settings for the six-player engine (`5446124`), rake passed to postflop solves (`4aadb38`), a Windows build fix for the native solver (`1228a8e`), calibration logging (`6b0cc02`). A built `scripts\postflop-engine.exe` and raked flat results under `results\rake-flat\` exist. Not done: verification of those commits, the convergence study, the calibration time estimate, the patches folder and `results\A2-REPORT.md`. None of the A2 work has been reviewed.
  - No real chart exists yet. The app still ships placeholder charts, and a production build refuses to drill on them.
- **Still to do after resuming:** finish A2, then A4 (calibration; hours of desktop time, at a time the owner picks), A3, A5; finish B20 and B21; B22 (copy sweep and README); A6; the final gate in section 7 including owner sign-off on the charts.
- **Open with the owner:** when to run the calibration; whether three raise sizes are worth showing if calibrated charts still barely differ between them; the logo (a slot is ready in `app/src/shell/BrandMark.tsx`).

**How to use this document**

- The **orchestrator** reads sections 1 to 5, runs the waves in order, and merges.
- Each **worker** reads section 2 (decisions), section 3 (shared rules) and its own brief in section 6. Those three parts are everything a worker needs.

---

## 1. Outcome

A first release that a poker beginner can use end to end for one format:

| Mode | What ships |
|---|---|
| Landing | First visit only. Mockup layout, beginner wording, one main button: "Start practising". |
| Learn | Opening charts for 6-max 100bb cash: five seats, three raise sizes, a short "why" per chart and per hand, a "how was this computed" link. |
| Practise | A raise-or-fold drill on those charts with three grades and a review list. |
| Explore | The existing postflop explorer, labelled as a preview. |
| About the solver | All engineering detail, assumptions, limits and checks. |

Done means: every task reports `PASS`, the final gate in section 7 passes, and the owner has signed off the charts.

---

## 2. Decisions (settled; do not re-litigate)

**Changed by the owner on 8 December 2026.** These replace the matching lines below, which are kept as the record of what was first agreed.

- **Name and logo.** The product is GTO Libre, with the tagline "Find the equilibrium. Take the edge." The logo (five ivory squares and a champagne four-point spark, with the name in mono capitals) is drawn in `app/src/shell/BrandMark.tsx` from the owner's image. The repository name, the package name and the `opengto` storage prefix are unchanged.
- **Table sizes.** The interface offers six-player and nine-player tables in Learn, Practise and on the landing page. The release does not ship without solved nine-player charts. Nine-player seats: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB (the BB has no opening chart). Whether the pinned engine can solve nine seats is open and belongs to the solver track.
- **Theme and type.** Graphite & Champagne (sample B of the three samples judged on 7 and 8 December): warm dark, two tones, champagne accent `#D6BC8B`. IBM Plex Sans for text and IBM Plex Mono for hand labels and numbers. The "sometimes" state is a half-tone cell with a marked corner. Tokens are in `app/src/styles/index.css`.
- **Layout.** Pages use the full width of the window (up to 120rem). The table is drawn as a table at every width, for six or nine seats, and is the seat picker. Playing cards are ivory with a four-colour deck. On very wide screens the hand detail sits beside the chart instead of opening as a dialog.
- **Landing page.** The hero is the headline beside a live table: pick a table size and a seat and that seat's chart appears. The oversized wordmark footer is replaced by the logo, name and tagline.
- **Why text.** Nine-player tables add hand-written paragraphs for UTG, UTG+1, UTG+2, LJ and HJ. The owner has not yet reviewed their wording against real nine-player charts.

**Product**

- Audience: beginners who know the rules of No-Limit Hold'em, play micro-stakes online or home games, and have never opened a solver. Every term such as "OOP", "SRP", "3-bet pot", "RFI" or "exploitability" is explained in place or removed from the main screens.
- Free forever, AGPL-3.0 (the engine is AGPL; never write "MIT").
- Three modes: Learn, Practise, Explore. Designed for phones first.
- Removed from the interface for this release (code and data formats stay): 9-max (reversed on 8 December, see above), tournaments, the "facing open" and "facing 3-bet" charts, the engine benchmark screen (it moves under About).

**Charts**

- Format: 6-max, 100bb cash, opening the pot when everyone before has folded.
- Seats: UTG, HJ, CO, BTN, SB. The BB has no opening chart.
- Raise sizes: 2, 2.5 and 3 big blinds for UTG to BTN. Default 2.5. The SB raises half a big blind more (2.5, 3, 3.5).
- SB is raise or fold (no limping). The solver is run with SB limping switched off.
- Rake: online profile, 5% capped at 3 big blinds, taken only when a flop is seen.
- Display: each hand is "always", "sometimes" or "never" by default; exact percentages one tap away. The three states must be distinguishable without colour (for example solid, split, empty).
- Each chart shows a "how was this computed" link to About.

**Where ranges come from**

- Our own solves on the owner's desktop. No vendors, no paid engines, no copied charts.
- Engine: `mortennordbye/cfr-poker-lab` (AGPL-3.0), commit `9477fde18f95bda2115c33ac51a279de1a2a2e7f`, its `engines/sixmax-preflop`. Run it as it is first; port to Rust only later if needed.
- A chart is publishable when it passes: (1) no seat can gain more than a small bound by deviating, measured inside the model; (2) the same answer across repeated runs and iteration counts; (3) agreement with a known two-player result when the game is reduced to two players; (4) postflop values spot-checked against real postflop solves; plus (5) a warning-light comparison of each seat's opening percentage with commonly published ballpark figures (roughly UTG 15 to 18%, HJ about 20%, CO high 20s, BTN in the 40s). Check 5 is a prompt to investigate, never a target to tune toward.
- If some charts fail, publish the subset that passes and hold the rest. A placeholder chart never appears in Learn or in a drill.
- The owner looks at all charts and check results before any chart is marked as real.

**Drill**

- Opening decisions only: "You are in the cutoff with K♠T♦, folded to you. Raise or fold?"
- Three grades by how often the solver raises the hand: best (the more frequent action), fine (the other action when it is used at least about 25% of the time), mistake (an action used under about 5%; between 5% and 25% counts as "rarely right").
- Sessions of about 20 hands. Borderline hands are dealt more often than obvious ones. Missed hands come back later in the session.
- Progress: accuracy per seat and a "hands to review" list. No streak counters. Stored in the browser only. No accounts.
- No "EV loss": the data has frequencies, not values.

**Design**

- One theme: Obsidian & Ice, dark. Colours live in swappable tokens in one file.
  - Background `#0B0F14`, surface `#111722`, raised surface `#18212D`, text `#F1F5F9`, muted text `#94A3B8`, accent `#38BDF8`, accent text `#0B0F14`, border `#1E293B`, strong border `#334155`.
  - Do not use `#64748B` for small text on dark surfaces (it fails contrast); the faintest text token must reach 4.5:1 on every surface it sits on.
- Keep the existing action colour scale (teal for passive through apricot to red for aggressive, `--action-*` tokens in `app/src/styles/index.css`), adjusted only if contrast on the new surfaces requires it.
- Type: Inter for headings, navigation, buttons and body. JetBrains Mono only for hand labels and numbers. Nothing below 12px. Fonts are already bundled through `@fontsource`; no external font requests.
- Logo: the owner is finalising it. Build a single `BrandMark` slot that renders a plain "Open GTO" wordmark for now.
- Landing page: the layout of the mockup at `C:\Users\Foreign Kicks\Downloads\open_gto_brand_placement_studio.html` (headline beside a live chart, ruled four-cell grid, oversized wordmark footer). No ticker. The four cells become Learn, Practise, Explore and "How the answers are computed". Do not reuse the mockup's wording: it claims things that are untrue (MIT, 9-max, EV scoring, version numbers).
- Shown on the first visit only; afterwards the app opens in the mode used last, and the brand mark links back to the landing page. On phones, Learn, Practise and Explore sit in a bar at the bottom.

**Copy**

- Plain and specific. No stock AI phrasing ("unlock", "seamless", "dive in", "elevate", "empower", "game-changer", "it's not just X, it's Y").
- No em dashes, en dashes used as dashes, or double hyphens anywhere in user-facing text. Use a comma, colon, full stop or parentheses.
- "Why" text: one hand-written paragraph per seat (five in total) plus one templated line per hand built from seat, hand type and how often the solver raises it. Example: "K♠T♦ is a sometimes-raise from the cutoff: three players are still to act." No AI at runtime.

**Process**

- Sonnet workers, Opus reviews, everything on a local branch. Nothing is pushed or deployed without the owner's say. There is no domain yet; the release ends at "merged and ready".

---

## 3. Shared rules for every worker

**Environment**

- Repo: `C:\Projects\repos\open-gto`. The web app is in `app/` (Vite 6, React 19, TypeScript, Tailwind v4, Vitest). Shared types are in `schema/`. Run npm commands from `app/`.
- App workers: work in your own git worktree under `C:\Projects\sandbox\open-gto-wt\<task-id>` on branch `v1/<task-id>`, created from the integration branch `v1/beginner-release`.
- Two build inputs are gitignored and missing from a fresh worktree. Copy them from the main checkout before running the app or the build:
  - `C:\Projects\repos\open-gto\app\src\wasm\pkg` to `<worktree>\app\src\wasm\pkg`
  - `C:\Projects\repos\open-gto\app\public\chunks` to `<worktree>\app\public\chunks`
- Solver workers (Track A) work only in `C:\Projects\sandbox\preflop-trial` and do not touch the repo until task A6.
- Windows: Vitest 4 fails every suite with "Cannot read properties of undefined (reading 'config')" when the working directory has a lowercase drive letter. If you see that, run tests from PowerShell after `Set-Location 'C:\...'`.
- Workspace standard: `C:\Projects\.agents\rules\dev-standards.md` (small functions, accessibility, self-review of your diff, Conventional Commits).

**File ownership**

- Edit only the files listed under **Owns** in your brief, plus new files you create.
- If you need a change elsewhere, do not make it. Finish what you can and report `BLOCKED` with the exact change needed.

**Verification gate (app workers)**

```bash
cd app
npm run lint            # exists after G00
npm run typecheck
npm test
npm run build           # also runs validate:ranges
```

**Commits**

- Conventional Commits, subject at most 50 characters. No AI attribution or Co-Authored-By trailers.
- Commit on your branch. Do not push, do not merge, do not touch `main`.

**Report format** (final message, nothing else)

```
TASK: <id>
STATUS: PASS | ISSUES | BLOCKED
COMMITS: <sha> <subject> (one per line)
VERIFY: results of each gate command, plus the checks in your brief
CHANGED: files touched
NOT DONE: anything skipped, with reason
NOTES: decisions made, risks, follow-ups for other tasks
```

**Escalation:** if the same root cause defeats two attempts, stop and report `BLOCKED` with what you tried.

---

## 4. Wave plan

Two tracks run in parallel. Track A produces chart data; Track B builds the app against placeholder data in the same format. They meet at the chart data contract in section 5.

| Wave | Task | Title | Track | Size |
|---|---|---|---|---|
| 0 | G00 | Tooling baseline: lint, CI, test deps | B | S |
| 0 | A1 | Solver trial run, as the engine is | A | M |
| 1 | B01 | Foundation: data contract, theme tokens, app shell, routes | B | L |
| 1 | A2 | Add rake to the engine; regenerate charts | A | M |
| 2 | B10 | Landing page | B | M |
| 2 | B11 | Learn screen | B | L |
| 2 | B12 | "Why" text module | B | M |
| 2 | B13 | Drill logic and Practise screen | B | L |
| 2 | B15 | Explore: preview label, legend, restyle | B | M |
| 2 | B16 | About the solver, Quick Guide, footer | B | M |
| 2 | A3 | Trust checks 2 and 3 | A | M |
| 2 | A4 | Calibration run (unattended compute; owner picks the time) | A | M |
| 3 | B20 | Phone-first and accessibility pass | B | M |
| 3 | B21 | Playwright smoke suite | B | M |
| 3 | B22 | Copy sweep and README | B | S |
| 3 | A5 | Opus review of the solver work and results | A | n/a |
| 4 | A6 | Bring solver, export script and charts into the repo | A+B | M |
| 4 | Gate | Owner sign-off, whole-diff Opus review, final checks | all | n/a |

Worker model: Sonnet. Opus reviews: A5, B13 (grading logic), and the whole diff at the gate.

### File ownership (app)

| File | W0 | W1 | W2 | W3 |
|---|---|---|---|---|
| `app/package.json`, lockfile, `app/eslint.config.js`, `.github/**` | G00 | n/a | n/a | B21 |
| `schema/preflop.types.ts`, `schema/validate-preflop.ts`, `app/scripts/*.mjs`, `app/src/data/preflop/*.json` | n/a | B01 | n/a | n/a (A6 in W4) |
| `app/src/styles/index.css` | n/a | B01 | n/a | B20 |
| `app/src/App.tsx`, `app/src/shell/**`, `app/src/lib/storage.ts`, `app/src/components/Header.tsx` | n/a | B01 | n/a | B20 |
| `app/src/screens/LandingScreen.tsx`, `app/src/components/LandingGate.tsx` | n/a | B01 (stub) | B10 | B22 (copy) |
| `app/src/screens/LearnScreen.tsx`, `app/src/components/PreflopScreen.tsx`, `PreflopMatrix.tsx`, `HandDetailSheet.tsx`, `SeatSelector.tsx`, `app/src/lib/preflop.ts` | n/a | B01 (stub) | B11 | B20 |
| `app/src/lib/explain.ts`, its tests | n/a | B01 (signature stub) | B12 | B22 |
| `app/src/screens/PractiseScreen.tsx`, `app/src/components/drill/**`, `app/src/lib/drill.ts`, `app/src/lib/progress.ts` | n/a | B01 (stub) | B13 | B20 |
| `app/src/screens/ExploreScreen.tsx`, `app/src/components/PostflopScreen.tsx`, `PostflopMatrix.tsx`, `HandGroupsPanel.tsx`, `ComboInspector.tsx`, `RunoutPicker.tsx`, `app/src/lib/postflop.ts` | n/a | B01 (stub) | B15 | B20 |
| `app/src/screens/AboutScreen.tsx`, `app/src/components/SolverSpikeScreen.tsx`, `QuickGuideDrawer.tsx`, `Footer.tsx` | n/a | B01 (stub) | B16 | B22 |
| `README.md`, `docs/**` | n/a | n/a | n/a | B22 |
| `app/e2e/**`, `app/playwright.config.ts` | n/a | n/a | n/a | B21 |

---

## 5. The chart data contract (owned by B01, consumed by everyone)

`PreflopDataset` moves to `schemaVersion: 3`:

- `PreflopChart` gains `openSizeBb: number` (the table raise size: 2, 2.5 or 3; the SB chart for table size 2.5 records `openSizeBb: 2.5` and `raiseLabel: "Raise to 3bb"`).
- `RangeSourceMetadata.status` becomes `'dev-placeholder' | 'solved'`, and gains optional `provenance`: `{ engine: string; engineCommit: string; params: Record<string, unknown>; iterations: number; exploitabilityPctPot: number; realization: 'flat' | 'calibrated'; rake: { percentage: number; capBb: number } | null; solvedAt: string; checks: { name: string; passed: boolean; detail: string }[] }`.
- One dataset file for the release: `app/src/data/preflop/cash-6max-100bb.json` with 15 charts (5 seats by 3 sizes), ids of the form `cash-100bb-6max-<seat>-open-<size>` with the size written as `2`, `2.5` or `3`.
- `hands` keeps `{ raise, call, fold }` as percentages summing to 100 (plus optional `allin`, folded into `raise` for display when under 0.5).
- Until Track A delivers, the file holds placeholder charts with `isDevPlaceholder: true`. The app must render a clear banner on any placeholder chart and must refuse to start a drill on placeholder data in a production build (allowed in dev with the banner). This is what lets Track B proceed without waiting.

---

## 5b. The foundation as built (Wave 2 and later workers: read this)

Wave 0 and B01 are merged into `v1/beginner-release` (head `9e2f0e1` when this was written). What exists:

**Rules that keep parallel work mergeable**

- Do not edit `app/src/styles/index.css`, `app/eslint.config.js`, `app/src/lib/charts.ts`, `app/src/shell/**`, `app/src/App.tsx` or `app/src/lib/storage.ts` in Wave 2. If your screen needs its own classes or tokens, create `app/src/styles/<your-screen>.css` and import it from your screen component; prefix its custom properties with your screen name.
- `app/eslint.config.js` has one block per file that switches off some accessibility rules, each tagged with the owning task. Make your files pass with those rules on: delete your block locally to check, fix the code, then restore the file before committing. The orchestrator removes the blocks after merging.
- Each screen component renders its own `<main>`; the shell does not.
- Everything is fixed to cash, 6-max, 100bb. No 9-max or tournament wording in the interface.

**Theme tokens** (`app/src/styles/index.css`, dark only)

- Surfaces: `--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--bg-raised`. Borders: `--border-soft`, `--border-hairline`, `--border-strong`. Text: `--ink-primary`, `--ink-muted`, `--ink-faint` (the faintest text allowed). Accent: `--brand-primary`, `--brand-hover`, `--brand-soft`, `--brand-ink` (text on the accent), `--focus-ring`. Notices: `--warn-bg`, `--warn-border`, `--warn-ink`.
- Chart: `--matrix-tray`, `--matrix-tray-border`, `--matrix-oor-bg`, `--matrix-oor-ink`; actions `--action-fold`, `--action-call`, `--action-raise-small`, `--action-raise-mid`, `--action-raise-big`, `--action-raise-over`, each with a paired `-ink`. The raise colour for opening charts is `--action-raise-mid`.
- Classes: `.focus-ring`, `.font-mono-num` (JetBrains Mono, tabular numbers), `.cell-text-shadow`.
- Use tokens through Tailwind arbitrary values (`bg-[var(--bg-surface)]`). Do not use literal Tailwind colour classes (`bg-white`, `text-slate-600`) or hex values in components. `app/tests/contrast.test.ts` checks token pairs.

**Shared modules** (import, do not copy)

- `lib/charts.ts`: `OpenState`, `classifyOpen(raisePct)`, `raiseFrequency(freq)`, `findOpenChart(dataset, seat, openSizeBb)`, `listOpenSizes(dataset, seat)`, `isPlaceholderDataset(dataset)`, `canDrillOn(dataset, isProduction?)`, `loadOpeningDataset()`.
- `lib/open-state-style.ts`: `OPEN_STATE_LABEL`, `openStateStyle(state)` returning `{ style, className }` for an always, sometimes or never cell. Use it wherever a three-state cell is drawn so all screens match. B11 owns this file and may refine the look.
- `lib/explain.ts`: `explainSeat(seat)`, `explainHand({ seat, hand, raisePct, openSizeBb })`. Placeholder text until B12 lands; call them anyway.
- `lib/drill.ts`: `OpenAnswer`, `Grade`, `gradeAnswer(raisePct, answer)`. `lib/progress.ts`: `Progress`, `AnswerRecord`, `ReviewEntry`, `bucketKey`, `applyAnswer`, `loadProgress`, `recordAnswer`, `resetProgress`. B13 owns both.
- `lib/postflop-verification.ts`: `PostflopSpotVerification`, `loadPostflopVerification()`. A stub returning an empty list; B15 implements it, B16 displays it.
- `shell/routes.ts`: `RoutePath`, `routeHref(path)` (for `href`), `navigate(path)`. `shell/PlaceholderBanner.tsx`: `<PlaceholderBanner dataset={...} />`. `shell/useOpeningDataset.ts`: `useOpeningDataset()` returns the dataset or null while loading.
- Data: `app/src/data/preflop/cash-6max-100bb.json` holds 15 placeholder opening charts (ids `cash-100bb-6max-<seat>-open-<2|2.5|3>`) plus older facing-open and facing-3bet placeholders that the interface no longer shows.

**Known rough edges left for Wave 2**

- The old screens (`PreflopScreen`, `PostflopScreen`, `QuickGuideDrawer`, `SolverSpikeScreen` and their children) still use light-theme literal colours and some text under 12px.
- "9-max" still appears as text in `SeatSelector` and in seat labels from `lib/preflop.ts` (B11).
- `Footer` is not rendered by the shell yet, and `SolverSpikeScreen` renders its own `<main>` inside About's (B16).
- `LandingGate.tsx` is unused (B10 deletes it).

---

## 6. Task briefs

### G00: Tooling baseline

**Goal:** give every later worker a lint command and a CI pipeline, with a clean audit.

**Owns:** `app/package.json`, `app/package-lock.json`, `app/eslint.config.js` (new), `.github/workflows/ci.yml` (new), `.github/dependabot.yml` (new).

**Steps**

1. ESLint 9 flat config with `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`; script `"lint": "eslint src tests ../schema"`. Fix mechanical violations only; where a rule flags a real gap in a file you do not own, disable it for that file with a comment naming the later task that should fix it. No behaviour changes.
2. Bump `vitest` to `>=4.1.11` and confirm `npm audit` is clean. If the bump forces a Vite major, stop and report.
3. CI on push and pull request: Node LTS, `npm ci` in `app/`, lint, typecheck, test, `validate:ranges`, `npm audit --omit=dev --audit-level=high`. The production build needs the gitignored WASM package; find out whether `typecheck` and `build` work without `app/src/wasm/pkg` and, if they do not, leave the build out of CI and say so in NOTES with what would be needed.
4. Dependabot: weekly npm updates for `app/`, grouped minor and patch.

**Acceptance:** `npm run lint` exits 0; existing tests pass; `npm audit` shows no high or critical advisories.

---

### A1: Solver trial run

**Goal:** find out, cheaply, whether `cfr-poker-lab` produces opening charts good enough to build on. No changes to the engine and none to the repo.

**Works in:** `C:\Projects\sandbox\preflop-trial` only.

**Steps**

1. `git clone https://github.com/mortennordbye/cfr-poker-lab` into `C:\Projects\sandbox\preflop-trial\cfr-poker-lab` and check out commit `9477fde18f95bda2115c33ac51a279de1a2a2e7f`. Read `engines/sixmax-preflop/README.md`, `CONTRACT.md` and `engines/sixmax-preflop/index.js` before running anything. Run `node engines/sixmax-preflop/test.js` and report the result.
2. Write `C:\Projects\sandbox\preflop-trial\export-open-charts.mjs` (outside the clone) that calls the engine for cash 100bb: `stack: 100`, `ante: 0`, `sbLimp: false`, `realization: 'flat'`, and for each table size `open` in 2, 2.5, 3 with `sbOpen` = `open + 0.5`. Leave every other parameter at its default and record all resolved parameters.
3. For each solve, read the opening decision of each seat when everyone before has folded (node ids are action paths: UTG at `root`, HJ at `F`, CO at `F-F`, BTN at `F-F-F`, SB at `F-F-F-F`) and extract, per hand class (169), the frequency of open, all-in and fold. Report all-in separately; if it is under 0.5% for a hand, fold it into raise.
4. Write the 15 charts in the format of section 5 to `results/cash-6max-100bb.json` with `source.status: 'solved'` and full `provenance` (rake `null` for this run), plus a human-readable `results/REPORT.md`.
5. In the report, for every seat and size: opening percentage weighted by combinations; the engine's reported exploitability; iterations and wall time; and these checks:
   - **Stability:** solve at two iteration counts (for example 1,000 and 4,000) and, if the engine is not deterministic, twice at the same count. Report the largest change in any hand's raise frequency and the change in each seat's opening percentage.
   - **Sanity of shape:** list any hand that is raised less often than a clearly weaker hand of the same type from the same seat (for example A9o raised less than A5o, or KTs less than K7s), and any seat whose range is not at least as wide as the seat before it.
   - **Ballpark band:** compare each seat's opening percentage at 2.5bb with the bands in section 2. Flag, do not tune.
   - **Size effect:** opening percentages should fall as the raise size grows. Flag any seat where they do not.
6. Print each 2.5bb chart as a 13 by 13 text grid in the report (rows A to 2, raise frequency rounded to the nearest 5) so a person can read it.

**Known gap to report on, not fix:** the engine has no rake parameter. Say what the absence of rake is likely to do to the charts, and where in `core.js` rake would have to be applied (task A2 does it).

**Acceptance:** the JSON validates against section 5 by inspection; the report contains every item in step 5; nothing outside `C:\Projects\sandbox\preflop-trial` is modified.

**Final message:** the standard report format, with the 15 opening percentages in a table and your plain verdict: usable as it is, usable after named fixes, or not usable.

---

### B01: Foundation

**Goal:** the contract, the theme and the shell that let six screens be built in parallel.

**Owns:** see the matrix. Creates stubs for every screen and module listed there.

**Steps**

1. **Data contract (section 5).** Update `schema/preflop.types.ts` and `schema/validate-preflop.ts` to schema version 3; update `app/scripts/generate-dev-preflop.mjs` to emit 15 placeholder opening charts (5 seats by 3 sizes) for `cash-6max-100bb.json`; keep the other five dataset files valid but unused by the interface (migrate their version, or exclude them from validation with a stated reason). Update the existing tests.
2. **Theme.** Replace the "Nordic" tokens in `app/src/styles/index.css` with the Obsidian & Ice dark tokens from section 2, keeping token names stable where components already use them. Keep the action palette. Add `app/tests/contrast.test.ts` that parses the tokens and asserts 4.5:1 for every text token on every surface token, and for each action colour against its paired ink.
3. **Shell and routes.** Hash routes `#/`, `#/learn`, `#/practise`, `#/explore`, `#/about`, with no router dependency. `app/src/shell/AppShell.tsx` renders a top bar (with `BrandMark`, a wordmark-only placeholder with one obvious place to put a logo later) and navigation: a bottom bar on phones, top navigation from tablet width. First-visit logic in `lib/storage.ts`: no stored mode means the landing page; otherwise the last mode. The brand mark links to `#/`.
4. **Remove from the interface:** the Cash/MTT and 6-max/9-max switches, the "facing open" and "facing 3-bet" situation tabs, and the engine benchmark link (About will host it). Do not delete their code or data.
5. **Stubs.** Create each screen under `app/src/screens/` as a minimal component that renders its title, and `app/src/lib/explain.ts`, `drill.ts`, `progress.ts` with exported type signatures agreed here so Wave 2 workers can code against them:
   - `explainSeat(seat: Seat6Max): string` and `explainHand(input: { seat: Seat6Max; hand: string; raisePct: number; openSizeBb: number }): string`
   - `classifyOpen(raisePct: number): 'always' | 'sometimes' | 'never'` in `lib/preflop.ts` (always at 95 and above, never at 5 and below)
   - `gradeAnswer(raisePct: number, answer: 'raise' | 'fold'): 'best' | 'fine' | 'rarely' | 'mistake'`
   - `Progress` types and `loadProgress()`, `recordAnswer()`, `resetProgress()`
6. Wire `ExploreScreen` to the existing `PostflopScreen` and `LearnScreen` to the existing `PreflopScreen` so the app works end to end after this task, in the new shell and theme, even though the screens are not yet redesigned.

**Acceptance:** the gate passes; the app runs with the five routes; back and forward buttons work; a first visit shows the landing stub and a second visit opens the last mode; no 9-max, tournament or benchmark control is reachable; the contrast test passes.

---

### A2: Add rake to the engine and regenerate charts

**Goal:** charts that assume the online rake profile.

**Works in:** `C:\Projects\sandbox\preflop-trial` (a branch inside the clone).

**Steps**

1. Add two parameters to `engines/sixmax-preflop`: `rakePct` (default 0) and `rakeCapBb` (default 0 meaning no cap). Apply rake only at terminals where a flop is seen (not to folds before the flop, and decide and document the treatment of all-in pots called before the flop: online rooms usually rake them, so rake them). The pot shared between players is reduced by `min(pot × rakePct, rakeCapBb)`.
2. Tests: with rake 0 the packed result is identical to the unmodified engine; with rake on, every seat's opening percentage is no wider than without; the rake parameters are part of the spot key so cached results cannot be mixed.
3. Re-run the export from A1 with `rakePct: 5`, `rakeCapBb: 3`. Report the same checks as A1 and a before/after table of opening percentages.
4. Keep the change as a small, well-commented patch (`git format-patch`) so it can be offered upstream and carried into the repo in A6.

**Acceptance:** tests pass; the report shows rake tightening ranges, most in early seats and at larger sizes, or explains why not.

---

### B10: Landing page

**Goal:** a first-visit page that tells a beginner what this is and gets them into a drill.

**Owns:** `app/src/screens/LandingScreen.tsx`; `app/src/components/LandingGate.tsx` (delete or reduce once unused).

**Steps**

1. Layout from the mockup named in section 2: a headline beside a small live opening chart (use the real chart component and the BTN 2.5bb chart from the dataset, with tap or hover to read a hand), then a ruled four-cell grid, then an oversized wordmark footer. No ticker, no moving background that fails reduced-motion; the subtle static background is fine.
2. Words: a headline about what the reader will be able to do (for example "Learn which hands to play, then practise until it sticks."), one supporting sentence, main button "Start practising" (to `#/practise`), secondary "See the charts" (to `#/learn`). Three short reassurances as plain text: free, runs in your browser, no account.
3. The four cells: Learn, Practise, Explore, and "How the answers are computed" (to `#/about`). One or two plain sentences each.
4. Keep the study-only notice from the current landing page, reworded to the copy rules.
5. Phone first: one column, the main button visible without scrolling at 390 by 844.

**Acceptance:** nothing on the page is untrue (check every claim against section 2); no engineering term appears outside the fourth cell; the copy rules hold; the page works with keyboard only.

---

### B11: Learn screen

**Goal:** the opening charts, readable by a beginner on a phone.

**Owns:** `app/src/screens/LearnScreen.tsx`, `app/src/components/PreflopScreen.tsx`, `PreflopMatrix.tsx`, `HandDetailSheet.tsx`, `SeatSelector.tsx`, `app/src/lib/preflop.ts`, `app/tests/preflop-domain.test.ts`.

**Steps**

1. Controls: a seat picker for the five opening seats (reuse the table graphic; the BB is shown but not selectable, with a one-line reason) and a raise-size control (2, 2.5, 3; default 2.5; remembered).
2. The chart: 13 by 13, three states by default using `classifyOpen`, with a non-colour cue for each state, a legend, and the seat's overall opening percentage in words ("You open about 28% of hands here"). A switch shows exact percentages in the cells.
3. Tapping a hand opens the detail sheet: the hand, its state, the exact raise percentage, how many combinations it is, and the line from `explainHand`.
4. Above or beside the chart: the seat paragraph from `explainSeat`, and a "How was this computed?" link to `#/about`.
5. Placeholder data shows a banner that cannot be missed.
6. The grid must be usable at 390px: cells at least 24px, the whole grid visible without sideways scrolling, tap opens the sheet (no hover dependence). Keyboard: arrow keys move between cells, Enter opens the sheet.

**Acceptance:** all 15 charts are reachable; state, legend and exact view agree with the data; unit tests cover `classifyOpen` thresholds and the opening percentage calculation.

---

### B12: "Why" text module

**Goal:** explanations a beginner can trust, written like a person wrote them.

**Owns:** `app/src/lib/explain.ts`, `app/tests/explain.test.ts`.

**Steps**

1. Five seat paragraphs (60 to 90 words each) explaining why that seat opens as wide or as narrow as it does: how many players are still to act, who will act after you on later streets, and what that does to the hands worth playing. No jargon without an in-sentence explanation.
2. `explainHand`: one sentence built from the seat, the hand's type (pair, suited ace, suited connector, offsuit broadway and so on), its state and the raise size. Vary the sentence by state and hand type so twenty hands in a row do not read identically. For "sometimes" hands say plainly that both choices are close.
3. A test that fails on any dash character used as punctuation (`—`, `–`, `--`), on the banned phrases in section 2, and on any sentence over 30 words, across every seat paragraph and a sample of at least 300 generated hand lines. A test that every one of the 169 hands in every seat produces a line.

**Acceptance:** tests pass; read all five paragraphs and thirty random hand lines aloud in your head and rewrite anything that sounds like marketing or a textbook.

---

### B13: Drill logic and Practise screen

**Goal:** the practice loop: deal, answer, see the answer and why, next.

**Owns:** `app/src/lib/drill.ts`, `app/src/lib/progress.ts`, `app/src/screens/PractiseScreen.tsx`, `app/src/components/drill/**`, tests for both libraries.

**Steps**

1. `drill.ts` (pure, no DOM): build a session of about 20 hands from a chosen seat (or all seats) and raise size. Deal weighting: borderline hands (raise frequency between 5 and 95, and hands adjacent to the range edge) appear more often than clear ones, with a fixed share of clear raises and clear folds so the session does not feel like a trick. Missed hands are re-queued three to five cards later, once. Deterministic given a seed, for tests.
2. `gradeAnswer` per section 2: best, fine, rarely, mistake. Unit tests for every threshold.
3. `progress.ts`: per seat and size, counts by grade and a review list of hands missed (most recent first, capped). `localStorage`, versioned, tolerant of missing or corrupt data. A reset control.
4. Screen: the seat and the hand shown as two cards with suits (use four distinguishable suit colours or symbols that do not rely on red versus green), the question in words, two large buttons (Raise, Fold) with `R` and `F` keys. After answering: the grade, how often the solver raises this hand, the `explainHand` line, and Next (`Space` or `Enter`). The reveal may animate briefly, must respect reduced motion, and must not delay the next action by more than about 200ms.
5. End of session: accuracy, the hands to review, and "Practise these again".
6. No streak counter, no "EV loss". In a production build, refuse to run on placeholder data and say why.

**Acceptance:** unit tests cover dealing, re-queueing, grading and storage; a full session can be played with the keyboard alone and with touch alone.

---

### B15: Explore

**Goal:** keep the postflop explorer, make it honest and less intimidating.

**Owns:** `app/src/screens/ExploreScreen.tsx`, `app/src/components/PostflopScreen.tsx`, `PostflopMatrix.tsx`, `HandGroupsPanel.tsx`, `ComboInspector.tsx`, `RunoutPicker.tsx`, `app/src/lib/postflop.ts`.

**Steps**

1. A visible "Preview" label with one sentence: these solutions use approximate starting ranges and will be redone.
2. Open on Hand Groups (strategy by hand strength), not the 13 by 13 grid, and on a decision with real choices (the first player to act who does not have a single action at 100%).
3. Add a legend for the grid: what a lit cell and a dimmed cell mean.
4. Move the "Solver verification" panel (exploitability, rounding drift, file sizes) out of this screen; expose the same figures to About through a small exported function or props.
5. Restyle to the new tokens. Explain or replace "IP", "OOP", "SRP", "3BP" where they appear.
6. Only the cash 6-max spots are listed.

**Acceptance:** no engineering figure remains on the screen; the live river solver still works; the existing postflop tests pass.

---

### B16: About the solver, Quick Guide, footer

**Owns:** `app/src/screens/AboutScreen.tsx`, `app/src/components/SolverSpikeScreen.tsx`, `QuickGuideDrawer.tsx`, `Footer.tsx`.

**Steps**

1. About, in plain language, in this order: what a solver is in two sentences; how the opening charts were computed (read `source.provenance` from the dataset and show engine, settings, rake, date and each check with pass or fail); what the model assumes and where it is weak (postflop play is estimated, pots after the flop are treated as two-player, marginal hands can differ from other tools); what Explore shows and why it is a preview; licence and credits (AGPL-3.0, `cfr-poker-lab`, `postflop-solver`); the study-only notice.
2. Host the engine benchmark here behind a "For the curious" disclosure.
3. Rewrite the Quick Guide for the new structure and theme: how to read the chart, what always, sometimes and never mean, how drills are graded.
4. Footer: licence, source link, feedback link, study-only line.

**Acceptance:** every figure on the page comes from data, not from text typed into the component; with placeholder data the page says charts are placeholders.

---

### A3: Trust checks 2 and 3

**Works in:** `C:\Projects\sandbox\preflop-trial`.

1. **Repeatability:** re-run the A2 solves with different thread counts and iteration counts; report the largest per-hand and per-seat differences and the iteration count at which results stop moving by more than one percentage point.
2. **Two-player agreement:** reduce the six-player game to two players (force the first four seats to fold, or use the engine's own `hu-preflop` and `pushfold` engines) and compare against an independent result: the precomputed push/fold and heads-up outputs in `b-inary/poker-cfr` (BSD-2-Clause, `output/*.bin`, readable with its viewer). Report agreement per hand and explain any gap by model differences.
3. Write both into `results/CHECKS.md` in a form A6 can turn into `provenance.checks`.

---

### A4: Calibration run

**Works in:** `C:\Projects\sandbox\preflop-trial`. **Loads the machine for hours: the orchestrator starts it only at a time the owner agrees.**

1. Build the engine's native postflop backend (`engines/postflop`, Rust) and run `tools/calibrate-sixmax.js` for the cash spot with a time budget (start with `--budgetMin 180`), which replaces the flat postflop estimate with per-hand values measured from real flop solves for the largest pot types.
2. Regenerate the 15 charts with `realization: 'calibrated'` and report the before/after opening percentages and which hands moved most. This is trust check 4.
3. If calibration with rake needs the postflop solves to include rake, say so and do it.

---

### B20: Phone-first and accessibility pass

**Owns:** `app/src/styles/index.css`, `app/src/shell/**`, and class-level changes in any screen.

Check every screen at 360, 390, 768 and 1280 wide: no sideways scrolling; tap targets at least 40px on touch; nothing depends on hover; text at least 12px; visible focus everywhere; `prefers-reduced-motion` respected; the bottom bar does not cover content or the drill buttons; the chart is readable in bright light (contrast test still passing). Fix what fails. Report measured sizes.

---

### B21: Playwright smoke suite

**Owns:** `app/e2e/**`, `app/playwright.config.ts`, `app/package.json` (dev dependency and scripts), `.github/workflows/ci.yml` (one job).

Use system Edge locally through an environment variable (`PW_CHANNEL=msedge`); never download browsers on this machine. Every test fails on console errors and CSP violations. Cover, on a desktop and a 390 by 844 touch project: first visit shows the landing page and "Start practising" starts a drill; a second visit opens the last mode; Learn switches seat and size and the opening percentage changes; tapping a hand shows its explanation; a 20-hand drill completes with grades and a review list, by keyboard on desktop and by touch on mobile; progress survives a reload; Explore loads a spot and shows the preview label; About shows the provenance. The CSP in `app/public/_headers` is not applied by `vite preview`; note whether a build-time meta CSP should be added.

---

### B22: Copy sweep and README

**Owns:** user-facing strings in any file; `README.md`; `docs/**`.

1. Every user-facing string follows the copy rules in section 2. Add a test that scans `app/src` for dash characters used as punctuation inside JSX text and string literals shown to users (allow them in comments and in data ids).
2. README: describe what the release actually contains; correct anything no longer true (9-max and tournament modes are not in the interface; preflop ranges are no longer placeholders once A6 lands, or still are if it has not).
3. Update `docs/preflop-source-and-rake.md` to record how the ranges are produced.

---

### A6: Bring the solver and charts into the repo

**Owns:** new top-level `preflop/` (vendored engine at the pinned commit plus the rake patch, the export script, a README with the exact commands to reproduce every chart); `NOTICE`; `app/src/data/preflop/cash-6max-100bb.json`.

1. Vendor only what is needed to reproduce the charts; keep the upstream licence and attribution; record the commit and the patch.
2. Replace the placeholder dataset with the solved one, including `provenance.checks` from A3 and A4. Charts that failed a check are left out, and the interface must show "not available yet" for them (confirm with the Learn and Practise owners' code that it does).
3. `validate:ranges` and all tests pass.

**This task's output is not merged until the owner has looked at the charts.**

**Status (9 Dec 2026), branch `v1/A6-charts`:** the six-player charts are in the app as solved data with a "close" mark per hand, a limits note per chart and the solver's provenance (`docs/preflop-source-and-rake.md`). The solver code is not vendored: the data records the public fork commit instead, and `npm run convert:solver` repeats the step for the nine-player export. The nine-player charts are still placeholders and are labelled as such.

---

## 7. Final gate (orchestrator)

1. On `v1/beginner-release`: lint, typecheck, unit tests, `validate:ranges`, build, Playwright suite, `npm audit`. All clean.
2. Show the owner all charts (as grids), each seat's opening percentage at each size, and every check result. Wait for sign-off. Publish only what is signed off.
3. Opus review of the whole diff, with attention to: anything untrue in the copy, grading and dealing logic, the placeholder guard, and the solver patch.
4. A manual pass on a phone-sized viewport through all five routes.
5. Update `C:\Projects\docs\context\active-projects.md` and `decisions.md`.
6. Hand back to the owner. No push, pull request or deploy without their say.

## 8. Risks

| Risk | Mitigation |
|---|---|
| The engine's charts are too far from sensible ranges | A1 runs first and alone on the solver side; the app is built against the data contract, so a later engine change is a data swap. Subset publishing is allowed. |
| No rake support in the engine | A2 adds it as a small tested patch. |
| Multi-player results are not guaranteed to be a true equilibrium | Checks 1 to 3, stated limits on About, owner sign-off. |
| Explanations drift from the data | `explainHand` is generated from the data at runtime; seat paragraphs are reviewed against the final charts at the gate. |
| Six parallel workers collide | The ownership matrix; B01 creates every stub and signature first. |
| The logo arrives late | A single `BrandMark` slot; nothing else depends on it. |
| The calibration run ties up the desktop | A4 runs only when the owner picks a time, with a time budget. |
