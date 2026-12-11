# How the charts were made

> **Update, December 2026:** the six-player 2.5bb charts in the beta come from a newer calibration pass on 39 weighted flops with a measured blend. That pass has not finished; a full write-up will replace this section when it does.

GTO Libre is a free, open source poker study app. Its preflop charts tell a player which starting hands to play from each seat. This page is for readers who do not play poker. It covers what the charts are, how they were computed, how much computing that took, what went wrong and where the charts are still weak.

<!-- OWNER NOTE: this draft is written for docs/how-the-charts-were-made.md. Places that still need an answer are marked TO FILL. -->

## Summary

- The six-player charts took 3,518 accepted flop solves over 22 rounds, plus at least 81 solves of the preflop game. Both are explained below.
- I expected my own PC to handle all of it. In the end most of the work ran on GitHub, on up to 20 virtual machines at once.
- That came to about 118 hours of machine time over three days. My PC alone would have needed an estimated 84 hours of non-stop running for the flop solves.
- The charts come from a simplified model of the game. Some checks on them failed, and they have not been compared with published charts.
- The nine-player charts took another 2,160 flop solves. Their final solve ran on my PC for about 2.4 hours.
<!-- 2,160 = 1,080 before the restart (LEDGER.csv L48, L49) + 540 in each of r05 and r06 (nine-calibration/NINE-STATUS2.md). 2.4 hours = 8,565.6 s solve time (nine-final/N8-REPORT.md, Time and memory). -->

Every number here is traced to a source file in `SOURCES.md`.

## The game in brief

In Texas hold'em each player gets two private cards, called a hand. Players bet in turn: on each turn a player can fold (give up the hand), call (match the current bet) or raise (bet more). This first round of betting is called preflop. Then three shared cards, the flop, are dealt and betting continues.

Before the cards are dealt, the small blind (SB) must bet half a big blind and the big blind (BB) one big blind. The big blind, written bb, is the unit everything is measured in. Paying only the big blind when nobody has raised is called limping. The charts are for a cash game (chips stand for money) where every player starts with 100 big blinds, with no antes (small forced bets from every player). The card room keeps a fee from each pot, the rake, assumed here to be 5% of the pot, capped at 3 big blinds and taken only when a flop is dealt.

The charts are for a six-seat table. Preflop, the seats act in this order: UTG (under the gun), HJ (hijack), CO (cutoff), BTN (button), SB and BB.

Raising when everyone before you has folded is called opening. An opening chart answers one question for one seat: for each starting hand, how often should you raise rather than fold? The set of hands a player takes an action with is called a range.

There are 1,326 ways to be dealt two cards, but before the flop only the two ranks and whether the cards share a suit matter, which leaves 169 kinds of hand. In the short names, T is a ten, "s" means both cards are of one suit and "o" means they are not: 65s is a six and a five of the same suit, AA is a pair of aces. Charts are drawn as a 13 by 13 grid of the 169 hands, so neighbouring cells hold similar hands, such as 76s, 65s and 54s along one line.

The big blind gets no opening chart, because if everyone folds to it the hand is over. Five seats with three raise sizes each (2, 2.5 or 3 big blinds) make 15 charts. Later seats open more hands, because fewer players are left to act after them. These are the shares of all hands each final chart raises, rounded. The small blind raises half a big blind more than the size shown.

| Seat | Raise to 2bb | Raise to 2.5bb | Raise to 3bb |
| --- | --- | --- | --- |
| UTG | 22% | 18% | 21% |
| HJ | 26% | 21% | 25% |
| CO | 33% | 27% | 29% |
| BTN | 47% | 42% | 43% |
| SB | 47% | 44% | 43% |

The 2.5 big blind column comes from a later solve, described in "Three-bet pots measured" below. That is why it opens fewer hands than the 3 big blind column in the first three seats.

## What GTO means and what a solver does

