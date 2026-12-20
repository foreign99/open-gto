/**
 * The long note on what the solved six-player opening charts are, what the solve simplifies,
 * how close decisions are marked, what was checked and what was not. The text is the
 * reviewed wording from the solver run, kept as written, plus the three-bet pot paragraph for
 * the strategy average of flopset2 rounds 25 to 28 (RFI 17.58 / 20.38 / 26.75 against 22.11 /
 * 25.96 / 32.95, 3,000 iterations each, fork commit 4786016:
 * results/library-v2/avg/export-B-25-28).
 */
function Subhead({ children }: { children: string }) {
  return <h4 className="pt-2 text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">{children}</h4>;
}

export function ChartsExplainer() {
  return (
    <div className="space-y-4" data-testid="charts-explainer">
      <Subhead>What these charts are</Subhead>
      <p>
        These opening charts come from a solve we ran ourselves with open source software. They show
        how often to raise when everyone before you has folded, at a six-player cash game table with
        100 big blind stacks, no antes, and 5% rake capped at 3 big blinds (taken only when a flop is
        seen).
      </p>

      <Subhead>What the solve simplifies</Subhead>
      <ul className="list-disc space-y-2 pl-5">
        <li>
          Only a few bet sizes exist: the open raise is 2, 2.5 or 3 big blinds (the small blind
          raises half a big blind more), re-raises have fixed sizes, and the small blind cannot limp.
        </li>
        <li>At most three players see a flop.</li>
        <li>
          Play after the flop is not solved hand by hand. Each hand instead gets an estimate of how
          much of its winning chances it keeps after the flop. Those estimates come from solving a
          sample of 20 flops, so they carry some sampling error.
        </li>
        <li>Everyone at the table is assumed to play the solver&apos;s strategy. Real opponents do not.</li>
      </ul>

      <Subhead>Close decisions</Subhead>
      <p>
        At the edge of every range there are hands where raising and folding are worth almost the
        same. We mark them &quot;close&quot;. For these hands the difference is less than 0.05 big
        blinds per hand, smaller than the error of the model, so a small change to the model can move
        a hand from raise to fold. One example: at a 3 big blind open, the button chart folds 65s but
        raises 54s and 76s. That comes from the limited flop sample, not from poker logic. Either
        choice with a close hand costs very little.
      </p>
      <p>How wide each seat opens is accurate to about one percent of hands.</p>

      <Subhead>Three-bet pots</Subhead>
      <p>
        The 2.5 big blind charts come from a later solve that also measures what hands win after a
        three-bet is called or a raise is cold-called, on 39 sample flops. They are the average of four
        rounds of that solve, each 3,000 iterations at commit 4786016 of our fork, and are still in
        review. A hand that switched sides from one round to the next shows as a mix. With those pots
        measured, the first three seats open fewer hands than before: UTG
        18%, HJ 20% and CO 27%, against 22%, 26% and 33% in the earlier solve. The engine, iteration
        and distance figures above are for the earlier solve, which the 2 and 3 big blind charts still
        come from. Those charts do not measure three-bet pots yet, so their first three seats
        probably open a few points too wide. Four-bet pots are measured where the big blind
        three-bets and in the small blind against big blind pot. The other four-bet pots still use an
        estimate, so most charts that depend on them are held back.
      </p>

      <Subhead>What we checked</Subhead>
      <ul className="list-disc space-y-2 pl-5">
        <li>Each solve ran to the end and is very close to the best strategy for the model&apos;s own rules.</li>
        <li>Running the solve again gives the same chart, and a solve twice as long changes almost nothing.</li>
        <li>The strongest hands are always raised and the weakest never; ranges get wider from the first seat to the button.</li>
        <li>
          Our two-player engine matches a published exact two-player solution in 18 of 19 tests. The
          one difference is a rule difference: that solution lets the small blind limp.
        </li>
      </ul>

      <Subhead>What we have not checked</Subhead>
      <p>
        We have not compared these charts with charts from commercial solvers or training sites,
        because we had no verified free source to compare with. Because of the simplifications above,
        the charts can differ from those, most of all for small suited hands and weak offsuit hands
        at the edge of each range. Use them as a study aid, not as a guarantee of the best play
        against real opponents.
      </p>
    </div>
  );
}
