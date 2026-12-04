export type TutorialStepId =
  | 'MOVE'
  | 'COARSE_JAW'
  | 'FINE_JAW'
  | 'LOCK'
  | 'FEEDBACK'
  | 'DONE';

export interface TutorialStep {
  id: TutorialStepId;
  title: string;
  instruction: string;
  hint: string;
}

const STEPS: Record<Exclude<TutorialStepId, 'DONE'>, TutorialStep> = {
  MOVE: {
    id: 'MOVE',
    title: 'STEP 1/4 // POSITION CALIPER',
    instruction: 'Move the caliper jaws over the plasma conduit.',
    hint: 'Use WASD / Arrow Keys or drag the caliper body.',
  },
  COARSE_JAW: {
    id: 'COARSE_JAW',
    title: 'STEP 2/4 // COARSE JAW ADJUSTMENT',
    instruction: 'Open or close the vernier jaws to match the target width.',
    hint: 'Press Q / E, scroll Mouse Wheel, or drag the movable jaw.',
  },
  FINE_JAW: {
    id: 'FINE_JAW',
    title: 'STEP 3/4 // 0.05 MM VERNIER PRECISION',
    instruction: 'Fine-tune the aperture to fit inside the permitted tolerance.',
    hint: 'Hold SHIFT + Q / E (or SHIFT + Wheel) for 0.05 mm steps.',
  },
  LOCK: {
    id: 'LOCK',
    title: 'STEP 4/4 // LOCK & CALIBRATE',
    instruction: 'Verify the live Vernier Readout matches the Target, then lock!',
    hint: 'Press SPACE or ENTER to clamp and route the conduit.',
  },
  FEEDBACK: {
    id: 'FEEDBACK',
    title: 'CALIBRATION RECORDED',
    instruction: 'Green = Verified Bay. Red/Cyan miss = Reject Bay & -1 Attempt.',
    hint: 'Complete the remaining conduits to clear Sector 01!',
  },
};

export class TutorialManager {
  step: TutorialStepId = 'MOVE';
  private enabled: boolean;
  private feedbackTimer = 0;

  constructor(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.step = 'DONE';
    }
  }

  get isActive(): boolean {
    return this.enabled && this.step !== 'DONE';
  }

  getCurrentStep(): TutorialStep | null {
    if (!this.isActive || this.step === 'DONE') return null;
    return STEPS[this.step];
  }

  skip(): void {
    this.step = 'DONE';
  }

  reset(): void {
    this.step = this.enabled ? 'MOVE' : 'DONE';
    this.feedbackTimer = 0;
  }

  onCaliperAligned(): void {
    if (this.step === 'MOVE') {
      this.step = 'COARSE_JAW';
    }
  }

  onJawAdjusted(isFine: boolean): void {
    if (this.step === 'COARSE_JAW') {
      this.step = isFine ? 'LOCK' : 'FINE_JAW';
    } else if (this.step === 'FINE_JAW' && isFine) {
      this.step = 'LOCK';
    }
  }

  onMeasureAttempted(): void {
    if (this.step === 'LOCK' || this.step === 'COARSE_JAW' || this.step === 'FINE_JAW') {
      this.step = 'FEEDBACK';
      this.feedbackTimer = 4.0;
    }
  }

  update(dt: number): void {
    if (this.step === 'FEEDBACK') {
      this.feedbackTimer -= dt;
      if (this.feedbackTimer <= 0) {
        this.step = 'DONE';
      }
    }
  }
}
