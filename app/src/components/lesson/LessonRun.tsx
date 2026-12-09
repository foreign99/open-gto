import type { Lesson } from '@schema/lesson.types';
import type { TableFormat } from '@schema/preflop.types';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import type { LessonLink } from '@schema/lesson.types';
import { currentQuestion, isLastAnswer, runOutcome, type RunOutcome, type RunState } from '../../lib/lesson-run';
import { stepLinkTarget } from '../../lib/lesson-links';
import { requestSection } from '../../shell/pending-section';
import { SlimNote } from '../../shell/SlimNote';
import { TruthChip } from '../truth/TruthChip';
import { StepBar } from './StepBar';
import { UnavailableStep } from './UnavailableStep';
import { useLessonRun, type LessonRunApi } from './useLessonRun';
import { questionWidgetFor, stepWidgetFor } from './widgets';
import '../../styles/lesson.css';

/** A link the lesson screen is given: where it goes, its words, and what to do when it is followed. */
export interface LinkSpec {
  href: string;
  label: string;
  onNavigate?: () => void;
}

interface LessonRunProps {
  lesson: Lesson;
  format: TableFormat;
  /** The back link in the top strip. */
  back: LinkSpec;
  /** The two links of the done screen. `all` is left out when `main` already goes to the lessons. */
  finish: { main: LinkSpec; all?: LinkSpec };
  onPassed: () => void;
  /** True when the pass could not be written to this browser. */
  saveFailed: boolean;
}

function NavLink({ link, className }: { link: LinkSpec; className: string }) {
  return (
    <a href={link.href} onClick={link.onNavigate} className={`${className} focus-ring lesson-btn`}>
      {link.label}
    </a>
  );
}

function Strip({ back, api }: { back: LinkSpec; api: LessonRunApi }) {
  const canSkip = api.run.phase === 'steps' && api.run.step === 0;
  return (
    <div className="lesson-strip panel">
      <a href={back.href} onClick={back.onNavigate} className="lesson-back focus-ring">
        <ArrowLeft aria-hidden="true" strokeWidth={1.75} />
        <span>{back.label}</span>
      </a>
      <StepBar state={api.run} />
      {canSkip && (
        <button type="button" onClick={api.skipSteps} className="btn-quiet focus-ring lesson-skip">
          I know this: take the questions
        </button>
      )}
    </div>
  );
}

