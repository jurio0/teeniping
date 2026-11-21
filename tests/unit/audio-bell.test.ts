import { describe, expect, test } from 'vitest';
import { createAudioService, type AudioSettings } from '../../src/audio/AudioService';
import { bellCue } from '../../src/core/catch/ring';

/** 노드 값을 기록하는 가짜 AudioContext */
function fakeCtx() {
  const oscs: { type: string; freqs: number[]; started: boolean; stopped: boolean }[] = [];
  const gains: { values: number[] }[] = [];
  class Ctx {
    currentTime = 0;
    state = 'running';
    destination = {};
    resume = async () => {};
    createOscillator() {
      const o = { type: 'sine', freqs: [] as number[], started: false, stopped: false, frequency: { setValueAtTime: (f: number) => void o.freqs.push(f) }, connect() {}, start: () => void (o.started = true), stop: () => void (o.stopped = true) };
      oscs.push(o);
      return o;
    }
    createGain() {
      const g = { values: [] as number[], gain: { setValueAtTime: (v: number) => void g.values.push(v), exponentialRampToValueAtTime: () => {}, linearRampToValueAtTime: () => {} }, connect() {} };
      gains.push(g);
      return g;
    }
  }
  return { Ctor: Ctx as unknown as typeof AudioContext, oscs, gains };
}
const ON: AudioSettings = { sound: true, voice: true, music: true };
const peakVolume = (g: { values: number[] }[]) => Math.max(...g.flatMap((x) => x.values));
const topPitch = (o: { freqs: number[] }[]) => Math.min(...o.flatMap((x) => x.freqs));

describe('bell — 쥬얼스타폰 종소리', () => {
  test('소리 설정이 꺼져 있으면 아무것도 합성하지 않는다', () => {
    const f = fakeCtx();
    const a = createAudioService({ AudioContextCtor: f.Ctor });
    a.setSettings({ ...ON, sound: false });
    a.bell!(1);
    expect(f.oscs).toHaveLength(0);
  });
  test('켜져 있으면 사인 두 개(배음 비율 1:2.76)를 울린다', () => {
    const f = fakeCtx();
    const a = createAudioService({ AudioContextCtor: f.Ctor });
    a.bell!(0.5);
    expect(f.oscs).toHaveLength(2);
    expect(f.oscs.every((o) => o.type === 'sine' && o.started && o.stopped)).toBe(true);
    const [base, over] = f.oscs.map((o) => o.freqs[0]!);
    expect(over! / base!).toBeCloseTo(2.76, 5);
    expect(base).toBeCloseTo(bellCue(0.5).pitchHz, 5);
  });
  test('세기가 클수록 음이 높고 음량이 크다 (단조)', () => {
    const levels = [0.1, 0.4, 0.7, 1];
    const pitch: number[] = [], vol: number[] = [];
    for (const s of levels) {
      const f = fakeCtx();
      createAudioService({ AudioContextCtor: f.Ctor }).bell!(s);
      pitch.push(f.oscs[0]!.freqs[0]!);
      vol.push(peakVolume(f.gains));
    }
    for (let i = 1; i < levels.length; i++) {
      expect(pitch[i]!).toBeGreaterThan(pitch[i - 1]!);
      expect(vol[i]!).toBeGreaterThan(vol[i - 1]!);
    }
  });
  test('음량 = 0.15 + 0.5 × 세기 (배음은 그 절반)', () => {
    const f = fakeCtx();
    createAudioService({ AudioContextCtor: f.Ctor }).bell!(0.6);
    expect(f.gains[0]!.values[0]).toBeCloseTo(0.15 + 0.5 * 0.6, 5);
    expect(f.gains[1]!.values[0]).toBeCloseTo((0.15 + 0.5 * 0.6) / 2, 5);
  });
  test('세기가 0이거나 이상한 값이면 소리를 내지 않는다', () => {
    for (const s of [0, -1, NaN, Infinity]) {
      const f = fakeCtx();
      createAudioService({ AudioContextCtor: f.Ctor }).bell!(s);
      expect(f.oscs, `세기 ${s}`).toHaveLength(0);
    }
  });
  test('AudioContext를 만들 수 없거나 노드 생성이 실패해도 던지지 않는다', () => {
    expect(() => createAudioService({}).bell!(1)).not.toThrow();
    const Boom = class { constructor() { throw new Error('no audio'); } } as unknown as typeof AudioContext;
    expect(() => createAudioService({ AudioContextCtor: Boom }).bell!(1)).not.toThrow();
    const Bad = class { currentTime = 0; destination = {}; createOscillator() { throw new Error('x'); } } as unknown as typeof AudioContext;
    expect(() => createAudioService({ AudioContextCtor: Bad }).bell!(1)).not.toThrow();
  });
});

describe('vibrate', () => {
  const withNav = (nav: unknown, fn: () => void) => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: nav });
    try { fn(); } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); }
  };
  test('소리 설정이 켜져 있고 navigator.vibrate가 있을 때만 진동한다', () => {
    const calls: number[] = [];
    withNav({ vibrate: (ms: number) => (calls.push(ms), true) }, () => {
      const a = createAudioService({});
      a.setSettings(ON);
      a.vibrate!(40);
      a.setSettings({ ...ON, sound: false });
      a.vibrate!(40);
    });
    expect(calls).toEqual([40]);
  });
  test('vibrate가 없거나 던져도, 길이가 0 이하여도 던지지 않는다', () => {
    const calls: number[] = [];
    withNav({}, () => expect(() => createAudioService({}).vibrate!(40)).not.toThrow());
    withNav({ vibrate: () => { throw new Error('x'); } }, () => expect(() => createAudioService({}).vibrate!(40)).not.toThrow());
    withNav({ vibrate: (ms: number) => (calls.push(ms), true) }, () => { createAudioService({}).vibrate!(0); createAudioService({}).vibrate!(NaN); });
    expect(calls).toEqual([]);
  });
});

describe('새 효과음', () => {
  test("sfx('absorb')는 소리가 켜져 있을 때만 난다", () => {
    const f = fakeCtx();
    const a = createAudioService({ AudioContextCtor: f.Ctor });
    a.sfx('absorb');
    expect(f.oscs.length).toBeGreaterThan(0);
    const g = fakeCtx();
    const b = createAudioService({ AudioContextCtor: g.Ctor });
    b.setSettings({ ...ON, sound: false });
    b.sfx('absorb');
    expect(g.oscs).toHaveLength(0);
  });
});
void topPitch;
