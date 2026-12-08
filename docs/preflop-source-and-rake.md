# Preflop chart source and rake

> **Status: placeholders.** Every chart file in `app/src/data/preflop/` is marked `"isDevPlaceholder": true`. They are rough stand-ins made by `app/scripts/generate-dev-preflop.mjs`, and exist to build and test the screens. A production build refuses to run the drill on them. Real charts replace them when the solver work is finished.

## Decision

- The opening ranges are computed with an open-source engine on the owner's own computer. No vendors, and no bought or copied charts.
- Engine: [`mortennordbye/cfr-poker-lab`](https://github.com/mortennordbye/cfr-poker-lab) (AGPL-3.0), commit `9477fde18f95bda2115c33ac51a279de1a2a2e7f`, its `engines/sixmax-preflop`. It is run as it is first, and ported to Rust only if that turns out to be needed.
- Format for the first release, fixed: **6-max, 100 big blind cash, opening the pot when everyone before has folded.** Five seats (UTG, HJ, CO, BTN, SB). The big blind has no opening chart.
- Raise sizes: 2, 2.5 and 3 big blinds for UTG to BTN (default 2.5). The small blind raises half a big blind more (2.5, 3, 3.5). The small blind raises or folds; limping is switched off.
- Rake: online profile, 5% of the pot capped at 3 big blinds, taken only when a flop is seen.
- Tournament (ChipEV) charts are not part of this release. Their placeholder files remain in the repository but nothing in the interface uses them.
- Changed on 8 December 2026: nine-player (9-max) 100 big blind cash opening charts are now part of this release, and the release waits for them. The interface already reads `app/src/data/preflop/cash-9max-100bb.json`, which is still a placeholder. Seats: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB. The export should use the same wording as the six-player file for `raiseLabel` ("Raise to 2.5bb"), because the drill prints it on the Raise button.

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

## What remains

The steps, the checks and the order are in [`docs/plans/v1-beginner-release-plan.md`](./plans/v1-beginner-release-plan.md): finish rake support, run the calibration, run the publishing checks, bring the solver and the charts into this repository, and have the owner review every chart before it is marked as real.

## Rake profile used for the charts

| Format | Stack | Rake | Ante |
| --- | --- | --- | --- |
| 6-max cash | 100 big blinds | 5% of the pot, capped at 3 big blinds, taken only when a flop is seen | None |
