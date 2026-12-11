import { LINK_CLASS } from '../components/about/AboutSection';
import { FEEDBACK_LINK_LABEL, FEEDBACK_URL } from '../lib/brand';
import { routeHref } from '../shell/routes';
import whatsNext from '../content/whats-next.json';
import { usePageTitle } from '../shell/usePageTitle';

const { intro, groups, closing } = whatsNext;

function groupId(index: number): string {
  return `next-group-${index + 1}`;
}

/** The closing line with its link text turned into the Feedback link. */
function Closing() {
  const [before, after] = closing.text.split(closing.linkText);
  return (
    <p className="max-w-[68ch] text-base leading-[1.7] text-[var(--ink-muted)]">
      {before}
      <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" aria-label={FEEDBACK_LINK_LABEL} className={LINK_CLASS}>
        {closing.linkText}
      </a>
      {after}
    </p>
  );
}

/** What is being worked on and what comes after it. The words live in content/whats-next.json. */
export function WhatsNextScreen() {
  usePageTitle("What's next");
  return (
    <main className="page pb-12 pt-8 sm:pt-14">
      <article className="about-article mx-auto">
        <header className="pb-12">
          <p className="eyebrow">Roadmap</p>
          <h1 className="display mt-4 text-[2.75rem] text-[var(--ink-primary)] sm:text-[3.75rem]">What's next</h1>
          <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-[var(--ink-muted)]">{intro}</p>
        </header>

        {groups.map((group, index) => (
          <section key={group.heading} aria-labelledby={groupId(index)} className="about-section">
            <h2 id={groupId(index)} className="display text-[1.75rem] text-[var(--ink-primary)] sm:text-[2rem]">
              {group.heading}
            </h2>
            <ul className="mt-5 max-w-[68ch] divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-base leading-[1.7] text-[var(--ink-muted)]">
              {group.items.map((item) => (
                <li key={item.title} className="py-4">
                  <h3 className="font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">{item.title}</h3>
                  <p className="mt-1">{item.text}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="about-section">
          <Closing />
          <p className="mt-4 max-w-[68ch] text-base leading-[1.7] text-[var(--ink-muted)]">
            To see how much computing stands behind the charts today, read{' '}
            <a href={routeHref('/work')} className={LINK_CLASS}>The work behind a chart</a>.
          </p>
        </section>
      </article>
    </main>
  );
}
