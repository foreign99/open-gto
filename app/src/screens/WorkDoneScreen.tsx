import { LINK_CLASS } from '../components/about/AboutSection';
import workDone from '../content/work-done.json';
import { routeHref } from '../shell/routes';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/work-done.css';

const { intro, legend, blocks, includes } = workDone;

type Figure = (typeof blocks)[number]['figures'][number];

const OPERATOR_SYMBOL: Record<string, string> = { times: '×', equals: '=' };
const OPERATOR_WORD: Record<string, string> = { times: 'times', equals: 'equals' };
const KIND_LABEL: Record<string, string> = { measured: 'Measured', calculated: 'Calculated' };

function blockId(id: string): string {
  return `work-${id}`;
}

/** One step: the sign, the big number, then a plain label and a short explanation. */
function Step({ figure }: { figure: Figure }) {
  const operator = 'operator' in figure ? figure.operator : undefined;
  const spoken = 'spoken' in figure ? figure.spoken : figure.value;
  return (
    <li className="work-step">
      <p className="work-value font-mono">
        {operator && (
          <>
            <span aria-hidden="true" className="work-operator">
              {OPERATOR_SYMBOL[operator]}
            </span>
            <span className="sr-only">{OPERATOR_WORD[operator]} </span>
          </>
        )}
        <span aria-hidden="true">{figure.value}</span>
        <span className="sr-only">{spoken}</span>
      </p>
      <div className="work-words">
        <p className="work-label">{figure.label}</p>
        <p className="work-text">{figure.text}</p>
        <p className="work-kind">
          <span className="sr-only">Type of figure: </span>
          {KIND_LABEL[figure.kind]}
        </p>
      </div>
    </li>
  );
}

/** How much computing stands behind the charts, as plain multiplication. The words live in content/work-done.json. */
export function WorkDoneScreen() {
  usePageTitle('The work behind a chart');
  return (
    <main className="page pb-12 pt-8 sm:pt-14">
      <article className="about-article mx-auto">
        <header className="pb-12">
          <p className="eyebrow">How the charts are made</p>
          <h1 className="display mt-4 text-[2.75rem] text-[var(--ink-primary)] sm:text-[3.75rem]">The work behind a chart</h1>
          {intro.map((paragraph) => (
            <p key={paragraph} className="mt-5 max-w-[56ch] text-lg leading-relaxed text-[var(--ink-muted)]">
              {paragraph}
            </p>
          ))}
          <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-[var(--ink-muted)]">{legend}</p>
        </header>

        {blocks.map((block) => (
          <section key={block.id} aria-labelledby={blockId(block.id)} className="about-section">
            <h2 id={blockId(block.id)} className="display text-[1.75rem] text-[var(--ink-primary)] sm:text-[2rem]">
              {block.heading}
            </h2>
            <p className="mt-4 max-w-[68ch] text-base leading-[1.7] text-[var(--ink-muted)]">{block.summary}</p>
            <ol className="work-steps">
              {block.figures.map((figure) => (
                <Step key={figure.label} figure={figure} />
              ))}
            </ol>
          </section>
        ))}

        <section aria-labelledby="work-includes" className="about-section">
          <h2 id="work-includes" className="display text-[1.75rem] text-[var(--ink-primary)] sm:text-[2rem]">
            {includes.heading}
          </h2>
          <div className="mt-5 max-w-[68ch] space-y-4 text-base leading-[1.7] text-[var(--ink-muted)]">
            {includes.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section aria-label="Related pages" className="about-section">
          <p className="max-w-[68ch] text-base leading-[1.7] text-[var(--ink-muted)]">
            Read <a href={routeHref('/about')} className={LINK_CLASS}>About the solver</a> for how the answers are computed, or see{' '}
            <a href={routeHref('/next')} className={LINK_CLASS}>What's next</a> for what is being worked on.
          </p>
        </section>
      </article>
    </main>
  );
}
