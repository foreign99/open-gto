interface FooterProps {
  onOpenGuide: () => void;
  onOpenBenchmark: () => void;
}

export function Footer({ onOpenGuide, onOpenBenchmark }: FooterProps) {
  return (
    <footer className="mt-8 w-full border-t border-[#D5DEE9] bg-white">
      <div className="flex w-full flex-col gap-2 px-4 py-4 text-xs text-[#475569] sm:flex-row sm:items-center sm:justify-between sm:px-6 xl:px-8">
        <p>
          Study tool only — never use during live or online play. Heads-up baselines only; MTT mode
          is ChipEV (no ICM adjustment).
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onOpenGuide}
            className="focus-ring font-medium text-[#1D4ED8] underline decoration-[#1D4ED8]/40 underline-offset-2 hover:decoration-[#1D4ED8]"
          >
            Quick Guide
          </button>
          <button
            type="button"
            onClick={onOpenBenchmark}
            className="focus-ring font-medium text-[#475569] underline decoration-[#475569]/40 underline-offset-2 hover:text-[#0F172A] hover:decoration-[#0F172A]"
          >
            Engine Benchmark
          </button>
          <span>Licensed under AGPL-3.0</span>
          <a
            href="https://github.com/foreign99/open-gto"
            target="_blank"
            rel="noreferrer"
            className="focus-ring font-medium text-[#1D4ED8] underline decoration-[#1D4ED8]/40 underline-offset-2 hover:decoration-[#1D4ED8]"
          >
            Source on GitHub
          </a>
          <a
            href="https://github.com/foreign99/open-gto/issues"
            target="_blank"
            rel="noreferrer"
            className="focus-ring font-medium text-[#1D4ED8] underline decoration-[#1D4ED8]/40 underline-offset-2 hover:decoration-[#1D4ED8]"
          >
            Feedback &amp; Issues
          </a>
        </div>
      </div>
    </footer>
  );
}