GTO stands for game theory optimal. It means a strategy for every player such that no player can do better by changing only their own play. Between two players such a strategy cannot lose on average, whatever the opponent does. With three or more players that guarantee does not hold, but it is still the usual target. Where raising and folding are worth about the same, the strategy can mix: the 2 big blind button chart raises 65s about three times in four and folds it otherwise.

This cannot be worked out by hand. Each player's best play depends on everyone else's, and a hand's value depends on everything that can happen after the flop. The preflop part of this project's simplified six-player game alone has 18,061 decision points.

A solver finds such a strategy by playing the game against itself. On each pass, called an iteration, it measures at every decision how much better each other action would have done, called regret, and shifts its play a little toward those actions. Over many iterations the average strategy settles toward the point where nobody gains by changing. The method is called counterfactual regret minimisation, or CFR.

How close a solve got is measured as exploitability: how much a player could gain by switching to the best possible reply while everyone else keeps the solver's strategy, as a share of the pot. The final solves behind the 2 and 3 big blind charts reach 0.0028% and 0.0029% of the pot, and the later 2.5 big blind solve 0.0011%, for the game as the solver models it. For two players CFR is proven to get there. For three or more there is no proof, as the solver's own documentation says. Here the exploitability fell steadily and the results behaved sensibly, which is encouraging but does not prove they are right.

## Estimating play after the flop

Solving every betting round for six players is far beyond one PC. The project solves preflop, with a few fixed bet sizes, and replaces everything after the flop with an estimate.

When two players see a flop, each hand has some chance of winning if the remaining cards were dealt out with no more betting. That is its equity. In real play a hand rarely collects exactly its equity share of the pot: one that must act first usually collects less, and one that acts last and fits the board often collects more. The ratio is called realization. In the first round, for example, the big blind's hands kept about 0.68 of their equity after calling a raise from the button, and the button's hands about 1.08.

Realization is measured with flop solves. A flop solve runs a second solver, built for play after the flop, on one flop for one matchup, such as "the button raised and the big blind called", using the ranges from the latest preflop solve. A result is kept if it gets within 3% of the pot of the target. Each round solves the same 20 flops for 8 matchups, 160 flop solves in all, and turns them into a table of realization numbers.

Ranges and realization depend on each other, so the work runs in rounds, called calibration: solve preflop with the current table, solve the flops with the resulting ranges, feed the new table into the next preflop solve. At first the numbers swung. Over three rounds of the 2.5 big blind size, the button opened 46.3%, then 41.7%, then 47.7% of hands. When the big blind calls with many hands they realize badly, so the next solve has it fold more and the button opens wider, and the reverse happens next round. At that rate about 12 rounds would have been needed to settle within a point.

The fix was damping: each round's new table is blended half and half with the previous one. A raise size is finished when every seat's opening share moves less than 1 percentage point between rounds and the new measurement is within 2 points of the blended table.

## The computing story

I thought my own computer would be enough to solve everything. It is an AMD Ryzen 7 3700X with 8 cores and 63.9 GB of memory, running two flop solves at a time. A flop solve took 2 to 3 minutes and a round of 160 took 172 to 268 minutes. The first round for all three raise sizes ran overnight and took 11 hours, and the second took 11.8. With many more rounds still to come, one PC would have needed days of non-stop running.

I ended up running around 20 virtual machines to batch solve in the GitHub repository. The solver is my fork (an editable copy) of an open source project listed in the credits. A GitHub Actions workflow in the fork, a script GitHub runs on its own machines, splits each round across up to 20 hosted virtual machines, called runners, with 4 virtual processors each. The workflow file notes that this is free for a public repository. The first GitHub round started while the PC was still busy with round 2.

```
  press "run" in GitHub Actions
          |
   plan   1 machine: solve preflop, list the 160 flop solves
   build  1 machine: build the solver once
          |
   20 shards at the same time, each with 8 flop solves
          |
   merge  collect all results, blend them into the damped table,
          run the preflop solves for the next round
          |
   publish  store the new data in the repository's "data" release
```

