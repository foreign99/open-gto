export function Footer() {
  return (
    <footer className="mt-10 border-t border-[#D4DCD5] bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-[#4A5A51] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Study tool only — never use during live or online play. Solutions represent heads-up
          baselines.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <span>Licensed under AGPL-3.0</span>
          <a
            href="https://github.com/foreign99/open-gto"
            target="_blank"
            rel="noreferrer"
            className="focus-ring font-medium text-[#174B38] underline decoration-[#174B38]/40 underline-offset-2 hover:decoration-[#174B38]"
          >
            Source on GitHub
          </a>
          <a
            href="https://github.com/foreign99/open-gto/issues"
            target="_blank"
            rel="noreferrer"
            className="focus-ring font-medium text-[#174B38] underline decoration-[#174B38]/40 underline-offset-2 hover:decoration-[#174B38]"
          >
            Feedback &amp; Issues
          </a>
        </div>
      </div>
    </footer>
  );
}
