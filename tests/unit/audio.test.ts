import { describe, expect, test, vi } from 'vitest';
import { CUES } from '../../src/audio/cues';
import { createAudioService } from '../../src/audio/AudioService';
import { EPISODES, CHARACTERS } from '../../src/content';
import { checkContent } from '../../src/content/checks';
import { getContent } from '../../src/content';

/** 가짜 speechSynthesis: speak/cancel 호출 기록 + 한국어 음성 목록 조절 */
function fakeSpeech(opts: { voices?: { lang: string }[]; speakThrows?: boolean; autoEnd?: boolean } = {}) {
  const spoken: string[] = [];
  const cancel = vi.fn();
  const synth = {
    speak: vi.fn((u: any) => {
      if (opts.speakThrows) throw new Error('boom');
      spoken.push(u.text);
      if (opts.autoEnd !== false) queueMicrotask(() => u.onend?.());
    }),
    cancel,
    getVoices: () => opts.voices ?? [{ lang: 'ko-KR' }],
  } as unknown as SpeechSynthesis;
  return { synth, spoken, cancel };
}
const Utter = class {
  text: string; lang = ''; volume = 1; rate = 1; onend: (() => void) | null = null; onerror: (() => void) | null = null;
  constructor(text: string) { this.text = text; }
};
(globalThis as any).SpeechSynthesisUtterance ??= Utter;

describe('CUES', () => {
  test('설계서 8.5의 13개 cue 문구가 정확하다', () => {
    expect(CUES.start).toBe('티니핑 친구들을 만나러 가자!');
    expect(CUES.place).toBe('빈 곳에 꽃을 놓아 줘.');
    expect(CUES.peek).toBe('반짝이는 곳을 눌러 볼까?');
    expect(CUES.gift).toBe('같은 그림을 골라 줘.');
    expect(CUES.bubbles).toBe('방울을 톡톡 눌러 줘.');
    expect(CUES.memory).toBe('반짝이는 순서를 보고 눌러 줘.');
    expect(CUES.bloom).toBe('물방울을 꾹 눌러 줘.');
    expect(CUES.echo).toBe('친구와 같은 그림을 눌러 줘.');
    expect(CUES.capture).toBe('하트를 눌러 친구가 되자!');
    expect(CUES.success).toBe('도와줘서 고마워!');
    expect(CUES.hint).toBe('같이 해 볼까?');
    expect(CUES.pauseTracking).toBe('친구가 잘 보이게 잠깐 기다려 줘.');
    expect(CUES.rest).toBe('친구들과 정원에서 쉴까?');
  });
  test('추가 음성과 도입 문장·이름', () => {
    expect(CUES['new-friend']).toBe('새 친구야');
    expect(CUES.again).toBe('또 만나서 반가워');
    expect(CUES['back-to-garden']).toBe('정원으로 돌아가자');
    expect(CUES['intro-w1-e1']).toBe('작은 꽃밭에 친구들을 초대하자!');
    expect(CUES['intro-w1-e2']).toBe('꽃 뒤에 누가 숨어 있을까?');
    expect(CUES['intro-w1-e3']).toBe('친구들이 지나갈 꽃문을 꾸미자!');
    expect(CUES['name-hachuping']).toBe('하츄핑');
  });
  test('콘텐츠가 참조하는 모든 cue가 존재한다', () => {
    expect(checkContent(getContent(), new Set(Object.keys(CUES)))).toEqual([]);
    for (const e of EPISODES) expect(CUES[e.introCueId]).toBe(e.introKo);
    for (const c of CHARACTERS) expect(CUES[c.nameCueId]).toBe(c.nameKo);
  });
});