A round took about 228 minutes on the PC and about 36 minutes on GitHub, roughly six times faster.

### Totals for the six-player charts

| What | Total | Detail |
| --- | --- | --- |
| Flop solves accepted | 3,518 | 958 on the PC and 2,560 on GitHub. 2 more ran but missed the 3% limit. |
| Calibration rounds | 22 | 2.5bb: 8. 2bb: 9. 3bb: 5. 6 on the PC and 16 on GitHub. |
| Preflop solves | at least 81 | Trials, rounds, starting tables, final solves and checks. |
| PC time | about 25 hours | 1,489 minutes, 1,369 of them in the 6 PC rounds. |
| GitHub machine time | about 93 hours | 5,586 runner-minutes in about 9.7 hours (582 minutes) of clock time, 16 runs of 20 machines. |
| All machine time | about 118 hours | About 7,075 machine-minutes. |
| Same flop solves on the PC alone | about 84 hours | Estimate: 3,518 solves at the PC's measured 1.43 minutes each. |

Machine time is minutes a machine was busy: clock time for the PC, and the sum over all runners for GitHub. Small test runs and the nine-player work are not counted here.

## What went wrong and how it was caught

Damping stopped the swings and all three sizes met the stop rule. A review of the charts, done with an AI coding assistant like the other reviews on this page, then found that the seat totals were stable but some single hands looked wrong. On the 3 big blind button chart, 87s was folded while its neighbours 76s and 98s were raised.

The cause was the flop sample. The same 20 flops are used everywhere, and they are lopsided: a seven appears on 8 of them, a two, a four and a six on only 2 each. Hands whose cards came up often measured worse than they should have. When the review split the 20 flops into two halves, the differences between neighbouring hands did not repeat, so they were noise, and that noise was about as large as the difference between raising and folding for hands at the edge of a range.

The fix changed how flop results become realization numbers. It reweights, for each hand, the flops that hit it and miss it to their real-world frequency, and smooths each hand's value with its grid neighbours. It moved the seat totals, so the loop had to run again: 5 more rounds on GitHub and 800 more flop solves. A first version of the fix weighted each flop once instead of each pair of cards, which made the button open about 3 points too wide at 2 big blinds; a second review caught it before the new rounds ran.

Counting hands that differ by more than 50 points of raise frequency from both neighbours along a grid line, there were 18 odd-looking hands before the fix and 3 after.

Two smaller problems were also caught. The loop's preflop solves used 1,000 iterations against 10,000 for the charts, and the two differed by up to 1.56 points at one seat; the new rounds used 3,000, bringing that to 0.64. And once an upload command without the repository flag overwrote the fork's published data with a wrong merge. It was restored from a backup taken just before, and every later upload named the repository and started with a fresh backup.

## How the charts were checked

The solver scripts were written and the results reviewed with AI coding assistants; no professional player has checked the charts.

The final solves ran their full 10,000 iterations. A script confirmed that all 2,535 cells of the 15 charts match the raw solver output, and the export's 18 built-in checks pass, for example that AA is always raised and 72o never. Running a final solve again with a different number of threads gave identical results. Doubling it to 20,000 iterations moved no seat's opening share by more than 0.1 points, though one hand, the small blind's J6s at 2.5 big blinds, went from 78.9% raised to 48.7%. Hands where raising and folding are worth less than 0.05 big blinds per hand apart carry a "close" mark; each chart has 11 to 29.

As first written, the automated checks failed on 13 distinct points, and the record keeps all 13. For several, the review ruled the check itself wrong and wrote a corrected rule after seeing the data. Those rulings are recorded and none changed a chart.

