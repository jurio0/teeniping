import { InactivityTracker } from '../hints';
import { mulberry32, seededShuffle } from '../rng';
import type { Shape } from '../types';
import type { MiniAction, MiniParams, MiniResult, MiniSession } from './types';

export interface EchoView {
  phase: 'showing' | 'input' | 'reacting';
  shown: Shape | null;
  step: number;
  steps: number;
  options: { id: Shape; enlarged: boolean }[];
  hintStage: number;
  done: boolean;
}

const STEPS = [1, 2, 3, 3] as const;
const OPTIONS = [1, 2, 2, 3] as const;
const SHOW_MS = 900;
const REACT_MS = 450;

const SHAPES: Shape[] = ['star', 'heart', 'note'];

/**
 * 친구가 보여 주는 판을 따라 누르기. 박자 제한 없음, 마이크/신체 동작 없음.
 * 한 encounter 안에서 모양의 의미는 바뀌지 않는다.
 */
export function createEcho(p: MiniParams): MiniSession<EchoView> {
  const rng = mulberry32(p.seed);
  const steps = STEPS[p.level];
  const optionCount = OPTIONS[p.level];
  const pool = SHAPES.includes(p.shape) ? SHAPES : [p.shape, ...SHAPES];
  const sequence: Shape[] = [p.shape];
  while (sequence.length < steps) {
    const prev = sequence[sequence.length - 1];
    const choices = pool.filter((s) => s !== prev);
    sequence.push(choices[Math.floor(rng() * choices.length)]!);
  }
  const optionSets: Shape[][] = sequence.map((correct) => {
    const rest = seededShuffle(pool.filter((s) => s !== correct), rng).slice(0, optionCount - 1);
    return seededShuffle([correct, ...rest], rng);
  });

  // 입력 단계에서만 센다: 5초 시선 유도, 10초 시범, 15초 더 쉬운 입력
  const tracker = new InactivityTracker([5000, 10000, 15000]);
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
  let step = 0;
  let phase: EchoView['phase'] = 'showing';
  let timer = SHOW_MS;
  let options: Shape[] = [...optionSets[0]!];
  let wrong = 0;
  let enlarged = false;
  let helpOnly = false;
  let done = false;

  const correct = (): Shape => sequence[step]!;
  const onlyCorrect = (): void => {
    options = options.filter((o) => o === correct());
  };
  const startShowing = (): void => {
    phase = 'showing';
    timer = SHOW_MS;
  };
  function beginStep(): void {
    options = [...optionSets[step]!];
    wrong = 0;
    enlarged = false;
    if (helpOnly) onlyCorrect();
    startShowing();
  }

  const session: MiniSession<EchoView> = {
    kind: 'echo',
    view: () => ({
      phase,
      shown: done ? null : correct(),
      step,
      steps,
      options: options.map((id) => ({ id, enlarged: enlarged && id === correct() })),
      hintStage: tracker.stage,
      done,
    }),
    act(a: MiniAction) {
      if (done) return;
      if (a.type === 'help' && phase === 'input') {
        result.manualAssist = true;
        helpOnly = true;
        onlyCorrect();
        tracker.reset();
        return;
      }
      if (a.type !== 'choose' || phase !== 'input') return;
      tracker.reset();
      if (a.optionId === correct()) {
        phase = 'reacting';
        timer = REACT_MS;
        return;
      }
      if (!options.includes(a.optionId as Shape)) return;
      result.errors++;
      wrong++;
      if (wrong === 2) enlarged = true;
      if (wrong >= 3) onlyCorrect();
      startShowing();
    },
    tick(dtMs: number) {
      if (done) return;
      if (phase === 'input') {
        tracker.setCounting(true);
        tracker.tick(dtMs);
        if (tracker.stage >= 1) result.hintUsed = true;
        if (tracker.stage >= 3) {
          result.autoAssist = true;
          helpOnly = true;
          onlyCorrect();
        }
        return;
      }
      timer -= dtMs;
      if (timer > 0) return;
      if (phase === 'showing') {
        phase = 'input';
        tracker.reset();
      } else {
        step++;
        if (step >= steps) {
          done = true;
          return;
        }
        beginStep();
      }
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution: () => (phase === 'input' ? [{ type: 'choose', optionId: correct() }] : []),
  };
  return session;
}