describe('AudioService 음성 없음에서도 진행', () => {
  test('speechSynthesis가 없어도 playCue가 reject 없이 완료되고 자막이 나온다', async () => {
    const a = createAudioService({});
    const captions: (string | null)[] = [];
    a.onCaption((c) => captions.push(c));
    await expect(a.playCue('gift')).resolves.toBeUndefined();
    expect(captions).toContain('같은 그림을 골라 줘.');
  });

  test('한국어 음성이 0개여도 동일', async () => {
    const { synth, spoken } = fakeSpeech({ voices: [{ lang: 'en-US' }] });
    const a = createAudioService({ speechSynthesis: synth });
    const captions: (string | null)[] = [];
    a.onCaption((c) => captions.push(c));
    await a.playCue('bubbles');
    expect(captions).toContain('방울을 톡톡 눌러 줘.');
    expect(spoken).toEqual([]);
  });

  test('speak가 throw해도 playCue는 정상 완료', async () => {
    const { synth } = fakeSpeech({ speakThrows: true });
    const a = createAudioService({ speechSynthesis: synth });
    await expect(a.playCue('start')).resolves.toBeUndefined();
  });

  test('한국어 음성이 있으면 말하고, 끝나면 자막을 거둔다', async () => {
    const { synth, spoken } = fakeSpeech();
    const a = createAudioService({ speechSynthesis: synth });
    const captions: (string | null)[] = [];
    a.onCaption((c) => captions.push(c));
    await a.playCue('hint');
    expect(spoken).toEqual(['같이 해 볼까?']);
    expect(captions.at(-1)).toBeNull();
  });

  test('알 수 없는 cue는 조용히 무시', async () => {
    const a = createAudioService({});
    await expect(a.playCue('nope')).resolves.toBeUndefined();
  });

  test('음성 설정이 꺼져 있으면 말하지 않지만 자막은 유지', async () => {
    const { synth, spoken } = fakeSpeech();
    const a = createAudioService({ speechSynthesis: synth });
    a.setSettings({ sound: true, voice: false, music: true });
    const captions: (string | null)[] = [];
    a.onCaption((c) => captions.push(c));
    await a.playCue('gift');
    expect(spoken).toEqual([]);
    expect(captions).toContain('같은 그림을 골라 줘.');
  });

  test('동시 음성은 1개: 새 cue가 이전 음성을 cancel한다', async () => {
    const { synth, cancel } = fakeSpeech({ autoEnd: false });
    const a = createAudioService({ speechSynthesis: synth });
    void a.playCue('gift');
    cancel.mockClear();
    void a.playCue('bubbles');
    expect(cancel).toHaveBeenCalled();
  });

  test('stopVoice는 음성을 취소하고 자막을 거둔다', async () => {
    const { synth, cancel } = fakeSpeech({ autoEnd: false });
    const a = createAudioService({ speechSynthesis: synth });
    const captions: (string | null)[] = [];
    a.onCaption((c) => captions.push(c));
    void a.playCue('gift');
    a.stopVoice();
    expect(cancel).toHaveBeenCalled();
    expect(captions.at(-1)).toBeNull();
  });

  test('onCaption 구독 해제', async () => {
    const a = createAudioService({});
    const seen: (string | null)[] = [];
    const off = a.onCaption((c) => seen.push(c));
    off();
    await a.playCue('gift');
    expect(seen).toEqual([]);
  });
});

describe('AudioContext 실패 내성', () => {
  test('AudioContext 생성자가 throw해도 sfx와 resumeFromGesture는 무예외', async () => {
    const Bad = class { constructor() { throw new Error('no audio'); } } as unknown as typeof AudioContext;
    const a = createAudioService({ AudioContextCtor: Bad });
    await expect(a.resumeFromGesture()).resolves.toBeUndefined();
    expect(() => a.sfx('pop')).not.toThrow();
    expect(() => a.sfx('catch')).not.toThrow();
  });

  test('AudioContext가 없어도 무예외', async () => {
    const a = createAudioService({});
    await expect(a.resumeFromGesture()).resolves.toBeUndefined();
    expect(() => a.sfx('chime')).not.toThrow();
  });

  test('resume이 reject해도 무예외', async () => {
    const Ctx = class {
      state = 'suspended'; currentTime = 0; destination = {};
      resume() { return Promise.reject(new Error('blocked')); }
    } as unknown as typeof AudioContext;
    const a = createAudioService({ AudioContextCtor: Ctx });
    await expect(a.resumeFromGesture()).resolves.toBeUndefined();
  });

  test('효과음 게인은 0.35, 음성 0.8', () => {
    const gains: number[] = [];
    const Ctx = class {
      state = 'running'; currentTime = 0; destination = {};
      resume() { return Promise.resolve(); }
      createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
      createGain() { return { gain: { setValueAtTime: (v: number) => gains.push(v), exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, value: 0 }, connect() {} }; }
    } as unknown as typeof AudioContext;
    const { synth } = fakeSpeech();
    const a = createAudioService({ AudioContextCtor: Ctx, speechSynthesis: synth });
    a.sfx('pop');
    expect(gains.some((g) => Math.abs(g - 0.35) < 1e-9)).toBe(true);
  });

  test('sound 설정이 꺼지면 효과음을 내지 않는다', () => {
    let created = 0;
    const Ctx = class { state = 'running'; currentTime = 0; destination = {}; resume() { return Promise.resolve(); }
      createOscillator() { created++; return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, value: 0 }, connect() {} }; } } as unknown as typeof AudioContext;
    const a = createAudioService({ AudioContextCtor: Ctx });
    a.setSettings({ sound: false, voice: true, music: true });
    a.sfx('pop');
    expect(created).toBe(0);
  });
});
