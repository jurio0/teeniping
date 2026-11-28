import type { AudioService } from '../audio/AudioService';
import { GAME_CONFIG } from '../core/config';
import { clampDt } from '../core/clock';
import { acceptLevelOffer } from '../core/difficulty';
import { planEncounter } from '../core/encounterPlanner';
import * as gardenOps from '../core/garden';
import { reduce, initialAppState, type AppEvent, type AppState, type PauseReason } from '../core/gameReducer';
import { InactivityTracker } from '../core/hints';
import { createHeartDraw, createMiniGame, type MiniAction, type MiniSession } from '../core/minigames';
import type { HeartDrawView } from '../core/minigames/heartDraw';
import { applyCatch, applyFinish, beginPetalRedemption, cancelPendingReward, choosePendingReward, recoverOnBoot, setHuntLevel, startHunt } from '../core/progression';
import { HUNT_COUNT } from '../core/hunt/config';
import { abandonEncounter, createHunt, finishEncounter, help as huntHelp, hide as huntHide, startSeeking, tapFriend, tick as huntTick, undoHide, type HuntSession } from '../core/hunt/hunt';
import { pickFriendsForRound } from '../core/hunt/hiding';
import type { HuntLevel } from '../core/hunt/types';
import { MSG, arrowForSession, emptyUi, nearestUnfound, sessionForRun, slotsForRun, type HuntUiView } from './huntFlow';
import { bellCue, createBellClock, createCatchSession, nextAttempt, ringStrength, type CatchSession } from '../core/catch';
import { HUNT_LEVELS } from '../core/hunt/config';
import { CATCH } from '../core/catch/config';
import { bellHitsShadow, pickWorldFriend, worldFriendRect } from '../xr/worldPick';
import type { ScreenRect } from '../render/ScenePort';
import { createDefaultSave } from '../core/saveSchema';
import { newlyUnlockedSeason } from '../core/collection';
import { newlyUnlockedItems, selectPhoneStyle, type PhoneStyle, type StyleItem } from '../core/phoneStyle';
import type { SeasonId } from '../content/roster';
import type { EncounterPlan, GameContent, MiniResult, SaveV1 } from '../core/types';
import type { ScenePort, StageModel } from '../render/ScenePort';
import { SaveFailedError, claimWriter, type SaveRepository } from '../storage/SaveRepository';
import type { ARRuntime, ARRuntimeEvent, ARSupport } from './ports';

export interface ControllerDeps {
  repo: SaveRepository;
  content: GameContent;
  audio: AudioService;
  ar: ARRuntime | null;
  now: () => number;
  newId: () => string;
  newSeed: () => number;
  /** 다른 창과의 쓰기 충돌을 막는 single-writer 확인. 기본은 BroadcastChannel 기반 claimWriter */
  claimWriter?: () => Promise<boolean>;
}

/** 일시적인 안내 (아이 화면) */
export type Notice = null | 'rest' | 'tracking';
/**
 * 저장소 상태. 일시적 안내에 덮어쓰이지 않고, 해결될 때까지 보호자에게 복구 수단을 보여 준다.
 * corrupt: 읽을 수 없는 기록이 있음(절대 덮어쓰지 않음) / read-only: 다른 창이 쓰는 중 /
 * unavailable: 저장소를 쓸 수 없어 메모리로만 진행 / save-failed: 방금 저장에 실패
 */
export type StorageIssue = null | 'corrupt' | 'read-only' | 'unavailable' | 'save-failed';

export interface UiState {
  app: AppState;
  save: SaveV1;
  plan: EncounterPlan | null;
  mini: unknown;
  /** 마법 하트 그리기 상태. 캐치 단계가 아니면 null */
  capture: HeartDrawView | null;
  stage: StageModel | null;
  /** 단계가 바뀔 때마다 오른다. 낡은 입력을 버리는 데 쓴다 (inputEpoch) */
  epoch: number;
  caption: string | null;
  notice: Notice;
  storageIssue: StorageIssue;
  newFriend: boolean;
  /** 이번 캐치로 한 시즌을 모두 만났다(축하 연출용, 저장 안 함, 다음 캐치 때 사라진다). 아니면 null */
  seasonComplete: SeasonId | null;
  /** 이번 캐치로 새로 열린 폰 꾸미기(축하 연출용, 저장 안 함, 다음 만남이 시작되면 사라진다). 없으면 null */
  styleUnlocked: StyleItem[] | null;
  /** 캐치가 확정된 직후 몇 초 동안 true. 화면이 색종이를 뿌리는 구간 (움직임 줄이기이면 항상 false) */
  celebrating: boolean;
  lastCaughtId: string | null;
  arSupport: ARSupport;
  canResume: boolean;
  /** 저장소가 새로고침 뒤에도 남는가 (메모리 대체면 false) */
  persistent: boolean;
  activeSlotIndex: number;
  scene: ScenePort | null;
  /** 숨바꼭질 화면이 읽는 상태. 사냥 중이 아니면 null */
  hunt: HuntUiView | null;
  /** 사냥 시작(AR 세션) 실패 직후 true. 홈이 "AR이 되는 기기에서…" 안내를 보여 준다 */
  huntStartFailed: boolean;
  /** 마지막 시작 실패의 사유. 아이 화면에는 보이지 않고 보호자 설정의 '기기 상태'에서만 보인다 */
  huntFailure: HuntFailure | null;
  /** AR 세션을 여는 중. 누른 직후 눈에 보이는 반응과 중복 클릭 방지에 쓴다 */
  huntStarting: boolean;
}

export interface HuntFailure {
  stage: 'unsupported' | 'ar-start' | 'save';
  name: string;
  message: string;
}

const NO_AR: ARSupport = { supported: false, reason: 'no-webxr' };
/** 캐치 확정 뒤 색종이를 뿌리는 시간(ms). 안전·집중을 해치지 않을 만큼 짧다 */
const CELEBRATE_MS = 1600;
/** 실패 없이 이만큼 연속으로 잡으면 폰이 화려하게 반짝인다 */
const STREAK_STAR = 5;
/** 5연속 반짝임이 켜져 있는 시간 */
const SPARKLE_MS = 3000;
/** 안내 문구("종을 놓아 봐" 등)가 떠 있는 시간 */
const MESSAGE_MS = 3000;
/** 시즌 완성 도장이 떠 있는 시간 */
const SEASON_STAMP_MS = 4000;

export class GameController {
  private app: AppState = initialAppState;
  private save!: SaveV1;
  private plan: EncounterPlan | null = null;
  private mini: MiniSession<unknown> | null = null;
  private capture: MiniSession<HeartDrawView> | null = null;
  private pendingCatchResult: MiniResult | null = null;
  private stageModel: StageModel | null = null;
  private epoch = 0;
  private notice: Notice = null;
  private issueBase: StorageIssue = null;
  private saveFailed = false;
  private caption: string | null = null;
  private newFriend = false;
  private seasonComplete: SeasonId | null = null;
  private styleUnlocked: StyleItem[] | null = null;
  private celebrateLeftMs = 0;
  private lastCaughtId: string | null = null;
  private arSupport: ARSupport = NO_AR;
  private scene: ScenePort | null = null;
  private unsubAR: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  private cached: UiState | null = null;
  private inactivity = new InactivityTracker([GAME_CONFIG.inactivityPauseMs]);
  private activeMs = 0;
  private restNoticeShown = false;
  private pendingSaves: Promise<void> = Promise.resolve();
  private failedSave: SaveV1 | null = null;
  private readOnly = false;
  // ───── 숨바꼭질 ─────
  private huntSession: HuntSession | null = null;
  private huntMessage: string | null = null;
  private huntFeedback: HuntUiView['feedback'] = null;
  private huntOfferRehide = false;
  private huntBlockers: ScreenRect[] = [];
  private huntStartFailed = false;
  private huntFailure: HuntFailure | null = null;
  private huntStarting = false;
  private huntEncounterStage: 'request' | 'capture' | 'reveal' | 'catch' | null = null;
  private huntSlot: number | null = null;
  // 새 캐치(쥬얼스타폰): 종 박자 시계, 붙잡기 세션, 연속 실패/성공
  private bellClock = createBellClock();
  private ringId = 0;
  private phoneStrength = 0;
  private phoneHz = 0;
  private shadowSlots: number[] = [];
  private nearestSlotId: number | null = null;
  private catchSession: CatchSession | null = null;
  private revealedSlots = new Set<number>();
  private failStreak = 0;
  private streak = 0;
  private sparkleLeftMs = 0;
  private messageLeftMs = 0;
  private seasonStampLeftMs = 0;
  private styleStampLeftMs = 0;