- A two-player test at 10 big blinds failed because the published solution lets the small blind limp and the tested model cannot. It does not cover the six-player game.
- The comparison with published ranges was not done, for lack of a verified free source. It counts as failed.
- A check that the button never folds 87s, 76s, 65s or 54s failed at all three sizes. The review judged it a rule of thumb the model cannot reliably meet and loosened it twice. The 3 big blind chart still fails.
- A check that each seat's opening share moves less than 1 point from the previous round failed at the 2.5 big blind cutoff, by 1.08 points. Three hands within 0.005 big blinds of break even caused the whole move.
- A shape check ranking hands by card rank alone failed on seven charts. In 54 of 56 flagged pairs the hand raised more had cards closer in rank, which makes straights more often, so the review ruled the check flawed.

Under the corrected rules four points still fail: the two-player test, the missing comparison, and two checks on the 3 big blind button chart that both point at one problem. That chart folds 65s while raising 54s and 76s. The review traces it to noise in the flop sample, which more rounds cannot fix because the flops never change, so both hands are marked close. The 2 big blind button chart also folds 54s by about 0.08 big blinds per hand, outside the close limit, and its note says so.

## Three-bet pots measured

The sections above describe the first solve. The six-player 2.5 big blind charts in the app now come from a later solve. It also measures what hands win after a three-bet is called and after a raise is cold-called, on the same 20 sample flops. The rounds repeated until no chart share moved 2 points or more in two rounds in a row. These rounds are not in the totals above. With those pots measured, the opening ranges got tighter. The share of hands each seat raises went from 22.11% to 18.15% at UTG, 25.96% to 21.34% at HJ, 32.95% to 26.78% at CO, 44.15% to 42.42% at BTN and 44.43% to 44.42% at SB. The same solve gives the app's charts for facing a raise at 2.5 big blinds: 14 charts facing an open and 9 facing a three-bet are shown. The other 6 three-bet charts, every chart facing an all-in four-bet, and the big blind against a small blind open are held back. The 2 and 3 big blind charts and the nine-player charts have not been measured this way yet. At 2 and 3 big blinds, UTG, HJ and CO probably open a few points too wide, and those charts say so. Four-bet pots are still simplified: the model four-bets all-in.

<!-- RFI 22.11/25.96/32.95/44.15/44.43 to 18.15/21.34/26.78/42.42/44.42, 20,000 iterations, 0.0011% pot, engine 5d31ac5: results/threebet-cal2/STATUS.md task 4. Stop rule: same file, task 3. Holds: results/threebet-cal2/final (review/REVIEW.md sections 3 and 6). -->

## Limits

This is the reviewer's limits note for the charts, as written. "We" means the project.

### What these charts are

These opening charts come from a solve we ran ourselves with open source software. They show how often to raise when everyone before you has folded, at a six-player cash game table with 100 big blind stacks, no antes, and 5% rake capped at 3 big blinds (taken only when a flop is seen).

### What the solve simplifies

- Only a few bet sizes exist: the open raise is 2, 2.5 or 3 big blinds (the small blind raises half a big blind more), re-raises have fixed sizes, and the small blind cannot limp.
- At most three players see a flop.
- Play after the flop is not solved hand by hand. Each hand instead gets an estimate of how much of its winning chances it keeps after the flop. Those estimates come from solving a sample of 20 flops, so they carry some sampling error.
- Everyone at the table is assumed to play the solver's strategy. Real opponents do not.

### Close decisions

At the edge of every range there are hands where raising and folding are worth almost the same. We mark them "close". For these hands the difference is less than 0.05 big blinds per hand, smaller than the error of the model, so a small change to the model can move a hand from raise to fold. One example: at a 3 big blind open, the button chart folds 65s but raises 54s and 76s. That comes from the limited flop sample, not from poker logic. Either choice with a close hand costs very little.

How wide each seat opens is accurate to about one percent of hands.

### What we checked

- Each solve ran to the end and is very close to the best strategy for the model's own rules.
- Running the solve again gives the same chart, and a solve twice as long changes almost nothing.
- The strongest hands are always raised and the weakest never; ranges get wider from the first seat to the button.
- Our two-player engine matches a published exact two-player solution in 18 of 19 tests. The one difference is a rule difference: that solution lets the small blind limp.