function FeedbackLine({ api }: { api: LessonRunApi }) {
  const { feedback } = api;
  return (
    <div className="lesson-fb" aria-live="polite" aria-atomic="true">
      {feedback && (
        <>
          <p className="lesson-fb-line" data-tone={feedback.tone}>
            {feedback.tone === 'ok' ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            <span>{feedback.text}</span>
          </p>
          {feedback.note && <p className="lesson-fb-note">{feedback.note}</p>}
        </>
      )}
    </div>
  );
}

/** The link under a text step's words. The page it goes to opens at the named section. */
function StepLink({ link }: { link: LessonLink }) {
  const target = stepLinkTarget(link);
  return (
    <a href={target.href} onClick={() => requestSection(target.section)} className="focus-ring lesson-step-link">
      {target.label}
    </a>
  );
}

function StepPart({ lesson, format, api }: { lesson: Lesson; format: TableFormat; api: LessonRunApi }) {
  const { run } = api;
  const step = lesson.steps[run.step];
  const Widget = stepWidgetFor(step);
  const isLast = run.step === run.stepCount - 1;
  const number = String(run.step + 1).padStart(2, '0');
  return (
    <>
      <div className="lesson-txt">
        <h2 ref={api.headingRef} tabIndex={-1} className="lesson-heading">
          <span className="lesson-no" aria-hidden="true">
            {number}
          </span>
          <span className="sr-only">{`Step ${run.step + 1} of ${run.stepCount}. `}</span>
          {step.heading}
        </h2>
        <p className="lesson-text">{step.text}</p>
        {step.kind === 'text' && step.link && <StepLink link={step.link} />}
        {step.kind !== 'text' && <p className="lesson-ask">{step.ask}</p>}
      </div>
      {Widget ? (
        <Widget key={api.turn} step={step} format={format} onFeedback={api.setFeedback} onSolved={api.markSolved} />
      ) : (
        <UnavailableStep kind={step.kind} onSkip={api.continueStep} />
      )}
      <FeedbackLine api={api} />
      <div className="lesson-cont">
        <button
          type="button"
          onClick={api.continueStep}
          disabled={step.kind !== 'text' && !api.solved}
          className="btn-metal focus-ring lesson-btn lesson-btn-main"
        >
          {isLast ? 'Go to the questions' : 'Continue'}
          <ArrowRight aria-hidden="true" strokeWidth={1.75} />
        </button>
      </div>
    </>
  );
}

function questionLabel(run: RunState, index: number): string {
  const again = run.marks[index] === 'bad' && !run.answered;
  return `Question ${index + 1} of ${run.marks.length}${again ? ', again' : ''}`;
}

function QuestionPart({ format, api }: { format: TableFormat; api: LessonRunApi }) {
  const { run } = api;
  const index = currentQuestion(run);
  if (index === undefined) return null;
  const question = api.questions[index];
  const Widget = questionWidgetFor(question);
  return (
    <>
      <div className="lesson-txt">
        <h2 ref={api.headingRef} tabIndex={-1} className="lesson-heading lesson-question">
          <span className="lesson-eyebrow eyebrow">
            {questionLabel(run, index)}
            <span className="sr-only">. </span>
          </span>
          {question.ask}
        </h2>
      </div>
      {Widget && <Widget key={api.turn} question={question} format={format} onAnswer={api.answer} onSkip={api.skip} />}
      <FeedbackLine api={api} />
      <div className="lesson-cont">
        {run.answered && (
          <button type="button" onClick={api.next} className="btn-metal focus-ring lesson-btn lesson-btn-main">
            {isLastAnswer(run) ? 'Finish' : 'Next question'}
            <ArrowRight aria-hidden="true" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </>
  );
}

const DONE_LINES: Readonly<Record<RunOutcome, string>> = {
  passed: 'You answered every question right.',
  read: 'You have read this lesson. Its questions are not available yet.',
  skipped: 'You skipped questions whose charts are not ready yet, so this lesson is read but not passed.',
};

/** The line under "Lesson done". Only a pass says the questions were answered. */
export function doneLine(outcome: RunOutcome): string {
  return DONE_LINES[outcome];
}

function DonePart({ api, finish, saveFailed }: { api: LessonRunApi; finish: LessonRunProps['finish']; saveFailed: boolean }) {
  const outcome = runOutcome(api.run) ?? 'read';
  const passed = outcome === 'passed';
  return (
    <>
      <div className="lesson-txt">
        <span className="lesson-done-mark" aria-hidden="true">
          <Check strokeWidth={2.25} />
        </span>
        <h2 ref={api.headingRef} tabIndex={-1} className="lesson-heading">
          Lesson done
        </h2>
        <p className="lesson-text">
          {doneLine(outcome)}
        </p>
      </div>
      <div className="lesson-cont lesson-cont-done">
        <NavLink link={finish.main} className="btn-metal lesson-btn-main" />
        {finish.all && <NavLink link={finish.all} className="btn-quiet" />}
      </div>
      {passed && saveFailed && (
        <SlimNote role="status" className="lesson-save-note">
          Your progress could not be saved in this browser, so this lesson will not show as done later.
        </SlimNote>
      )}
    </>
  );
}

/**
 * One lesson from the first step to the done screen: the top strip, the title and the body.
 * It owns the run (`useLessonRun`) and draws whichever part the run is in.
 */
export function LessonRun({ lesson, format, back, finish, onPassed, saveFailed }: LessonRunProps) {
  const api = useLessonRun(lesson, format, onPassed);
  const { phase } = api.run;
  return (
    <div className="lesson">
      <Strip back={back} api={api} />
      <div className="lesson-title">
        <h1 className="display">{lesson.title}</h1>
        <TruthChip truth={lesson.truth} />
      </div>
      <div className="lesson-body" data-phase={phase}>
        {phase === 'steps' && <StepPart lesson={lesson} format={format} api={api} />}
        {phase === 'questions' && <QuestionPart format={format} api={api} />}
        {phase === 'done' && <DonePart api={api} finish={finish} saveFailed={saveFailed} />}
      </div>
    </div>
  );
}
