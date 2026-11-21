import { CUES } from './cues';
import { bellCue } from '../core/catch/ring';

/** 설계서 8.5의 상대 게인 */
const GAIN = { sfx: 0.35, voice: 0.8 } as const;

export type SfxName = 'pop' | 'chime' | 'water' | 'success' | 'catch' | 'absorb';

export interface AudioSettings {
  sound: boolean;
  voice: boolean;
  music: boolean;
}

export interface AudioService {
  resumeFromGesture(): Promise<void>;
  /** 항상 자막 콜백을 호출한다. 음성이 없거나 실패해도 reject하지 않는다. 동시 음성은 1개. */
  playCue(id: string): Promise<void>;
  stopVoice(): void;
  sfx(name: SfxName): void;
  /** 쥬얼스타폰의 종소리. strength 0..1이 클수록 크고 높다. 소리 설정이 꺼져 있거나 실패하면 아무 일도 없다 */
  bell?(strength: number): void;
  /** 짧은 진동. navigator.vibrate가 있고 소리 설정이 켜져 있을 때만. 실패해도 아무 일도 없다 */
  vibrate?(ms: number): void;
  setSettings(s: AudioSettings): void;
  onCaption(cb: (text: string | null) => void): () => void;
}

export interface AudioEnv {
  speechSynthesis?: SpeechSynthesis;
  AudioContextCtor?: typeof AudioContext;
}

const NOTES: Record<SfxName, { freqs: number[]; type: OscillatorType; step: number; dur: number }> = {
  pop: { freqs: [660, 880], type: 'sine', step: 0.05, dur: 0.12 },
  chime: { freqs: [784, 988, 1175], type: 'triangle', step: 0.09, dur: 0.25 },
  water: { freqs: [400, 520, 640], type: 'sine', step: 0.07, dur: 0.15 },
  success: { freqs: [523, 659, 784, 1047], type: 'triangle', step: 0.1, dur: 0.3 },
  catch: { freqs: [523, 784, 1047, 1319], type: 'sine', step: 0.12, dur: 0.4 },
  // 폰으로 빨려 드는 소리: 올라가는 짧은 반짝임
  absorb: { freqs: [988, 1175, 1568, 1976], type: 'triangle', step: 0.07, dur: 0.22 },
};

/** 종소리 배음 비율 (금속 종처럼 정수배가 아닌 배음) */
const BELL_OVERTONE = 2.76;
const BELL_DECAY_S = 0.7;

export function createAudioService(env: AudioEnv = {}): AudioService {
  const synth = env.speechSynthesis;
  const Ctor = env.AudioContextCtor;
  let ctx: AudioContext | null = null;
  let ctxFailed = false;
  let settings: AudioSettings = { sound: true, voice: true, music: true };
  const listeners = new Set<(t: string | null) => void>();
  let playToken = 0;

  const emit = (text: string | null): void => listeners.forEach((cb) => cb(text));

  function context(): AudioContext | null {
    if (ctx || ctxFailed || !Ctor) return ctx;
    try {
      ctx = new Ctor();
    } catch {
      ctxFailed = true;
    }
    return ctx;
  }

  function hasKoreanVoice(): boolean {
    try {
      return !!synth && synth.getVoices().some((v) => v.lang?.toLowerCase().startsWith('ko'));
    } catch {
      return false;
    }
  }

  function cancelSpeech(): void {
    try {
      synth?.cancel();
    } catch {
      /* 무시 */
    }
  }

  return {
    async resumeFromGesture() {
      try {
        const c = context();
        if (c && c.state === 'suspended') await c.resume();
      } catch {
        /* 오디오가 막혀도 게임은 계속된다 */
      }
    },

    playCue(id: string): Promise<void> {
      const text = CUES[id];
      if (text === undefined) return Promise.resolve();
      const token = ++playToken;
      cancelSpeech(); // 이전 음성을 끊는다 (동시 음성 1개)
      emit(text); // 자막은 항상 표시

      if (!settings.voice || !synth || !hasKoreanVoice()) {
        // 음성이 없으면 자막을 잠깐 보여 주고 거둔다
        const hold = setTimeout(() => {
          if (token === playToken) emit(null);
        }, Math.min(4000, 1200 + text.length * 120));
        (hold as unknown as { unref?: () => void }).unref?.();
        return Promise.resolve();
      }

      return new Promise<void>((resolve) => {
        const finish = (): void => {
          if (token === playToken) emit(null);
          resolve();
        };
        try {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'ko-KR';
          u.volume = GAIN.voice;
          u.onend = finish;
          u.onerror = finish;
          synth.speak(u);
        } catch {
          finish();
        }
      });
    },

    stopVoice() {
      playToken++;
      cancelSpeech();
      emit(null);
    },

    sfx(name: SfxName) {
      if (!settings.sound) return;
      try {
        const c = context();
        if (!c) return;
        const { freqs, type, step, dur } = NOTES[name];
        const t0 = c.currentTime;
        freqs.forEach((f, i) => {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(f, t0 + i * step);
          gain.gain.setValueAtTime(GAIN.sfx, t0 + i * step);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + i * step + dur);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t0 + i * step);
          osc.stop(t0 + i * step + dur);
        });
      } catch {
        /* 효과음 실패는 게임에 영향을 주지 않는다 */
      }
    },

    bell(strength: number) {
      if (!settings.sound) return;
      const cue = bellCue(strength);
      if (cue.pitchHz <= 0) return; // 세기 0·이상한 값은 조용하다
      try {
        const c = context();
        if (!c) return;
        const t0 = c.currentTime;
        const volume = 0.15 + 0.5 * Math.min(1, Math.max(0, strength));
        [{ f: cue.pitchHz, v: volume }, { f: cue.pitchHz * BELL_OVERTONE, v: volume / 2 }].forEach(({ f, v }) => {
          const osc = c.createOscillator();
          const gain = c.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, t0);
          gain.gain.setValueAtTime(v, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + BELL_DECAY_S);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t0);
          osc.stop(t0 + BELL_DECAY_S);
        });
      } catch {
        /* 종소리 실패는 게임에 영향을 주지 않는다 */
      }
    },

    vibrate(ms: number) {
      if (!settings.sound || !(ms > 0)) return;
      try {
        navigator.vibrate?.(ms);
      } catch {
        /* 진동 실패는 무시 */
      }
    },

    setSettings(s: AudioSettings) {
      settings = s;
      if (!s.voice) cancelSpeech();
    },

    onCaption(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
  };
}
