/**
 * The long note on the solved nine-player opening charts: what they are, which seats were
 * measured at nine players, how long the solve took, and what did not pass. Every number is a
 * measured value from the solver run (preflop-trial results):
 * - round 6 met the stop rule, largest step 0.35; rounds 5 and 6 on 20 machines, 207 and 181 wall
 *   minutes, 527 and 517 runner minutes: nine-calibration/NINE-STATUS2.md, rounds table.
 * - final solve 8,565.6 s solve time, peak 6.20 GB; repeat 17,961.0 s wall: nine-final/N8-REPORT.md,
 *   "Time and memory", from mem-main.json and mem-rep-it20000.json.
 * - repeat moved no seat more than 0.06 points, 0 main-action flips; RFI 13.06 (UTG) and 44.14 (BTN);
 *   six-player share of the late seats' flops 50.8 / 65.5 / 68.3 / 92.1 / 100%; measured share of
 *   UTG, UTG+1, UTG+2 72.0 / 74.3 / 79.6%: nine-final/review/N9-REVIEW.md sections 1, 3 and 5.
 * - late seats within 0.03 points of six players (the six-player 2.5bb charts before threebet-cal2);
 *   the failed hole and coverage checks; the thread
 *   repeat not run: nine-final/N8-REPORT.md, "Checks" and "Late seats".
 */
function Subhead({ children }: { children: string }) {
  return <h4 className="pt-2 text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">{children}</h4>;
}

export function NineChartsExplainer() {
  return (
    <div className="space-y-4" data-testid="nine-charts-explainer">
      <Subhead>What these charts are</Subhead>
      <p>
        These opening charts come from a solve of a nine-player cash game table that we ran ourselves
        with open source software, with 100 big blind stacks, no antes, and 5% rake capped at 3 big
        blinds (taken only when a flop is seen). They show how often to raise when everyone before
        you has folded. Only one open size was solved: 2.5 big blinds, or 3 from the small blind.
        The first seat raises about 13% of hands and the button about 44%.
      </p>

      <Subhead>Which seats were measured at nine players</Subhead>
      <p>
        Each hand gets an estimate of how much of its winning chances it keeps after the flop. At
        nine players these estimates were measured only for UTG, UTG+1 and UTG+2, the three seats a
        six-player table does not have. The measuring ran in rounds and stopped at round 6, when no
        seat&apos;s opening share moved by more than 0.35 points from the round before. Rounds 5 and
        6 each ran on 20 GitHub-hosted machines at once. Round 5 took 207 minutes and round 6 took
        181, or 527 and 517 minutes of machine time.
      </p>
      <p>
        LJ, HJ, CO, BTN and SB reuse part of the model from six players. Where the six-player tables
        measured the same pot, their numbers are copied, with the six-player first seat standing in
        for LJ. Counted by how often each pot comes up, the copied numbers cover 50.8% of the
        two-player flops LJ plays, 65.5% for HJ, 68.3% for CO, 92.1% for the button and all of them
        for the small blind. The other pots use a standard estimate. These five
        charts open within 0.03 points of the six-player 2.5 big blind charts as they were before
        the six-player three-bet pots were measured. The six-player HJ, CO and BTN now open fewer
        hands, and the nine-player charts have not been measured again.
      </p>

      <Subhead>How long it took</Subhead>
      <p>
        The final solve ran 10,000 iterations on the project owner&apos;s computer. It took 8,566
        seconds, about 2.4 hours, and used at most 6.2 GB of memory. A second solve with 20,000
        iterations took 17,961 seconds, about 5 hours. It moved no seat&apos;s opening share by more
        than 0.06 points and did not turn any hand from a raise into a fold or back.
      </p>

      <Subhead>What did not pass, and what was not checked</Subhead>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          On the UTG and UTG+1 charts, T9s is raised part of the time while JTs, a stronger hand, is
          folded. The check for this kind of gap failed at both seats. Both hands are near-ties, so
          both carry the close mark, and each chart has a note about it. T9s is also raised more
          often from UTG+1 than from UTG+2.
        </li>
        <li>
          The measured pots cover 72.0% of the two-player flops UTG plays and 74.3% for UTG+1, under
          the 75% the plan asked for. UTG+2 reaches 79.6%. The rest are pots after a re-raise, which use the
          standard estimate, so how wide these two seats open may move by about one percent of hands.
        </li>
        <li>
          The button raises 76s and folds 65s and 54s, the small blind raises J5s and mixes J6s, and
          A2o, Q9o and Q7s are near-ties for the cutoff. The notes on those charts name them. The
          six-player 2.5 big blind charts showed the same before their three-bet pots were measured.
        </li>
        <li>
          The final solve was not repeated with a different number of processor threads, and the
          charts have not been compared with published nine-player charts.
        </li>
      </ul>
    </div>
  );
}
