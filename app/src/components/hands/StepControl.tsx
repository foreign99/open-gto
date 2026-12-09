import '../../styles/hands.css';

interface StepControlProps {
  step: number;
  last: number;
  /** "Action 5 of 12", "Flop". */
  text: string;
  onStep: (step: number) => void;
}

/** Start, Back, Next, End and a slider over every step. The arrow keys do the same on the screen. */
export function StepControl({ step, last, text, onStep }: StepControlProps) {
  return (
    <div className="hand-steps" role="group" aria-label="Step through the hand">
      <div className="hand-steps-slider">
        <input
          type="range"
          className="hand-range focus-ring"
          min={0}
          max={last}
          value={step}
          aria-label="Step"
          aria-valuetext={text}
          onChange={(event) => onStep(Number(event.target.value))}
        />
        <output className="hand-steps-count font-num">{text}</output>
      </div>
      <div className="hand-steps-buttons">
        <button type="button" className="hand-step btn-quiet focus-ring" disabled={step === 0} onClick={() => onStep(0)}>
          Start
        </button>
        <button type="button" className="hand-step btn-quiet focus-ring" aria-keyshortcuts="ArrowLeft" disabled={step === 0} onClick={() => onStep(step - 1)}>
          Back
        </button>
        <button type="button" className="hand-step btn-metal focus-ring" aria-keyshortcuts="ArrowRight" disabled={step === last} onClick={() => onStep(step + 1)}>
          Next
        </button>
        <button type="button" className="hand-step btn-quiet focus-ring" disabled={step === last} onClick={() => onStep(last)}>
          End
        </button>
      </div>
    </div>
  );
}