  constructor(private readonly d: ControllerDeps) {
    d.audio.onCaption((c) => {
      this.caption = c;
      this.emit();
    });
  }

  // ───────── 구독 / 상태 ─────────
  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }

  getState(): UiState {
    if (this.cached) return this.cached;
    const run = this.save?.activeRun ?? null;
    this.cached = {
      app: this.app,
      save: this.save,
      plan: this.plan,
      mini: this.mini?.view() ?? null,
      capture: this.capture?.view() ?? null,
      stage: this.stageModel,
      epoch: this.epoch,
      caption: this.caption,
      notice: this.notice,
      storageIssue: this.effectiveIssue(),
      newFriend: this.newFriend,
      seasonComplete: this.seasonComplete,
      styleUnlocked: this.styleUnlocked,
      celebrating: this.celebrateLeftMs > 0,
      lastCaughtId: this.lastCaughtId,
      arSupport: this.arSupport,
      // 이어서 놀 수 있는 것은 숨바꼭질 판뿐이다. 예전 '이야기 모험' 진행은 이어하지 않는다(숨바꼭질을 시작하면 정리된다).
      canResume: !!run && run.kind === 'hunt' && run.completedSlots.length < run.slots.length,
      persistent: this.d.repo.persistent,
      activeSlotIndex: run?.activeSlotIndex ?? 0,
      scene: this.scene,
      hunt: this.huntUi(),
      huntStartFailed: this.huntStartFailed,
      huntFailure: this.huntFailure,
      huntStarting: this.huntStarting,
    };
    return this.cached;
  }

  private emit(): void {
    this.cached = null;
    this.listeners.forEach((l) => l());
  }

  private dispatch(e: AppEvent): void {
    const next = reduce(this.app, e);
    if (next !== this.app) {
      this.app = next;
      this.epoch++;
    }
  }

  // ───────── 부팅 ─────────
  async boot(): Promise<void> {
    const { repo, content, now } = this.d;
    this.readOnly = !(await (this.d.claimWriter ?? claimWriter)().catch(() => true));
    const fresh = (): SaveV1 => createDefaultSave(new Date(now()).toISOString(), content);
    let loaded: Awaited<ReturnType<SaveRepository['load']>>;
    try {
      loaded = await repo.load();
    } catch {
      // 저장소를 읽을 수 없어도 게임은 메모리로 시작한다. 기존 기록이 있을 수 있으니 덮어쓰지 않는다.
      loaded = { kind: 'corrupt', backup: null };
    }
    if (loaded.kind === 'ok') {
      this.save = loaded.save;
      // 세 친구를 모두 만났는데 마무리되지 않은 모험을 저장소에 반영해 선물 선택을 복구한다(멱등).
      // 큐 안에서 *저장된* 상태를 기준으로 변환하므로 실제로 쓰인다.
      try {
        await this.persist((cur) => recoverOnBoot(cur, content));
      } catch {
        this.recoverUnfinishedRun(); // 쓸 수 없어도(읽기 전용 등) 메모리에서는 복구해 선물을 고를 수 있게 한다
      }
    } else {
      this.save = fresh();
      if (loaded.kind === 'corrupt') this.issueBase = 'corrupt';
    }
    if (this.issueBase === null) {
      if (this.readOnly) this.issueBase = 'read-only';
      else if (!repo.persistent) this.issueBase = 'unavailable';
    }
    this.d.audio.setSettings(this.save.settings);
    this.arSupport = this.d.ar ? await this.d.ar.support().catch(() => NO_AR) : NO_AR;
    // AR 모듈(three 등)을 홈이 뜨기 전에 미리 읽어 둔다. 사용자가 누른 직후 requestSession을 바로 부르려면
    // 그 앞에서 모듈을 기다릴 수 없기 때문이다(설계서 9.2). 지원되지 않는 기기에서는 받지 않는다.
    if (this.arSupport.supported) void this.preloadAR();
    this.dispatch({ type: 'BOOT_OK' });
    if (this.save.pendingReward) this.dispatch({ type: 'OPEN_REWARD' });
    this.emit();
  }

  /** 세 친구를 모두 만났는데 마무리되지 않은 모험을 마무리해 선물 선택을 복구한다(멱등). */
  private recoverUnfinishedRun(): void {
    this.save = recoverOnBoot(this.save, this.d.content);
  }

  private effectiveIssue(): StorageIssue {
    if (this.issueBase === 'corrupt') return 'corrupt';
    if (this.saveFailed) return 'save-failed';
    return this.issueBase;
  }

  // ───────── 저장 ─────────
  /**
   * 모든 쓰기의 단일 경로. 큐 안에서 *최신* 저장본을 받아 다음 저장본을 만들므로,
   * 겹치는 저장(더블 탭, 설정 토글과 캐치 등)이 서로의 revision을 깨뜨리지 않는다.
   * fn이 같은 객체를 돌려주면(이미 적용된 이벤트 등) 쓰지 않는다.
   */
  private persist(fn: (cur: SaveV1) => SaveV1): Promise<SaveV1> {
    const run = async (): Promise<SaveV1> => {
      const cur = this.save;
      const next = fn(cur);
      if (next === cur) return cur;
      if (this.readOnly) throw new Error('read-only');
      if (this.issueBase === 'corrupt') throw new SaveFailedError('corrupt');
      await this.d.repo.commit(next);
      this.save = next;
      return next;
    };
    const p = this.pendingSaves.then(run);
    this.pendingSaves = p.then(
      () => undefined,
      () => undefined,
    );
    return p;
  }

  /** 진행 중인 저장이 모두 끝날 때까지 기다린다 */
  async flush(): Promise<void> {
    await this.pendingSaves;
    await Promise.resolve();
  }

  /**
   * 저장한다. 성공하면 true. 실패하면 메모리 상태는 유지하고 false를 돌려준다.
   * 손상된 기록 위에는 쓰지 않지만(덮어쓰기 금지) 놀이는 메모리로 계속할 수 있어야 하므로
   * 손상 상태에서는 메모리 상태만 갱신한다.
   */
  private async update(fn: (cur: SaveV1) => SaveV1): Promise<boolean> {
    if (this.issueBase === 'corrupt') {
      this.save = fn(this.save);
      return true;
    }
    try {
      await this.persist(fn);
      this.failedFn = null;
      this.saveFailed = false;
      return true;
    } catch (e) {
      this.failedFn = fn;
      this.saveFailed = true;
      void e;
      this.enterSaveFailed();
      return false;
    }
  }
  private failedFn: ((cur: SaveV1) => SaveV1) | null = null;

  private enterSaveFailed(): void {
    // 놀이 중이면 멈추고 `다시 저장`을 보여 준다. 다른 화면에서도 storageIssue 배너가 보인다.
    this.dispatch({ type: 'PAUSE', reason: 'save-failed' });
    this.emit();
  }

  async retrySave(): Promise<void> {
    const fn = this.failedFn;
    if (!fn) return;
    const wasCatch = this.catchPending;
    try {
      // 저장소의 최신 상태를 기준으로 같은 변경을 다시 적용한다(이벤트는 멱등).
      const loaded = await this.d.repo.load();
      if (loaded.kind === 'ok' && loaded.save.revision > this.save.revision) this.save = loaded.save;
      await this.persist(fn);
      this.failedFn = null;
      this.saveFailed = false;
      if (wasCatch) this.celebrateCatchUnlocks();
      this.resumeFromSaveFailure(wasCatch);
    } catch {
      this.saveFailed = true;
    }
    this.emit();
  }

  private resumeFromSaveFailure(wasCatch: boolean): void {
    if (this.app.phase === 'PAUSED' && this.app.pauseReason === 'save-failed') {
      this.dispatch({ type: 'RESUME', needsPlacement: false });
      // 실패했던 저장이 바로 그 캐치였을 때만 이어간다 (이야기: 친구 카드 / 숨바꼭질: 월드 효과와 찾기 복귀).
      if (wasCatch && this.phase() === 'HUNT_ENCOUNTER' && this.save.friends[this.lastCaughtId ?? ''] !== undefined) this.completeHuntCatch();
    }
  }

  async restoreBackup(): Promise<void> {
    try {
      this.save = await this.d.repo.restoreBackup();
      this.issueBase = this.d.repo.persistent ? null : 'unavailable';
      this.saveFailed = false;
    } catch {
      /* 복구할 백업이 없으면 그대로 둔다. 가져오기/초기화로 해결할 수 있다 */
    }
    this.emit();
  }

  /** 폰 꾸미기를 고른다. 열리지 않았거나 모르는 항목이면 거부(reject)하고 저장은 그대로다 */
  async selectPhoneStyle(pick: Partial<PhoneStyle>): Promise<void> {
    const next = selectPhoneStyle(this.save.phone, pick); // 잠긴 색이면 여기서 던진다
    if (next === this.save.phone) return;
    await this.update((cur) => ({ ...cur, phone: selectPhoneStyle(cur.phone, pick), revision: cur.revision + 1, updatedAt: this.iso() }));
    this.emit();
  }

  async saveSettings(patch: Partial<SaveV1['settings']>): Promise<void> {
    const at = this.iso();
    const ok = await this.update((cur) => ({ ...cur, settings: { ...cur.settings, ...patch }, revision: cur.revision + 1, updatedAt: at }));
    if (ok) {
      this.d.audio.setSettings(this.save.settings);
      this.scene?.setReducedMotion(this.save.settings.reducedMotion);
      if (this.huntSession && 'reducedMotion' in patch) this.syncHuntFrame(); // 사냥 중에 바꿔도 월드 연출에 바로 반영된다
    }
    this.emit();
  }

  private iso(): string {
    return new Date(this.d.now()).toISOString();
  }

  /** 사냥이 AR을 시작하기 전에 필요한 모듈을 미리 읽어 둔다 (사용자 제스처 직후 바로 세션을 요청하려면 필요) */
  preloadAR(): Promise<void> {
    return this.d.ar ? this.d.ar.preload().catch(() => {}) : Promise.resolve();
  }

  /** dispatch 뒤의 현재 단계 (TS의 제어 흐름 좁히기를 피한다) */
  private phase(): AppState['phase'] {
    return this.app.phase;
  }

  /** 입력. epoch가 현재와 다르면(낡은 입력) 무시한다. */
  act(a: MiniAction, epoch: number): void {
    if (epoch !== this.epoch || this.app.phase === 'PAUSED') return;
    this.inactivity.reset();
    const session = this.currentSession();
    if (!session) return;
    session.act(a);
    this.afterStep();
    this.emit();
  }

  /** 빈 곳 탭(방울 놀이): 3회 쌓이면 방울의 충돌 영역이 커진다. 오류로 세지 않는다 */
  missTap(epoch: number): void {
    this.act({ type: 'miss' }, epoch);
  }

  /** 탭이 가려지면(문서 hidden) 즉시 일시정지한다. 돌아와도 자동 재개하지 않는다(설계서 9.6) */
  setDocumentHidden(hidden: boolean): void {
    if (hidden) this.pause('hidden');
  }

  press(epoch: number): void {
    this.act({ type: 'press' }, epoch);
  }
  release(epoch: number): void {
    this.act({ type: 'release' }, epoch);
  }
  /** 마법 하트 그리기: 손가락 위치(하트 영역 안 0~1)를 넣는다. 에포크·일시정지·무입력 리셋은 act가 처리한다 */
  draw(x: number, y: number, phase: 'start' | 'move' | 'end', epoch: number): void {
    this.act({ type: 'draw', x, y, phase }, epoch);
  }
  cancelPress(): void {
    const s = this.currentSession();
    if (!s || this.app.phase === 'PAUSED') return;
    s.act({ type: 'cancel' });
    this.afterStep();
    this.emit();
  }
  help(): void {
    if (this.app.phase === 'PAUSED') return;
    // 새 캐치: 붙잡는 중의 도와줘는 티니핑을 잠시 느리게 한다 (시간·필요한 터치 수는 그대로)
    if (this.app.phase === 'HUNT_ENCOUNTER' && this.huntEncounterStage === 'catch' && this.catchSession) {
      this.catchSession.slow();
      this.emit();
      return;
    }
    const s = this.currentSession();
    if (!s) return;
    this.inactivity.reset();
    s.act({ type: 'help' });
    this.afterStep();
    this.emit();
  }

  private currentSession(): MiniSession<unknown> | null {
    switch (this.app.phase) {
      case 'HUNT_ENCOUNTER':
        return this.huntEncounterStage === 'capture' ? (this.capture as MiniSession<unknown> | null) : this.mini;
      default:
        return null;
    }
  }

  /** 디버그/e2e 시임: 현재 단계를 끝내는 행동을 실행한다 */
  debugSolveStep(): boolean {
    // 새 캐치: 찾는 중이면 가장 가까운 그림자를 드러내고, 붙잡는 중이면 남은 터치를 모두 채운다
    if (this.app.phase === 'HUNT_SEEKING') {
      this.assistBell();
      return true;
    }
    if (this.app.phase === 'HUNT_ENCOUNTER' && this.huntEncounterStage === 'catch' && this.catchSession) {
      const session = this.catchSession;
      while (session.view().status === 'catching') session.touch();
      this.afterCatchStep();
      this.emit();
      return true;
    }
    const s = this.currentSession();
    if (!s) return false;
    const epoch = this.epoch;
    for (const a of s.debugSolution()) this.act(a, epoch);
    // 시간 기반 연출(열림 500ms, echo 반응 등)은 짧게 흘려보내 마무리한다.
    for (let i = 0; i < 80 && !s.done && this.epoch === epoch; i++) {
      this.tick(50);
      if (this.app.phase === 'HUNT_ENCOUNTER' && this.mini === s) for (const a of s.debugSolution()) this.act(a, this.epoch);
    }
    return true;
  }

  private afterStep(): void {
    const phase = this.app.phase;
    if (phase === 'HUNT_ENCOUNTER') {
      if (this.huntEncounterStage === 'request' && this.mini?.done) this.afterHuntRequest();
      else if (this.huntEncounterStage === 'capture' && this.capture?.done) void this.finishCatch();
      else if (this.huntEncounterStage === 'catch') this.afterCatchStep();
    }
  }

  /**
   * 캐치 확정: 저장이 성공한 뒤에만 친구 카드를 보여 준다. 이벤트는 한 번만 적용된다.
   * 어느 만남(slot)의 캐치인지는 캐치 단계가 시작될 때 정해 둔다 — 일시정지 등으로 늦어져도 다른 친구가 끼어들지 않는다.
   */
  private async finishCatch(): Promise<void> {
    if (this.catching || !this.captureSlot) return;
    this.catching = true;
    const { runId, slotIndex } = this.captureSlot;
    const result = this.pendingCatchResult;
    try {
      const run = this.save.activeRun;
      if (!run || run.id !== runId || run.completedSlots.includes(slotIndex)) {
        this.captureSlot = null; // 이미 확정된 캐치
        return;
      }
      const slot = run.slots[slotIndex]!;
      this.lastCaughtId = slot.characterId;
      this.newFriend = !(slot.characterId in this.save.friends);
      this.catchPending = true;
      this.d.audio.sfx('catch');
      const at = this.iso();
      this.saveBeforeCatch = this.save;
      const ok = await this.update((cur) => applyCatch(cur, { runId, slotIndex, result, nowIso: at }, this.d.content));
      if (ok) {
        this.celebrateCatchUnlocks(); // 저장이 끝난 뒤에만 축하한다
        this.catchPending = false;
        this.captureSlot = null;
        if (this.app.phase === 'HUNT_ENCOUNTER') this.completeHuntCatch();
        else this.catchUiOwed = true; // 일시정지 중이면 재개할 때 월드 효과를 내고 찾기로 돌아간다
      }
    } finally {
      this.catching = false;
    }
  }
  /** 이번 캐치를 저장하기 직전의 저장. 저장이 끝난 뒤 새로 완성된 시즌·새로 열린 꾸미기가 있는지 비교하는 기준 */
  private saveBeforeCatch: SaveV1 | null = null;
  private celebrateCatchUnlocks(): void {
    const before = this.saveBeforeCatch;
    this.saveBeforeCatch = null;
    this.seasonComplete = before ? newlyUnlockedSeason(this.d.content, before, this.save) : null;
    this.seasonStampLeftMs = this.seasonComplete ? SEASON_STAMP_MS : 0;
    const opened = before ? newlyUnlockedItems(before.phone, this.save.phone) : [];
    this.styleUnlocked = opened.length > 0 ? opened : null;
    this.styleStampLeftMs = this.styleUnlocked ? SEASON_STAMP_MS : 0;
  }
  private catching = false;
  private catchPending = false;
  private catchUiOwed = false;
  private captureSlot: { runId: string; slotIndex: number } | null = null;

  private checkBreak(): void {
    const limitMs = this.save.settings.breakMinutes * 60_000;
    if (!this.restNoticeShown && this.activeMs >= limitMs) {
      this.restNoticeShown = true;
      this.notice = 'rest';
      void this.d.audio.playCue('rest');
    }
  }

  async pickReward(chosenId: string): Promise<void> {
    const p = this.save.pendingReward;
    if (!p) return;
    if (!(await this.update((cur) => choosePendingReward(cur, p.id, chosenId, this.d.content)))) return;
    this.dispatch({ type: 'REWARD_CHOSEN' });
    this.emit();
  }

  async startPetalRedemption(): Promise<void> {
    if (!(await this.update((cur) => beginPetalRedemption(cur, this.d.content)))) return;
    this.dispatch({ type: 'OPEN_REWARD' });
    this.emit();
  }

  async cancelReward(): Promise<void> {
    if (!(await this.update((cur) => cancelPendingReward(cur)))) return;
    this.dispatch({ type: 'REWARD_CHOSEN' });
    this.emit();
  }

  async answerLevelOffer(game: keyof SaveV1['skills'], accept: boolean): Promise<void> {
    const at = this.iso();
    await this.update((cur) => ({ ...cur, skills: { ...cur.skills, [game]: acceptLevelOffer(cur.skills[game], accept) }, revision: cur.revision + 1, updatedAt: at }));
    this.emit();
  }


  // ═════════════ 숨바꼭질 (설계서 6절) ═════════════

  /** 화면이 읽는 사냥 상태. 사냥 중이 아니면 null */
  private huntUi(): HuntUiView | null {
    const sess = this.huntSession;
    if (!sess) return null;
    const run = this.save?.activeRun ?? null;
    const base = emptyUi(sess.level);
    const cam = this.d.ar?.cameraState() ?? null;
    const near = cam ? nearestUnfound(sess, cam.pos) : null;
    return {
      ...base,
      slots: slotsForRun(run?.kind === 'hunt' ? run : null),
      foundCount: run?.kind === 'hunt' ? run.completedSlots.length : 0,
      hiddenCount: sess.friends.length,
      totalToHide: sess.roster.length,
      message: this.huntMessage,
      feedback: this.huntFeedback,
      helpedNearest: near ? (sess.helpLevel[near.slot] ?? 0) : 0,
      surfaceReady: !!this.d.ar?.surfaceHit(),
      arrow: arrowForSession(sess, cam),
      encounterStage: this.huntEncounterStage,
      phone: { strength: this.phoneStrength, hz: this.phoneHz, ringId: this.ringId, shadowSlots: this.shadowSlots, nearestSlot: this.nearestSlotId, sparkle: this.sparkleLeftMs > 0 },
      catch: this.catchSession && this.huntSlot !== null ? { slot: this.huntSlot, view: this.catchSession.view() } : null,
      failStreak: this.failStreak,
      streak: this.streak,
      offerRehide: this.huntOfferRehide,
      canStartSeeking: sess.phase === 'HIDING' && sess.friends.length === sess.roster.length && sess.roster.length > 0,
    };
  }

  /**
   * 숨바꼭질 시작/이어하기. AR 세션을 연다(사용자 제스처 안에서). AR이 없거나 거부되면 홈에 머문다(AR 전용).
   * 저장된 hunt 판이 있으면 새 판을 만들지 않고 이어서 한다: 못 찾은 친구만 다시 숨긴다.
   */
  async startHuntRound(overlayRoot: HTMLElement): Promise<void> {
    if (this.huntStarting) return; // 연타로 세션을 여러 번 요청하지 않는다
    this.huntStartFailed = false;
    this.huntFailure = null;
    const ar = this.d.ar;
    if (!ar || !this.arSupport.supported) {
      this.failHunt('unsupported', new Error(`AR 지원 안 됨 (${this.arSupport.reason})`));
      return;
    }
    if (this.save.pendingReward) {
      this.dispatch({ type: 'OPEN_REWARD' });
      this.emit();
      return;
    }

    // ⚠ requestSession은 사용자 클릭(transient activation) 안에서 불려야 한다(설계서 9.2).
    // 그래서 AR 세션 요청 *앞에는* 어떤 await(저장 등)도 두지 않고, 같은 호출 스택에서 ar.start를 바로 부른다.
    // 판 저장은 세션이 열린 *뒤*에 한다. 저장이 실패하면 열어 둔 세션을 닫는다.
    const opened = ar.start(overlayRoot);
    this.huntStarting = true;
    this.emit();
    let scene: ScenePort;
    try {
      scene = await opened;
    } catch (e) {
      this.huntStarting = false;
      this.failHunt('ar-start', e);
      return;
    }

    try {
      if (!(await this.prepareHuntRun())) {
        await this.abortHuntStart(ar, new Error('판을 저장하지 못했어요'));
        return;
      }
    } catch (e) {
      await this.abortHuntStart(ar, e);
      return;
    }

    this.huntStarting = false;
    this.scene = scene;
    this.unsubAR = ar.subscribe((e) => this.onARStatus(e));
    const run = this.save.activeRun!;
    this.huntSession = sessionForRun(this.save.huntLevel, run);
    this.huntMessage = null;
    this.huntFeedback = null;
    this.huntOfferRehide = false;
    this.huntEncounterStage = null;
    this.inactivity.reset();
    this.dispatch({ type: 'HUNT_START' });
    void this.d.audio.playCue('start');
    this.emit();
  }

  /**
   * 숨바꼭질 판을 준비한다: 이어할 hunt 판이 있으면 그대로, 없으면 새로 만든다.
   * 예전 '이야기 모험' 진행이 남아 있으면 포기 처리하고 새 판을 연다 — 숨바꼭질이 이야기를 대체한다.
   * 이미 저장된 친구·친밀도·장식·꽃잎은 그대로 남고, 마무리되지 않은 이야기는 완료로 치지 않는다(보상 중복 없음).
   * @returns 판이 준비되었으면 true
   */
  private async prepareHuntRun(): Promise<boolean> {
    this.recoverUnfinishedRun();
    const existing = this.save.activeRun;
    if (existing && existing.kind === 'hunt' && existing.completedSlots.length < existing.slots.length) return true; // 이어하기
    const roster = this.d.content.characters.map((c) => c.id);
    const ids = pickFriendsForRound(roster, this.d.newSeed(), [], new Set(Object.keys(this.save.friends)));
    const req = { seed: this.d.newSeed(), runId: this.d.newId(), nowIso: this.iso(), characterIds: ids };
    return this.update((cur) => {
      // 한 번의 저장은 revision을 정확히 1만 올려야 한다. 옛 이야기 판을 비우는 일은 revision을 건드리지 않고 하고,
      // startHunt가 올리는 +1 하나로 합친다.
      const base = cur.activeRun && cur.activeRun.kind !== 'hunt' ? { ...cur, activeRun: null } : cur;
      return startHunt(base, req, this.d.content);
    });
  }

  /** 세션은 열었지만 판을 저장하지 못했다. 카메라를 열어 둔 채 방치하지 않고 닫는다 */
  private async abortHuntStart(ar: ARRuntime, cause: unknown): Promise<void> {
    this.huntStarting = false;
    try {
      await ar.end();
    } catch {
      /* 이미 끝난 세션 */
    }
    this.failHunt('save', cause);
  }

  /** 시작 실패를 기록한다. 아이 화면은 안내만 보이고, 원인은 보호자 설정에서 본다 */
  private failHunt(stage: HuntFailure['stage'], cause: unknown): void {
    const err = cause instanceof Error ? cause : new Error(String(cause));
    this.huntStartFailed = true;
    this.huntFailure = { stage, name: err.name || 'Error', message: err.message || '(메시지 없음)' };
    this.emit();
  }

  /** 지금 서 있는 곳(분홍 고리)에 친구 한 마리를 숨긴다 */
  hideHere(): void {
    const sess = this.huntSession;
    if (!sess || this.app.phase !== 'HUNT_HIDING') return;
    const hit = this.d.ar?.surfaceHit() ?? null;
    const { session, result } = huntHide(sess, hit ? hit.pos : null);
    if (!result.ok) {
      this.huntMessage = result.reason === 'no-surface' ? MSG.noSurface : result.reason === 'too-close' ? MSG.tooClose : null;
      this.emit();
      return;
    }
    this.huntSession = session;
    this.huntMessage = null;
    this.syncHuntFriends();
    this.d.audio.sfx('pop');
    this.emit();
  }

  undoHide(): void {
    if (!this.huntSession || this.app.phase !== 'HUNT_HIDING') return;
    this.huntSession = undoHide(this.huntSession);
    this.huntMessage = null;
    this.syncHuntFriends();
    this.emit();
  }

  /** 숨기기를 마치고 찾기를 시작한다. 숨겨야 할 수만큼 숨기지 않았으면 아무 일도 없다 */
  beginSeeking(): void {
    const sess = this.huntSession;
    if (!sess || this.app.phase !== 'HUNT_HIDING') return;
    const next = startSeeking(sess);
    if (next === sess) return;
    this.huntSession = next;
    this.inactivity.reset();
    this.dispatch({ type: 'HUNT_SEEK' });
    this.syncHuntFriends();
    this.emit();
  }

  /** 월드 친구의 화면 사각형을 만드는 공통 입력(눌림과 종 놓기가 같은 사각형을 쓴다) */
  private rectOf(slot: number, cam: NonNullable<ReturnType<NonNullable<ControllerDeps['ar']>['cameraState']>>): ReturnType<typeof worldFriendRect> {
    const f = this.huntSession?.friends.find((x) => x.slot === slot);
    if (!f) return null;
    return worldFriendRect({
      friend: { slot: f.slot, pos: this.catchSession && this.huntSlot === slot ? this.catchSession.view().pos : f.pos, found: f.found },
      viewInverse: cam.viewInverse,
      projection: cam.projection,
      viewport: cam.viewport,
      baseSizePx: (d) => Math.max(CATCH.touchMinPx, 180 / Math.max(d, 0.3)),
      camPos: cam.pos,
    });
  }

  /**
   * 월드에서 눌린 점. HUD 위의 탭과 낡은 epoch는 무시한다.
   * - 찾는 중: 그림자를 직접 눌러도 드러나지 않는다 — "종을 놓아 봐" 안내만 나온다
   * - 붙잡는 중: 드러난 친구를 누르면 한 번 센다 (96px 이상의 넉넉한 영역)
   */
  tapWorld(pointer: { x: number; y: number }, epoch: number): void {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || epoch !== this.epoch) return;

    if (this.app.phase === 'HUNT_ENCOUNTER' && this.huntEncounterStage === 'catch') {
      const session = this.catchSession;
      const slot = this.huntSlot;
      if (!session || slot === null || session.view().status !== 'catching') return;
      const hit = pickWorldFriend({
        friends: [{ slot, pos: session.view().pos, found: false }],
        pointer,
        viewInverse: cam.viewInverse,
        projection: cam.projection,
        viewport: cam.viewport,
        blockers: this.huntBlockers,
        baseSizePx: (d) => Math.max(CATCH.touchMinPx, 180 / Math.max(d, 0.3)),
        camPos: cam.pos,
      });
      if (hit === null) return;
      session.touch();
      this.afterCatchStep();
      this.emit();
      return;
    }

    if (this.app.phase !== 'HUNT_SEEKING') return;
    const probes = sess.friends.map((f) => ({ slot: f.slot, pos: f.pos, found: f.found }));
    const slot = pickWorldFriend({
      friends: probes,
      pointer,
      viewInverse: cam.viewInverse,
      projection: cam.projection,
      viewport: cam.viewport,
      blockers: this.huntBlockers,
      baseSizePx: (d) => Math.max(8, 180 / Math.max(d, 0.3)),
      camPos: cam.pos,
    });
    if (slot === null) return;
    // 그림자를 눌러서는 드러나지 않는다: 종을 끌어다 놓아야 한다 (벌이 아니라 안내)
    this.huntMessage = MSG.bell;
    this.messageLeftMs = MESSAGE_MS;
    this.huntFeedback = null;
    this.d.ar?.huntEffect('bounce', slot);
    this.emit();
  }

  /**
   * 종이 놓인 곳에 걸린 그림자 가운데 하나를 고른다. 보이는 거리 안이고 화면 사각형에 닿은 것만 후보이며,
   * **종이 놓인 곳에 중심이 더 가까운 쪽**이 이긴다(겹쳐 있어도 아이가 겨눈 친구가 드러나게). 중심 거리가 같으면 카메라에 가까운 쪽.
   * maxDist 를 주면 그보다 먼 친구는 후보에서 뺀다.
   */
  private pickShadowAt(pointer: { x: number; y: number }, cam: NonNullable<ReturnType<NonNullable<ControllerDeps['ar']>['cameraState']>>, maxDist: number): { slot: number; dist: number } | null {
    const sess = this.huntSession;
    if (!sess) return null;
    let best: { slot: number; dist: number; off: number } | null = null;
    for (const f of sess.friends) {
      if (f.found) continue;
      const d = Math.hypot(f.pos[0] - cam.pos[0], f.pos[1] - cam.pos[1], f.pos[2] - cam.pos[2]);
      if (d > maxDist) continue;
      const rect = this.rectOf(f.slot, cam);
      if (!bellHitsShadow({ bell: pointer, rect, slackPx: 12 })) continue;
      const off = Math.hypot(pointer.x - (rect!.x + rect!.w / 2), pointer.y - (rect!.y + rect!.h / 2));
      if (!best || off < best.off - 0.5 || (Math.abs(off - best.off) <= 0.5 && d < best.dist)) best = { slot: f.slot, dist: d, off };
    }
    return best ? { slot: best.slot, dist: best.dist } : null;
  }

  /**
   * 종을 놓았다. 화면에 보이는 그림자들 가운데 종이 놓인 곳과 겹치는 것을 **카메라에 가장 가까운 하나만** 고른다.
   * 그 친구가 탭 가능 거리 안이면 모습이 드러나고 붙잡기가 시작된다. 멀면 안내만, 겹침이 없으면 miss(종이 폰으로 돌아온다). 모두 벌이 없다.
   */
  dropBell(pointer: { x: number; y: number }, epoch: number): 'revealed' | 'too-far' | 'miss' {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || epoch !== this.epoch || this.app.phase !== 'HUNT_SEEKING') return 'miss';
    const def = HUNT_LEVELS[sess.level];
    const best = this.pickShadowAt(pointer, cam, def.visibleM);
    if (!best) {
      this.huntMessage = null;
      this.emit();
      return 'miss';
    }
    if (best.dist > def.tapM) {
      this.huntMessage = MSG.tooFar; // 벌이 아니다: 친구가 몸을 흔들며 안내한다
      this.messageLeftMs = MESSAGE_MS;
      this.huntFeedback = 'too-far';
      this.d.ar?.huntEffect('bounce', best.slot);
      this.emit();
      return 'too-far';
    }
    // 세션 상태기계를 거친다: SEEKING → ENCOUNTER(이 친구). 이렇게 해야 마지막 친구를 잡았을 때 판이 DONE이 된다
    const { session, feedback } = tapFriend(sess, best.slot, best.dist);
    if (feedback !== 'found') {
      // 거리 판정이 위에서 이미 끝났으므로 여기 오면 안 된다. 안전하게 아무 일도 하지 않는다
      return 'miss';
    }
    this.huntSession = session;
    this.huntMessage = null;
    this.huntFeedback = null;
    this.beginHuntEncounter(best.slot);
    return 'revealed';
  }

  /**
   * 끌고 있는 종이 지금 놓으면 그림자를 드러낼 곳에 있는가. dropBell과 같은 판정이지만 아무것도 바꾸지 않는다
   * (끌기 중 그림자가 반짝이는 표시에 쓴다). 너무 멀어 안내만 나올 그림자 위는 반짝이지 않는다.
   */
  bellHover(pointer: { x: number; y: number }): boolean {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || this.app.phase !== 'HUNT_SEEKING') return false;
    const hit = this.pickShadowAt(pointer, cam, HUNT_LEVELS[sess.level].visibleM);
    return hit !== null && hit.dist <= HUNT_LEVELS[sess.level].tapM; // 너무 멀어 안내만 나올 그림자는 반짝이지 않는다
  }

  /** 종을 짧게 탭했다(끌기가 어려운 아이를 위한 대체 입력): 카메라에 가장 가까운 보이는 그림자에 종이 날아간다 */
  assistBell(): 'revealed' | 'too-far' | 'miss' {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || this.app.phase !== 'HUNT_SEEKING') return 'miss';
    const def = HUNT_LEVELS[sess.level];
    let best: { slot: number; dist: number; rect: NonNullable<ReturnType<typeof worldFriendRect>> } | null = null;
    for (const f of sess.friends) {
      if (f.found) continue;
      const d = Math.hypot(f.pos[0] - cam.pos[0], f.pos[1] - cam.pos[1], f.pos[2] - cam.pos[2]);
      if (d > def.visibleM) continue;
      const rect = this.rectOf(f.slot, cam);
      if (!rect) continue; // 시야 밖·카메라 뒤는 날아갈 곳이 없다
      if (!best || d < best.dist) best = { slot: f.slot, dist: d, rect };
    }
    if (!best) return 'miss';
    return this.dropBell({ x: best.rect.x + best.rect.w / 2, y: best.rect.y + best.rect.h / 2 }, this.epoch);
  }

  setHuntBlockers(rects: ScreenRect[]): void {
    this.huntBlockers = rects;
  }

  /**
   * 종을 놓아 모습이 드러났다: 곧바로 붙잡기를 시작한다. 시도 설정(터치 수·시간)은 연속 실패 횟수에 따라 정해진다.
   * (옛 흐름의 부탁 놀이·모양 그리기는 연결하지 않는다. 코드는 남아 있다 — legacyEncounter 참고)
   */
  private beginHuntEncounter(slot: number): void {
    const run = this.save.activeRun!;
    const sess = this.huntSession;
    const friend = sess?.friends.find((f) => f.slot === slot);
    if (!sess || !friend) return;
    const ch = this.d.content.characters.find((c) => c.id === run.slots[slot]!.characterId);
    // 같은 친구를 다시 드러내도 처음부터 시작한다. seed는 판 seed·slot·시도 횟수로 정해 재현 가능하게 한다
    this.catchSession = createCatchSession({
      anchor: friend.pos,
      grade: ch?.grade ?? '일반',
      seed: (run.seed ^ (slot * 7919) ^ (this.attemptCount++ * 104729)) >>> 0,
      attempt: nextAttempt(this.failStreak),
    });
    this.seasonComplete = null;
    this.seasonStampLeftMs = 0;
    this.styleUnlocked = null;
    this.styleStampLeftMs = 0;
    this.revealedSlots.add(slot);
    this.pendingCatchResult = { errors: 0, hintUsed: false, manualAssist: false, autoAssist: false };
    this.huntSlot = slot;
    this.huntEncounterStage = 'catch';
    this.captureSlot = { runId: run.id, slotIndex: slot };
    this.newFriend = !(run.slots[slot]!.characterId in this.save.friends);
    this.lastCaughtId = run.slots[slot]!.characterId;
    this.inactivity.reset();
    this.inactivity.setCounting(false); // 붙잡기는 터치가 곧 입력이고 시간 초과는 벌이 아니라서 무입력 정지를 세지 않는다
    this.dispatch({ type: 'HUNT_ENCOUNTER' });
    this.syncHuntFriends();
    this.d.ar?.huntEffect('reveal', slot);
    this.d.audio.sfx('chime');
    void this.d.audio.playCue('reveal');
    this.emit();
  }
  private attemptCount = 0;

  /** 터치·시간 뒤에 붙잡기 상태를 확인한다: 잡혔으면 저장, 도망갔으면 그림자로 돌려보낸다 */
  private afterCatchStep(): void {
    const session = this.catchSession;
    const slot = this.huntSlot;
    if (!session || slot === null || this.huntEncounterStage !== 'catch') return;
    const v = session.view();
    if (v.status === 'caught') {
      this.huntEncounterStage = 'reveal'; // 저장되는 동안 더 이상 터치를 받지 않는다
      this.failStreak = 0;
      this.streak += 1;
      if (this.streak === STREAK_STAR) this.sparkleLeftMs = SPARKLE_MS;
      void this.finishCatch(); // 폰으로 빨려 드는 효과는 저장이 끝난 뒤(completeHuntCatch)에 낸다
    } else if (v.status === 'escaped') {
      this.failStreak += 1;
      this.streak = 0;
      this.sparkleLeftMs = 0;
      this.catchSession = null;
      this.revealedSlots.delete(slot);
      this.huntSlot = null;
      this.huntEncounterStage = null;
      this.captureSlot = null;
      this.huntMessage = null;
      if (this.huntSession) this.huntSession = abandonEncounter(this.huntSession); // 다시 찾는 상태로(그림자)
      this.dispatch({ type: 'HUNT_BACK_TO_SEEK' });
      this.syncHuntFriends(); // 다시 그림자로
      this.d.ar?.huntEffect('bounce', slot);
      this.emit();
    }
  }

  /** 도움: 가장 가까운 못 찾은 친구에게 화살표·발자국(1회), 후광(2회). 오류·보상에는 영향이 없다 */
  requestHuntHelp(): void {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || this.app.phase !== 'HUNT_SEEKING') return;
    const near = nearestUnfound(sess, cam.pos);
    const next = huntHelp(sess, near ? near.slot : null);
    if (next === sess) return;
    this.huntSession = next;
    this.d.ar?.showFootprints(near!.pos);
    void this.d.audio.playCue('hint');
    this.syncHuntFriends();
    this.emit();
  }

  /** 숨긴 위치가 틀어졌다고 느껴질 때: 아직 못 찾은 친구만 처음부터 다시 숨긴다 (찾은 건 유지) */
  rehide(): void {
    const run = this.save.activeRun;
    if (!run || run.kind !== 'hunt' || !this.huntSession) return;
    this.huntSession = sessionForRun(this.huntSession.level, run);
    this.huntOfferRehide = false;
    this.huntMessage = null;
    // 붙잡던 중이었다면 그 시도를 깨끗이 버린다(새 자리에서 그림자부터 다시). 연속 성공도 새 판처럼 0부터
    this.resetEncounter();
    this.huntSlot = null;
    this.huntEncounterStage = null;
    this.captureSlot = null;
    this.catchPending = false;
    this.streak = 0;
    this.sparkleLeftMs = 0;
    this.messageLeftMs = 0;
    this.seasonComplete = null;
    this.seasonStampLeftMs = 0;
    this.styleUnlocked = null;
    this.styleStampLeftMs = 0;
    this.d.ar?.clearHunt();
    this.dispatch({ type: 'HUNT_REHIDE' });
    this.emit();
  }

  /** 월드 렌더러에 숨긴 친구들을 올린다 */
  private syncHuntFriends(): void {
    const sess = this.huntSession;
    if (!sess) return;
    const { content } = this.d;
    const palette = [0xf58ab5, 0x8fd3b0, 0x9fd8ff, 0xdad0f6, 0xffe49a];
    this.d.ar?.setHuntFriends(
      sess.friends.map((f, i) => {
        const ch = content.characters.find((c) => c.id === f.characterId);
        const a = content.appearances.find((x) => x.id === (this.save.friends[f.characterId]?.activeAppearanceId ?? ch?.primaryAppearanceId)) ?? null;
        const pos = this.catchSession && this.huntSlot === f.slot ? this.catchSession.view().pos : f.pos;
        return { slot: f.slot, pos, found: f.found, appearance: a, color: palette[i % palette.length]!, mode: this.revealedSlots.has(f.slot) ? ('revealed' as const) : ('shadow' as const) };
      }),
    );
    this.syncHuntFrame();
  }

  private syncHuntFrame(): void {
    const sess = this.huntSession;
    if (!sess) return;
    this.d.ar?.setHuntFrame({ level: sess.level, helped: (slot) => this.huntSession?.helpLevel[slot] ?? 0, reducedMotion: this.save.settings.reducedMotion });
  }

  /**
   * [옛 흐름 — 지금은 연결되지 않음] 부탁이 끝났을 때 모양 따라 그리기 단계로.
   * 쥬얼스타폰 캐치에서는 부르지 않는다(huntEncounterStage가 'request'가 되는 길이 없다). 나중에 다시 쓸 수 있게 코드와 패널을 남겨 둔다.
   */
  private afterHuntRequest(): void {
    this.pendingCatchResult = this.mini!.result();
    // 따라 그리는 모양은 지금 만난 친구가 좋아하는 모양이다(같은 친구는 늘 같은 모양)
    const meeting = this.save.activeRun!.slots[this.huntSlot!]!.characterId;
    this.capture = createHeartDraw({ shape: this.d.content.characters.find((c) => c.id === meeting)?.traceShape });
    const r = this.save.activeRun!;
    this.captureSlot = { runId: r.id, slotIndex: this.huntSlot! };
    this.huntEncounterStage = 'capture';
    this.inactivity.reset();
    this.d.audio.sfx('chime');
    void this.d.audio.playCue('capture');
  }

  /** 캐치가 저장된 뒤: 월드에서 친구를 지우고 효과를 낸 다음 찾기로 돌아가거나 판을 마친다 */
  private completeHuntCatch(): void {
    const sess = this.huntSession;
    const slot = this.huntSlot;
    if (!sess || slot === null) return;
    this.catchUiOwed = false;
    this.huntSession = finishEncounter(sess);
    this.d.ar?.huntEffect('absorb', slot);
    this.d.audio.sfx('absorb');
    this.d.ar?.markHuntFound(slot);
    this.d.ar?.showFootprints(null);
    this.d.audio.sfx('catch');
    void this.d.audio.playCue(this.newFriend ? 'new-friend' : 'again');
    this.celebrateLeftMs = this.save.settings.reducedMotion ? 0 : CELEBRATE_MS;
    this.plan = null;
    this.mini = null;
    this.capture = null;
    this.catchSession = null;
    this.revealedSlots.delete(slot);
    this.pendingCatchResult = null;
    this.huntEncounterStage = null;
    this.huntSlot = null;
    this.huntFeedback = null;
    this.checkBreak();
    const done = this.huntSession.phase === 'DONE';
    this.dispatch({ type: done ? 'HUNT_DONE' : 'HUNT_BACK_TO_SEEK' });
    this.syncHuntFriends();
    this.emit();
  }

  /** 5마리를 모두 찾은 뒤: 판을 마무리(꽃잎·보상)하고 AR을 끝낸다 */
  async finishHunt(): Promise<void> {
    const run = this.save.activeRun;
    if (run && run.kind === 'hunt') {
      const at = this.iso();
      if (!(await this.update((cur) => applyFinish(cur, run.id, at, this.d.content)))) return;
    }
    await this.endAR();
    this.d.ar?.clearHunt();
    this.huntSession = null;
    this.huntEncounterStage = null;
    this.resetEncounter();
    this.dispatch({ type: 'FINISH_SHOWN', hasPendingReward: !!this.save.pendingReward });
    this.emit();
  }

  /** 판을 마친 뒤 "다음 단계"를 고르면 단계가 오른다 (4에서 멈춘다) */
  async nextHuntLevel(): Promise<void> {
    const at = this.iso();
    const next = Math.min(4, this.save.huntLevel + 1) as HuntLevel;
    await this.update((cur) => setHuntLevel(cur, next, at));
    this.emit();
  }

  /** 테스트·개발용: 단계를 직접 지정한다 */
  async setHuntLevelForTest(level: HuntLevel): Promise<void> {
    const at = this.iso();
    await this.update((cur) => setHuntLevel(cur, level, at));
  }

  // ───────── 시간 ─────────
  /** 프레임 루프에서 호출. wallDtMs는 실제 경과 시간이며 여기서 clamp한다. */
  tick(wallDtMs: number): void {
    const dt = clampDt(wallDtMs);
    this.tickTimedUi(dt);
    if (this.celebrateLeftMs > 0) {
      const was = this.celebrateLeftMs;
      this.celebrateLeftMs = Math.max(0, was - dt);
      if (this.celebrateLeftMs === 0) this.emit(); // 색종이를 걷는다
    }
    this.tickHunt(dt);
  }

  /**
   * 사냥 단계의 시간. 숨기는 중·걸어 다니며 찾는 중에는 무입력 정지를 세지 않는다(걷는 동안 화면을 누르지 않는 것이 정상).
   * 부탁 놀이·캐치 중에만 30초 무입력 정지가 적용된다. 이 단계를 처리했으면 true.
   */
  /** 시간이 지나면 저절로 사라지는 화면 요소들: 안내 문구, 시즌 도장, 5연속 반짝임 */
  private tickTimedUi(dt: number): void {
    let changed = false;
    if (this.messageLeftMs > 0) {
      this.messageLeftMs = Math.max(0, this.messageLeftMs - dt);
      if (this.messageLeftMs === 0 && (this.huntMessage === MSG.bell || this.huntMessage === MSG.tooFar)) {
        this.huntMessage = null;
        this.huntFeedback = null;
        changed = true;
      }
    }
    if (this.seasonStampLeftMs > 0) {
      this.seasonStampLeftMs = Math.max(0, this.seasonStampLeftMs - dt);
      if (this.seasonStampLeftMs === 0 && this.seasonComplete) {
        this.seasonComplete = null;
        changed = true;
      }
    }
    if (this.styleStampLeftMs > 0) {
      this.styleStampLeftMs = Math.max(0, this.styleStampLeftMs - dt);
      if (this.styleStampLeftMs === 0 && this.styleUnlocked) {
        this.styleUnlocked = null;
        changed = true;
      }
    }
    if (this.sparkleLeftMs > 0) {
      this.sparkleLeftMs = Math.max(0, this.sparkleLeftMs - dt);
      if (this.sparkleLeftMs === 0) changed = true;
    }
    if (changed) this.emit();
  }

  private tickHunt(dt: number): boolean {
    const phase = this.app.phase;
    if (phase === 'HUNT_HIDING' || phase === 'HUNT_SEEKING') {
      // 찾으러 걸어 다니는 시간도 아이의 플레이 시간이다(붙잡기는 한 번에 10초뿐). 숨기기는 보호자 시간이라 세지 않는다
      if (phase === 'HUNT_SEEKING') this.activeMs += dt;
      if (this.huntSession) {
        const next = huntTick(this.huntSession, dt);
        if (next !== this.huntSession) {
          this.huntSession = next;
          if (!next.nudge && this.huntMessage === MSG.tooFar) this.huntMessage = null;
        }
        if (phase === 'HUNT_SEEKING') this.tickBell(dt);
        this.emit(); // 화살표·고리·종 상태는 매 프레임 바뀐다
      }
      return true;
    }
    if (phase === 'HUNT_ENCOUNTER') {
      this.activeMs += dt;
      if (this.huntEncounterStage === 'catch' && this.catchSession) {
        // 붙잡는 동안: 티니핑이 떠돌고 시간이 흐른다. 터치가 곧 입력이라 무입력 정지는 세지 않는다
        this.catchSession.tick(dt);
        const slot = this.huntSlot;
        if (slot !== null && this.catchSession.view().status === 'catching') this.d.ar?.moveHuntFriend(slot, this.catchSession.view().pos);
        this.afterCatchStep();
        this.emit();
        return true;
      }
      const view = this.currentSession()?.view() as { demoing?: boolean } | null | undefined;
      this.inactivity.setCounting(!view?.demoing);
      this.inactivity.tick(dt);
      if (this.inactivity.stage >= 1) {
        this.pause('inactive');
        return true;
      }
      this.currentSession()?.tick(dt);
      this.afterStep();
      this.emit();
      return true;
    }
    return false;
  }

  /**
   * 쥬얼스타폰의 종: 가장 가까운 못 찾은 친구까지의 거리로 세기를 정하고, 박자에 맞춰 울린다.
   * 감지 반경 = 단계의 visibleM + ringExtraM. 그림자는 visibleM 안이고 시야에 들어올 때 선다.
   */
  private tickBell(dt: number): void {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam) {
      this.phoneStrength = 0;
      this.phoneHz = 0;
      this.shadowSlots = [];
      this.nearestSlotId = null;
      return;
    }
    const def = HUNT_LEVELS[sess.level];
    const near = nearestUnfound(sess, cam.pos);
    this.nearestSlotId = near ? near.slot : null;
    if (near && near.dist <= def.tapM && this.huntFeedback === 'too-far') {
      this.huntMessage = null;
      this.huntFeedback = null;
      this.messageLeftMs = 0;
    }
    const strength = near ? ringStrength(near.dist, def.visibleM + CATCH.ringExtraM) : 0;
    const cue = bellCue(strength);
    this.phoneStrength = strength;
    this.phoneHz = cue.hz;
    this.shadowSlots = sess.friends
      .filter((f) => !f.found && Math.hypot(f.pos[0] - cam.pos[0], f.pos[1] - cam.pos[1], f.pos[2] - cam.pos[2]) <= def.visibleM && this.rectOf(f.slot, cam) !== null)
      .map((f) => f.slot);
    if (this.bellClock.advance(dt, cue.hz)) {
      this.ringId += 1;
      this.d.audio.bell?.(strength);
      this.d.audio.vibrate?.(cue.vibrateMs);
    }
  }

  // ───────── 일시정지 / 재개 / 종료 ─────────
  pause(reason: PauseReason): void {
    if (!['HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER'].includes(this.app.phase)) return;
    // 눌러 둔 hold를 해제한다 (보이지 않는 동안 누르기가 누적되지 않는다)
    this.currentSession()?.act({ type: 'cancel' });
    this.d.audio.stopVoice();
    this.dispatch({ type: 'PAUSE', reason });
    this.emit();
  }

  resume(): void {
    if (this.app.phase !== 'PAUSED') return;
    if (this.app.pauseReason === 'save-failed') return;
    this.inactivity.reset();
    this.notice = this.notice === 'tracking' ? null : this.notice;
    this.dispatch({ type: 'RESUME', needsPlacement: false });
    // 일시정지 중에 캐치 저장이 끝났다면 이제 월드 효과를 내고 찾기로 돌아간다
    if (this.catchUiOwed && this.phase() === 'HUNT_ENCOUNTER') this.completeHuntCatch();
    // 크게 어긋났다는 판단이 있었다면 재개한 뒤 "다시 숨기기"를 제안한다 (진행은 그대로)
    if (this.huntSession && this.huntOfferRehide && this.phase() === 'HUNT_SEEKING') this.emit();
    this.emit();
  }

  async quit(): Promise<void> {
    this.notice = null;
    await this.flush();
    await this.endAR();
    this.resetEncounter();
    this.dispatch({ type: 'QUIT' });
    await this.finishIfAllMet();
    this.emit();
  }

  /** 세 친구를 모두 만났는데 나가 버린 모험은 바로 마무리해 선물을 받을 수 있게 한다(새로고침 없이). */
  private async finishIfAllMet(): Promise<void> {
    const run = this.save.activeRun;
    if (!run || run.completedSlots.length !== run.slots.length) return;
    const at = this.iso();
    if (!(await this.update((cur) => applyFinish(cur, run.id, at, this.d.content)))) return;
    if (this.save.pendingReward) this.dispatch({ type: 'OPEN_REWARD' });
  }

  private async endAR(): Promise<void> {
    this.unsubAR?.();
    this.unsubAR = null;
    this.scene = null;
    try {
      await this.d.ar?.end();
    } catch {
      /* 이미 끝난 세션 */
    }
  }

  private resetEncounter(): void {
    this.plan = null;
    this.mini = null;
    this.capture = null;
    this.catchSession = null;
    this.revealedSlots.clear();
    this.stageModel = null;
    this.pendingCatchResult = null;
  }

  private onARStatus(e: ARRuntimeEvent): void {
    switch (e.type) {
      case 'tracking-lost':
        this.notice = 'tracking';
        this.pause('tracking');
        void this.d.audio.playCue('pauseTracking');
        break;
      case 'tracking-recovered':
        // 자동 재개하지 않는다. 사용자가 `계속 놀자`를 눌러야 한다.
        this.emit();
        break;
      case 'discontinuity':
        // 숨긴 위치가 틀어졌을 수 있으니 재개할 때 "다시 숨기기"를 제안한다 (이미 찾은 친구는 유지)
        if (this.huntSession) this.huntOfferRehide = true;
        this.pause('tracking');
        break;
      case 'ended': {
        // OS가 XR을 강제 종료: 진행은 이미 캐치마다 저장되어 있다. 자동으로 세션을 다시 요청하지 않는다.
        this.unsubAR?.();
        this.unsubAR = null;
        this.scene = null;
        this.resetEncounter();
        this.dispatch({ type: 'QUIT' });
        void this.finishIfAllMet().then(() => this.emit());
        this.emit();
        break;
      }
      default:
        this.emit();
    }
  }

  // ───────── 정원 ─────────
  readonly garden = {
    placeDecoration: (slot: number, id: string) => this.editGarden((s) => gardenOps.placeDecoration(s, slot, id, this.d.content)),
    clearDecoration: (slot: number) => this.editGarden((s) => gardenOps.clearDecoration(s, slot)),
    placeFriend: (slot: number, id: string) => this.editGarden((s) => gardenOps.placeFriend(s, slot, id)),
    clearFriend: (slot: number) => this.editGarden((s) => gardenOps.clearFriend(s, slot)),
    setBackground: (worldId: string) => this.editGarden((s) => gardenOps.setBackground(s, worldId, this.d.content)),
    /** `되돌리기` 1단계: 편집 직전의 정원 배치로 복원한다 */
    restore: (garden: SaveV1['garden']) => this.editGarden((s) => ({ ...s, revision: s.revision + 1, garden })),
  };

  async setFavorite(characterId: string | null): Promise<void> {
    await this.editGarden((s) => {
      if (characterId !== null && !Object.hasOwn(s.friends, characterId)) return s;
      if (s.favoriteCharacterId === characterId) return s;
      return { ...s, revision: s.revision + 1, favoriteCharacterId: characterId };
    });
  }

  // ───────── 보호자: 백업 / 초기화 ─────────
  exportJson(): Promise<string> {
    return this.d.repo.exportJson();
  }

  /** 검증에 실패하면 던지고 현재 기록은 그대로 둔다. 읽기 전용 창에서는 쓰지 않는다 */
  async importJson(text: string): Promise<void> {
    if (this.readOnly) throw new Error('다른 창에서 놀고 있어서 지금은 가져올 수 없어요');
    await this.flush();
    this.save = await this.d.repo.importJson(text);
    this.issueBase = this.d.repo.persistent ? null : 'unavailable';
    this.saveFailed = false;
    this.d.audio.setSettings(this.save.settings);
    this.emit();
  }

  /**
   * 보호자 화면에서 한 번 더 확인한 뒤에만 호출한다. 직전 기록은 저장소 백업에 남는다.
   * 손상된 기록은 가져오기 규칙(손상 상태에서만 교체 허용)을 통해 새 기록으로 바꾼다.
   */
  async resetAll(): Promise<void> {
    if (this.readOnly) return;
    await this.flush();
    const fresh = createDefaultSave(this.iso(), this.d.content);
    try {
      this.save = await this.d.repo.importJson(JSON.stringify(fresh));
      this.issueBase = this.d.repo.persistent ? null : 'unavailable';
      this.saveFailed = false;
    } catch {
      // 저장소에 쓸 수 없으면 메모리에서라도 새로 시작한다. 기존 기록은 건드리지 않았다.
      this.save = fresh;
    }
    this.resetEncounter();
    this.app = { ...initialAppState, phase: 'HOME' };
    this.epoch++;
    this.emit();
  }

  private async editGarden(fn: (s: SaveV1) => SaveV1): Promise<void> {
    const at = this.iso();
    await this.update((cur) => {
      const next = fn(cur);
      return next === cur ? cur : { ...next, updatedAt: at };
    });
    this.emit();
  }

  openGarden(): void {
    this.dispatch({ type: 'OPEN_GARDEN' });
    this.emit();
  }
  /** 도감 화면 (홈에서만). 놀이 중에는 열리지 않는다 */
  openCollection(): void {
    this.dispatch({ type: 'OPEN_COLLECTION' });
    this.emit();
  }
  openPhoneStyle(): void {
    this.dispatch({ type: 'OPEN_PHONE_STYLE' });
    this.emit();
  }
  closePhoneStyle(): void {
    this.dispatch({ type: 'CLOSE_PHONE_STYLE' });
    this.emit();
  }
  closeCollection(): void {
    this.dispatch({ type: 'CLOSE_COLLECTION' });
    this.emit();
  }
  goHome(): void {
    this.dispatch({ type: 'GO_HOME' });
    this.emit();
  }
  dismissNotice(): void {
    this.notice = this.notice === 'rest' ? null : this.notice;
    this.emit();
  }
}

