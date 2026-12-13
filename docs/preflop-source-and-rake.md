# Preflop chart source and rake

> **Status: six-player and nine-player cash charts solved.** `app/src/data/preflop/cash-6max-100bb.json` and `cash-9max-100bb.json` hold the solved opening charts (see "Six-player charts, solved" and "Nine-player charts, solved" below). The tournament files in `app/src/data/preflop/` are still marked `"isDevPlaceholder": true`: rough stand-ins made by `app/scripts/generate-dev-preflop.mjs` that nothing in the interface reads. A production build refuses to run the drill on any placeholder set, and the app labels one wherever it is shown.

## Decision

- The opening ranges are computed with an open-source engine on the owner's computer, and in calibration rounds on GitHub-hosted machines. No vendors, and no bought or copied charts.
- Engine: [`mortennordbye/cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) (AGPL-3.0), commit `9477fde18f95bda2115c33ac51a279de1a2a2e7f`, its `engines/sixmax-preflop`. It is run as it is first, and ported to Rust only if that turns out to be needed.
- Format for the first release, fixed: **6-max, 100 big blind cash, opening the pot when everyone before has folded.** Five seats (UTG, HJ, CO, BTN, SB). The big blind has no opening chart.
- Raise sizes: 2, 2.5 and 3 big blinds for UTG to BTN (default 2.5). The small blind raises half a big blind more (2.5, 3, 3.5). The small blind raises or folds; limping is switched off.
- Rake: online profile, 5% of the pot capped at 3 big blinds, taken only when a flop is seen.
- Tournament (ChipEV) charts are not part of this release. Their placeholder files remain in the repository but nothing in the interface uses them.
- Changed on 8 December 2026: nine-player (9-max) 100 big blind cash opening charts are now part of this release, and the release waits for them. The interface reads `app/src/data/preflop/cash-9max-100bb.json`, solved since 10 December 2026. Seats: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB. The export should use the same wording as the six-player file for `raiseLabel` ("Raise to 2.5bb"), because the drill prints it on the Raise button.

## A chart is publishable when

1. No seat can gain more than a small bound by deviating, measured inside the model.
2. The same answer comes out across repeated runs and across iteration counts.
3. It agrees with a known two-player result when the game is reduced to two players.
4. Postflop values are spot-checked against real postflop solves.
5. Each seat's opening percentage is compared with commonly published ballpark figures (roughly UTG 15 to 18%, HJ about 20%, CO high 20s, BTN in the 40s). This is a warning light, never a target to tune toward.

If some charts fail, the ones that pass are published and the rest are held back. A placeholder chart never appears in Learn or in a drill, in a production build. The owner looks at all charts and check results before any chart is marked as real.

## What the trial run showed

A first trial ran the engine unmodified (six players, 100 big blinds, small blind raise or fold, three raise sizes, 1,000 iterations per solve and again at 4,000). Postflop value was estimated with one fixed factor for every hand (the engine's "flat" mode), and the engine has no rake setting. The full report is in the project's trial folder (`results/REPORT.md`). In short:

- **The engine works.** Its own tests pass, results are identical between runs, and the gain available by deviating was about 0.09 to 0.11% of the pot at 1,000 iterations and about 0.01% at 4,000. A solve took roughly one to four minutes.
- **Seat totals look reasonable.** At 2.5 big blinds and 1,000 iterations: UTG 16.8%, HJ 21.6%, CO 27.2%, BTN 36.7%, SB 50.1%. The BTN figure sits about 3 points below the usual band, which was flagged. Nothing was tuned.
- **Totals are stable but single hands are not.** Seat totals moved by at most 0.46 points between 1,000 and 4,000 iterations. Individual borderline hands did not: for example UTG K9s went from 57% to 95%, and three to four hands per seat moved by more than 10 points.
- **Suited connectors never open.** 87s, 76s, 65s and 54s fold from every seat, while every offsuit ace opens from the button. The cause is the single fixed postflop factor, which ignores how well a hand plays after the flop.
- **Raise size barely matters.** Only the small blind clearly narrows as the raise grows. UTG widened by about a point, the opposite of what is expected.
- **No rake** in this run.

### Why calibration is required before publishing

The simple mode gives charts that look plausible by seat total but are wrong for specific hands, and its borderline hands depend on the iteration count. So the charts from that mode cannot be published. The engine's "calibrated" mode measures the postflop factor per hand from real postflop solves; that calibration (task A4 in the plan) takes hours of desktop time and has to happen first. Rake support is added in task A2, with a likely effect of slightly tighter late-seat opens. It is also to be decided whether three raise sizes are worth showing if calibrated charts still barely differ between them. These results are from the trial only; no calibrated result exists yet.

## Six-player charts, solved

The 15 six-player opening charts (UTG, HJ, CO, BTN and SB at table raise sizes 2, 2.5 and 3 big blinds) are in `app/src/data/preflop/cash-6max-100bb.json`.

- **Engine:** the public fork [`foreign99/cfr-poker-lab`](https://github.com/foreign99/cfr-poker-lab) at commit [`ac48c9f`](https://github.com/foreign99/cfr-poker-lab/commit/ac48c9f), `engines/sixmax-preflop`, with the calibrated postflop estimate. The 2.5 big blind charts come from a later solve at commit [`4786016`](https://github.com/foreign99/cfr-poker-lab/commit/4786016) (branch `r04-prep`, round 9 of the flopset2 calibration, in review) that also measures three-bet and cold-call pots; the file's `perSizeSource` says which solve each size comes from. The solver code is not vendored here; the chart file records its commit.
- **Table:** 100 big blinds, no ante, rake 5% capped at 3 big blinds taken only when a flop is seen, small blind raises or folds.
- **Source of the file:** the export of round 9 of the flopset2 calibration (`results/flopset2/export-r07/candidate-bbsb-r09`, damped table `damped-r09-aa6f7510c12e`, 3,000 iterations), merged by the export script into the earlier file: the earlier solve's 2 and 3 big blind charts unchanged and the round 9 solve's 2.5 big blind charts. Every raise, call and fold value is the solver's, unchanged. The 2.5 big blind charts are in review.
- **Provenance kept in the data:** per dataset, the engine and commit, the parameters, iterations, distance from perfect play, the checks, the raw file hashes and the close-mark rule; per chart, the estimator, the table versions it used and its flop sample. About these charts (the About page) shows the summary.
- **Close mark:** each hand has `evGapBb` (value of raising minus value of folding, in big blinds, from the solve) and `close`, true when that gap is under 0.05 big blinds in size. The threshold is set to the model's hand-level error. Each chart has a `limitsNote` (one text on the ten 2 and 3 big blind charts, another on the five 2.5 big blind charts) and eleven charts have a `namedNote`: every 2 and 3 big blind chart says its three-bet pots are not measured yet, and four charts name hands the reviewer wanted a word on. The app shows the mark on the grid, the gap in the hand detail, and both notes under the chart.
- **Not compared:** these charts have not been compared with commercial solver charts or training sites, because no verified free source was available. The About page says so.

### Bringing in a new solver export

```bash
cd app
npm run convert:solver -- --in <export.json> --out src/data/preflop/cash-6max-100bb.json --sha256 <hash>
npm run validate:ranges && npm test
```

`app/scripts/convert-solver-export.mjs` checks the export's hash, keeps solver values and provenance as they are, drops keys the app does not use, checks that each `close` flag follows its gap, refuses local file paths and cut-off text, and runs `schema/validate-preflop.ts`. It works for any export in this shape, so the nine-player charts go through the same step. Chart ids are kept as the export wrote them: the nine-player ids on this branch have no size suffix (`cash-100bb-9max-utg-open`), unlike the six-player ids.

The schema version stays 3. The new fields are optional, so older data files load unchanged.

## What remains

The steps are: finish rake support, run the calibration, run the publishing checks, solve the nine-player charts the same way as the six-player ones, and have the owner review every chart before it is marked as real.

## Rake profile used for the charts

| Format | Stack | Rake | Ante |
| --- | --- | --- | --- |
| 6-max cash | 100 big blinds | 5% of the pot, capped at 3 big blinds, taken only when a flop is seen | None |

## Nine-player charts, solved

The 8 nine-player opening charts (UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN and SB at a table raise size of 2.5 big blinds; the small blind raises to 3) are in `app/src/data/preflop/cash-9max-100bb.json`.

- **Engine:** the same fork at commit [`8b4ff34`](https://github.com/foreign99/cfr-poker-lab/commit/8b4ff34) (branch `nine-seats`), with the seats parameter set to 9 and the calibrated postflop estimate. The table and rake are the same as for six players, and so is the rake label.
- **Source of the file:** the solver run's reviewed export (sha256 `e17c9de9d4ea2107d4b8bcfc9b71cc4732c1e10fa04e5d58ea7e3e1f11995c72`) with only its note texts, the branch named in `source.label` and the notes status edited, as the N9 review asked. The edited file has sha256 `23d512699e92d90d23b0f1c5ae2a127383abdf25d5883e1656c588f8eca989ba`; all 1,352 hand cells are the same as in the reviewed export.
- **What was measured at nine players:** only the pots UTG, UTG+1 and UTG+2 open. LJ, HJ, CO, BTN and SB copy the six-player 2.5 big blind numbers where the six-player tables measured the same pot, and use a standard estimate for the rest. Those five charts have `isReusedApproximation` set and a note that says so.
- **Notes:** every chart has the same `limitsNote`; UTG and UTG+1 have a `namedNote` on T9s and JTs and on coverage, LJ to SB the late-seat note (CO, BTN and SB add their near-ties). UTG+2 has no named note.
- **Not compared:** like the six-player charts, these have not been compared with published charts.