### What we have not checked

We have not compared these charts with charts from commercial solvers or training sites, because we had no verified free source to compare with. Because of the simplifications above, the charts can differ from those, most of all for small suited hands and weak offsuit hands at the edge of each range. Use them as a study aid, not as a guarantee of the best play against real opponents.

## Nine players

The app also has nine-player charts, one for each seat that can open: UTG, UTG+1, UTG+2, LJ (lojack), HJ, CO, BTN and SB. Only one raise size was solved, 2.5 big blinds, and the small blind raises to 3.

A nine-seat preflop game has 277,759 decision points, about 15 times as many as six seats. A search of GitHub found no ready open source nine-seat solver, so the project's solver needed a patch of about 40 lines.

Only UTG, UTG+1 and UTG+2 had their own pots measured at nine players. The other five seats reuse part of the model from six players. How much of its equity each hand keeps after the flop was not measured at nine players for the pots those seats open. Where the six-player 2.5 big blind tables measured the same pot, those numbers are copied, with the six-player first seat standing in for LJ. The other pots, mostly when a later seat calls or three-bets, use a standard estimate. Counted by how often each pot comes up, the copied numbers cover 50.8% of the two-player flops LJ plays, 65.5% for HJ, 68.3% for CO, 92.1% for the button and all of them for the small blind.

<!-- Reuse wording: nine-final/review/N9-REVIEW.md section 6 (corrected late-seat note). Shares 50.8 / 65.5 / 68.3 / 92.1 / 100: same review, sections 3 and 6. -->

The three early seats needed their own calibration: 27 matchups, so 540 flop solves per round. Two rounds ran on GitHub first, with 1,080 flop solves and about 1,223 runner-minutes. The second missed the stop rule, with a step of 1.36 points against the limit of 1. The work was then paused, because the six-player fix changed the table the later seats reuse, and the rounds restarted from a new starting table, round 4. Rounds 5 and 6 each ran on 20 GitHub machines at once. Round 5 took 207 minutes of clock time and 527 runner-minutes, and round 6 took 181 and 517. Round 6 met the stop rule: no seat's opening share moved more than 0.35 points from round 5, and the new measurement was within 0.97 points of the blended table.

<!-- r05 run 48367835440, r06 run 48408865449; wall, runner minutes, step 0.35 and gap 0.97: nine-calibration/NINE-STATUS2.md, rounds table and FINISHED line. Earlier rounds: LEDGER.csv L48 and L49 (SOURCES.md, Nine players). -->

The final solve ran 10,000 iterations on the PC. It took 8,566 seconds, about 2.4 hours, and used at most 6.2 GB of memory. A repeat with 20,000 iterations took 17,961 seconds, about 5 hours. It moved no seat's opening share by more than 0.06 points and did not turn any hand from a raise into a fold or back.

<!-- 8,565.6 s solve time (8,615.7 s wall), peak 6.20 GB, repeat 17,961.0 s wall: nine-final/N8-REPORT.md, Time and memory (mem-main.json, mem-rep-it20000.json). 0.06 and no main-action flips: nine-final/review/N9-REVIEW.md sections 1 and 5. -->

These are the shares of all hands each nine-player chart raises, rounded.

| Seat | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN | SB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Raise to 2.5bb | 13% | 15% | 17% | 22% | 26% | 33% | 44% | 44% |

<!-- 13.06, 14.72, 16.62, 22.09, 25.97, 32.93, 44.14, 44.40: nine-final/review/N9-REVIEW.md section 1. -->

LJ, HJ, CO, BTN and SB open within 0.03 points of the six-player 2.5 big blind charts as they were before the six-player three-bet pots were measured. The export's 10 built-in checks pass. A review, again done with an AI coding assistant, recomputed the numbers from the raw solver files and passed all eight charts for publication, each with notes. These are the oddities the notes name:

- On the UTG and UTG+1 charts, T9s is raised part of the time (19% and 56%) while JTs, a stronger hand, is folded. Both hands are near-ties, within about 0.02 big blinds of break even, and both carry the close mark. The review traces the order to the model's limited sample of flops. T9s is also raised more often from UTG+1 than from UTG+2.
- The measured pots cover 72.0% of the two-player flops UTG plays and 74.3% for UTG+1, under the 75% the plan asked for. The rest are pots after a three-bet, which use the standard estimate. How wide these two seats open may move by about one percent of hands.
- The button raises 76s and folds 65s and 54s, the small blind raises J5s and mixes J6s, and A2o, Q9o and Q7s are near-ties for the cutoff. All are close. The six-player 2.5 big blind charts showed the same before their three-bet pots were measured.

Two of the run's checks failed at UTG and UTG+1: a shape check that catches the T9s and JTs order, and the 75% coverage check. Neither changed a chart. The repeat with a different number of threads was not run, and the nine-player charts have not been compared with published charts.

<!-- Within 0.03 and the failed checks: nine-final/N8-REPORT.md, Late seats and Checks. 10 of 10 self-checks: nine-final/mem-main.out.txt. T9s 19.3 and 56.2, JTs -0.021 to -0.023 bb, coverage 72.0 and 74.3: N9-REVIEW.md sections 1 to 3. Verdict: N9-REVIEW.md, Verdict. -->

| What | Total |
| --- | --- |
| Nine-player flop solves | 2,160: 1,080 before the restart and 540 in each of rounds 5 and 6 |
| Nine-player calibration rounds | 2 before the restart, then rounds 5 and 6, all on GitHub |
| Nine-player preflop solves | TO FILL |
| GitHub runner-minutes | about 2,267: about 1,223 before the restart, 527 and 517 after it |
| PC time (final solve and repeat) | about 7.4 hours: 8,616 seconds for the final solve and 17,961 for the repeat, both clock time |
| Nine-player charts verified | 8 of 8 published with notes; 3 of 40 counted checks failed |

<!-- TO FILL: the reports do not count nine-player preflop solves after the restart (merge and plan jobs, the reseed, the final and the repeat). PC time leaves out the reseed (about 79 minutes, NINE-STATUS2.md). 3 of 40: nine-final/N8-REPORT.md, Result. -->

## Reproducing the charts

The six-player charts were made at commit `ac48c9f` of `foreign99/cfr-poker-lab`, on its `open-gto-actions` branch. The nine-player charts were made at commit `8b4ff34` of the same fork, on its `nine-seats` branch, from one 10,000 iteration export on the PC. Rounds run from the Precompute workflow in `.github/workflows/precompute.yml`, and `CONTRACT.md` in that repository describes the data format. The final charts come from a 10,000 iteration export on a PC, about 9 minutes per raise size. The six-player 2.5 big blind charts were made later at commit `5d31ac5` of the same fork, on its `threebet-cal` branch, from a 20,000 iteration export. The solves are deterministic, so the same table and settings give the same chart. When uploading data by hand, back up the fork's `data` release first and always pass the repository flag.

Step-by-step instructions: TO FILL.

<!-- TO FILL: a complete step-by-step list (seed commands, the export script's location in this repository, and the exact export command) is not written yet. The export script is export-open-charts.mjs in the trial folder and is planned to be added to this repository. The round dispatch command is in SOURCES.md, section 7. -->

## Credits and licence

- The preflop solver is `mortennordbye/cfr-poker-lab`, licensed under the GNU Affero General Public License. This project's fork is `foreign99/cfr-poker-lab`. It uses `b-inary/postflop-solver` (AGPL-3.0) to solve flops.
- The two-player test used published results from `b-inary/poker-cfr`.
- Licence of GTO Libre and of the chart data: TO FILL.
