import { InactivityTracker } from '../hints';
import { mulberry32, seededShuffle } from '../rng';
import type { Shape } from '../types';
import type { MiniAction, MiniParams, MiniResult, MiniSession } from './types';

export interface GiftView {
  requests: Shape[];
  index: number;
  options: { id: Shape }[];
  prompt: string | null;
  pulse: boolean;
  hintStage: number;
  /** 10초 힌트 단계에서 가리키는 정답 선택지 */
  hintTarget: Shape | null;
  demoing: boolean;
  done: boolean;
}

const POOL: Shape[] = ['heart', 'star', 'flower'];
const REQUESTS = [1, 1, 2, 3] as const;
const OPTIONS = [1, 2, 2, 3] as const;
const DEMO_MS = 1500;
const PULSE_MS = 600;

export function createGift(p: MiniParams): MiniSession<GiftView> {
  const rng = mulberry32(p.seed);
  const requestCount = REQUESTS[p.level];
  const optionCount = OPTIONS[p.level];
  const rest = seededShuffle(POOL.filter((s) => s !== p.shape), rng).slice(0, requestCount - 1);
  const requests: Shape[] = [p.shape, ...rest];

  const optionSets: Shape[][] = requests.map((correct) => {
    const distractors = seededShuffle(POOL.filter((s) => s !== correct), rng).slice(0, optionCount - 1);
    return seededShuffle([correct, ...distractors], rng);
  });

  const tracker = new InactivityTracker([5000, 10000, 15000]);
  const result: MiniResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
  let index = 0;
  let options: Shape[] = [...optionSets[0]!];
  let wrongCount = 0;
  let prompt: string | null = null;
  let pulseLeft = 0;
  let demoLeft = p.demo ? DEMO_MS : 0;
  let done = false;

  const correct = (): Shape => requests[index]!;
  const keepOnlyCorrect = (): void => {
    options = options.filter((o) => o === correct());
  };

  function afterInput(): void {
    tracker.reset();
  }

  const session: MiniSession<GiftView> = {
    kind: 'gift',
    view: () => ({
      requests: [...requests],
      index,
      options: options.map((id) => ({ id })),
      prompt,
      pulse: pulseLeft > 0,
      hintStage: tracker.stage,
      hintTarget: tracker.stage === 2 ? correct() : null,
      demoing: demoLeft > 0,
      done,
    }),
    act(a: MiniAction) {
      if (done || demoLeft > 0) return;
      if (a.type === 'help') {
        result.manualAssist = true;
        keepOnlyCorrect();
        afterInput();
        return;
      }
      if (a.type !== 'choose') return;
      afterInput();
      if (a.optionId === correct()) {
        index++;
        if (index >= requests.length) {
          done = true;
          return;
        }
        options = [...optionSets[index]!];
        wrongCount = 0;
        prompt = null;
        pulseLeft = 0;
        return;
      }
      if (!options.includes(a.optionId as Shape)) return;
      result.errors++;
      wrongCount++;
      if (wrongCount === 1) {
        prompt = '이 그림을 찾아볼까?';
        pulseLeft = PULSE_MS;
      } else if (wrongCount === 2) {
        options = options.filter((o) => o !== a.optionId);
      } else {
        keepOnlyCorrect();
      }
    },
    tick(dtMs: number) {
      if (done) return;
      if (demoLeft > 0) {
        demoLeft -= dtMs;
        if (demoLeft <= 0) demoLeft = 0;
        return; // 시범 시간(과 남는 시간)은 무응답으로 세지 않는다
      }
      if (pulseLeft > 0) pulseLeft = Math.max(0, pulseLeft - dtMs);
      tracker.tick(dtMs);
      const stage = tracker.stage;
      if (stage >= 1) result.hintUsed = true;
      if (stage >= 3) {
        result.autoAssist = true;
        keepOnlyCorrect();
      }
    },
    get done() {
      return done;
    },
    result: () => ({ ...result }),
    debugSolution: () => requests.slice(index).map((r) => ({ type: 'choose', optionId: r }) as MiniAction),
  };
  return session;
}
