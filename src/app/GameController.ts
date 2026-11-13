import type { AudioService } from '../audio/AudioService';
import { GAME_CONFIG } from '../core/config';
import { clampDt } from '../core/clock';
import { acceptLevelOffer } from '../core/difficulty';
import { planEncounter } from '../core/encounterPlanner';
import * as gardenOps from '../core/garden';
import { reduce, initialAppState, type AppEvent, type AppState, type PauseReason } from '../core/gameReducer';
import { InactivityTracker } from '../core/hints';
import { createCapture, createMiniGame, createPeek, type MiniAction, type MiniSession } from '../core/minigames';
import type { CaptureView } from '../core/minigames/capture';
import { applyCatch, applyFinish, beginPetalRedemption, cancelPendingReward, choosePendingReward, nextStoryEpisodeId, recoverOnBoot, setHuntLevel, startHunt, startRun } from '../core/progression';
import { HUNT_COUNT } from '../core/hunt/config';
import { createHunt, finishEncounter, help as huntHelp, hide as huntHide, startSeeking, tapFriend, tick as huntTick, undoHide, type HuntSession } from '../core/hunt/hunt';
import { pickFriendsForRound } from '../core/hunt/hiding';
import type { HuntLevel } from '../core/hunt/types';
import { MSG, arrowForSession, emptyUi, nearestUnfound, sessionForRun, slotsForRun, type HuntUiView } from './huntFlow';
import { pickWorldFriend } from '../xr/worldPick';
import type { ScreenRect } from '../render/ScenePort';
import { createDefaultSave } from '../core/saveSchema';
import type { EncounterPlan, GameContent, GameMode, MiniResult, SaveV1 } from '../core/types';
import type { ScenePort, StageModel } from '../render/ScenePort';
import { buildStage } from '../render/StageBuilder';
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
  capture: CaptureView | null;
  stage: StageModel | null;
  /** 단계가 바뀔 때마다 오른다. 낡은 입력을 버리는 데 쓴다 (inputEpoch) */
  epoch: number;
  caption: string | null;
  notice: Notice;
  storageIssue: StorageIssue;
  newFriend: boolean;
  lastCaughtId: string | null;
  arSupport: ARSupport;
  canResume: boolean;
  /** 저장소가 새로고침 뒤에도 남는가 (메모리 대체면 false) */
  persistent: boolean;
  activeSlotIndex: number;
  /** 이어서 놀 모험의 id (모험 선택 카드용) */
  episodeId: string | null;
  scene: ScenePort | null;
  /** 숨바꼭질 화면이 읽는 상태. 사냥 중이 아니면 null */
  hunt: HuntUiView | null;
  /** 사냥 시작(AR 세션) 실패 직후 true. 홈이 "AR이 되는 기기에서…" 안내를 보여 준다 */
  huntStartFailed: boolean;
}

const NO_AR: ARSupport = { supported: false, reason: 'no-webxr' };

export class GameController {
  private app: AppState = initialAppState;
  private save!: SaveV1;
  private plan: EncounterPlan | null = null;
  private mini: MiniSession<unknown> | null = null;
  private peek: MiniSession<unknown> | null = null;
  private capture: MiniSession<CaptureView> | null = null;
  private pendingCatchResult: MiniResult | null = null;
  private stageModel: StageModel | null = null;
  private epoch = 0;
  private notice: Notice = null;
  private issueBase: StorageIssue = null;
  private saveFailed = false;
  private caption: string | null = null;
  private newFriend = false;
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
  private huntEncounterStage: 'request' | 'capture' | null = null;
  private huntSlot: number | null = null;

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
      lastCaughtId: this.lastCaughtId,
      arSupport: this.arSupport,
      canResume: !!run && run.completedSlots.length < GAME_CONFIG.encounterCount,
      persistent: this.d.repo.persistent,
      activeSlotIndex: run?.activeSlotIndex ?? 0,
      episodeId: run?.episodeId ?? (this.save ? nextStoryEpisodeId(this.save, this.d.content) : null),
      scene: this.scene,
      hunt: this.huntUi(),
      huntStartFailed: this.huntStartFailed,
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
      if (wasCatch && this.save.friends[this.lastCaughtId ?? ''] !== undefined) {
        if (this.phase() === 'HUNT_ENCOUNTER') this.completeHuntCatch();
        else this.completeCatchUi();
      }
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

  async saveSettings(patch: Partial<SaveV1['settings']>): Promise<void> {
    const at = this.iso();
    const ok = await this.update((cur) => ({ ...cur, settings: { ...cur.settings, ...patch }, revision: cur.revision + 1, updatedAt: at }));
    if (ok) {
      this.d.audio.setSettings(this.save.settings);
      this.scene?.setReducedMotion(this.save.settings.reducedMotion);
    }
    this.emit();
  }

  private iso(): string {
    return new Date(this.d.now()).toISOString();
  }

  // ───────── 홈 → 모험 → 모드 ─────────
  openAdventures(): void {
    this.recoverUnfinishedRun();
    this.dispatch({ type: 'OPEN_ADVENTURES' });
    this.emit();
  }

  /** episodeId를 생략하면 이어서 하거나(없으면) 다음 이야기를 확정한다. 첫 실행은 선택 화면 없이 w1-e1이다. */
  async confirmAdventure(episodeId?: string): Promise<void> {
    try {
      if (this.app.phase === 'HOME' || this.app.phase === 'GARDEN') this.dispatch({ type: 'OPEN_ADVENTURES' });
      this.recoverUnfinishedRun();
      if (this.save.pendingReward) {
        // 받지 않은 선물이 있으면 새 모험보다 먼저 고르게 한다.
        this.dispatch({ type: 'OPEN_REWARD' });
        this.emit();
        return;
      }
      const run = this.save.activeRun;
      const resume = !!run && run.completedSlots.length < GAME_CONFIG.encounterCount;
      if (!resume) {
        const id = episodeId ?? nextStoryEpisodeId(this.save, this.d.content);
        if (!id) {
          this.emit();
          return;
        }
        const replay = this.save.completedEpisodeIds.includes(id);
        const req = { kind: (replay ? 'replay' : 'story') as 'story' | 'replay', episodeId: id, seed: this.d.newSeed(), runId: this.d.newId(), nowIso: this.iso() };
        if (!(await this.update((cur) => startRun(cur, req, this.d.content)))) return;
      }
      this.dispatch({ type: 'CONFIRM_ADVENTURE', resumeMidRun: resume });
    } catch {
      /* 시작할 수 없는 상태(이미 진행 중 등)는 조용히 현재 화면에 머문다. 던지면 아이 화면에 아무 반응이 없다 */
    }
    this.emit();
  }

  async chooseMode(mode: GameMode, overlayRoot?: HTMLElement): Promise<void> {
    if (this.app.phase !== 'MODE_SELECT') return;
    if (mode === 'flat') {
      this.dispatch({ type: 'START_2D' });
      this.enterEncounterIfResuming();
      this.emit();
      return;
    }
    const ar = this.d.ar;
    if (!ar || !this.arSupport.supported || !overlayRoot) return;
    this.dispatch({ type: 'START_AR' });
    this.emit();
    try {
      this.scene = await ar.start(overlayRoot);
      this.unsubAR = ar.subscribe((e) => this.onARStatus(e));
      this.dispatch({ type: 'AR_READY' });
    } catch {
      this.dispatch({ type: 'AR_FAILED' });
    }
    this.emit();
  }

  /** 발견(FIND) 단계 화면을 그리기 위한 현재 숨바꼭질 상태 */
  peekView(): unknown {
    return this.peek?.view() ?? null;
  }

  preloadAR(): Promise<void> {
    return this.d.ar ? this.d.ar.preload().catch(() => {}) : Promise.resolve();
  }

  confirmPlacement(): void {
    if (this.app.phase !== 'AR_PLACEMENT') return;
    if (!this.d.ar?.confirmPlacement()) return; // 안정 후보가 없으면 무대 없이 시작하지 않는다
    this.dispatch({ type: 'PLACED', restoreTo: this.placementRestore() });
    this.enterEncounterIfResuming();
    this.emit();
  }

  /** 재배치(다시 놓기)로 들어왔다면 놀던 단계로 돌아간다 */
  private placementRestore(): AppState['phase'] | null {
    const back = this.pausedFrom;
    this.pausedFrom = null;
    return back && ['FIND', 'REQUEST', 'CAPTURE', 'FRIEND_CARD'].includes(back) ? back : null;
  }
  private pausedFrom: AppState['phase'] | null = null;

  private enterEncounterIfResuming(): void {
    if (this.phase() === 'FIND') this.beginEncounter();
  }

  /** dispatch 뒤의 현재 단계 (TS의 제어 흐름 좁히기를 피한다) */
  private phase(): AppState['phase'] {
    return this.app.phase;
  }

  startTap(): void {
    if (this.app.phase !== 'INTRO') return;
    this.dispatch({ type: 'START_TAP' });
    this.beginEncounter();
    this.emit();
  }

  // ───────── 한 만남 ─────────
  private beginEncounter(): void {
    const run = this.save.activeRun;
    if (!run) return;
    const slot = run.slots[run.activeSlotIndex]!;
    const world = this.d.content.worlds.find((w) => w.id === run.worldId)!;
    this.plan = planEncounter({ slot, slotIndex: run.activeSlotIndex, save: this.save, run, worldCap: world.levelCap });
    this.peek = createPeek({ seed: this.plan.seed, propCount: this.plan.peekPropCount, revealed: this.plan.peekRevealed });
    this.mini = null;
    this.capture = null;
    this.pendingCatchResult = null;
    this.newFriend = false;
    this.inactivity.reset();
    this.inactivity.setCounting(true);
    this.refreshStage('find');
    void this.d.audio.playCue('peek');
  }

  private refreshStage(phase: 'find' | 'request' | 'capture' | 'card'): void {
    const run = this.save.activeRun;
    const slot = run?.slots[run.activeSlotIndex];
    if (!run || !slot) return;
    const { content } = this.d;
    const ch = content.characters.find((c) => c.id === slot.characterId)!;
    const appearance = content.appearances.find((a) => a.id === (this.save.friends[ch.id]?.activeAppearanceId ?? ch.primaryAppearanceId)) ?? null;
    const built = buildStage(
      { episodeId: run.episodeId ?? 'w1-e1', variantId: slot.variantId, phase, completedEpisodeIds: this.save.completedEpisodeIds },
      content,
    );
    const peekView = this.peek?.view() as { hiddenId: string | null; friendExposure: number; revealed: boolean } | undefined;
    const hidden = phase === 'find' && !!peekView && !peekView.revealed;
    this.stageModel = {
      worldId: run.worldId,
      character: {
        appearance,
        nameKo: ch.nameKo,
        pose: phase === 'card' ? 'happy' : hidden ? 'peek' : 'idle',
        nx: 0.5,
        exposure: peekView?.friendExposure ?? 1,
        hiddenBehind: hidden ? peekView!.hiddenId : null,
      },
      props: built.props,
      changes: built.changes,
    };
    this.scene?.setStage(this.stageModel);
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
  cancelPress(): void {
    const s = this.currentSession();
    if (!s || this.app.phase === 'PAUSED') return;
    s.act({ type: 'cancel' });
    this.afterStep();
    this.emit();
  }
  help(): void {
    const s = this.currentSession();
    if (!s || this.app.phase === 'PAUSED') return;
    this.inactivity.reset();
    s.act({ type: 'help' });
    this.afterStep();
    this.emit();
  }

  private currentSession(): MiniSession<unknown> | null {
    switch (this.app.phase) {
      case 'FIND':
        return this.peek;
      case 'REQUEST':
        return this.mini;
      case 'CAPTURE':
        return this.capture as MiniSession<unknown> | null;
      case 'HUNT_ENCOUNTER':
        return this.huntEncounterStage === 'capture' ? (this.capture as MiniSession<unknown> | null) : this.mini;
      default:
        return null;
    }
  }

  /** 디버그/e2e 시임: 현재 단계를 끝내는 행동을 실행한다 */
  debugSolveStep(): boolean {
    const s = this.currentSession();
    if (!s) return false;
    const epoch = this.epoch;
    for (const a of s.debugSolution()) this.act(a, epoch);
    // 시간 기반 연출(열림 500ms, echo 반응 등)은 짧게 흘려보내 마무리한다.
    for (let i = 0; i < 80 && !s.done && this.epoch === epoch; i++) {
      this.tick(50);
      if ((this.app.phase === 'REQUEST' || this.app.phase === 'HUNT_ENCOUNTER') && this.mini === s) for (const a of s.debugSolution()) this.act(a, this.epoch);
    }
    return true;
  }

  private afterStep(): void {
    const phase = this.app.phase;
    if (phase === 'HUNT_ENCOUNTER') {
      if (this.huntEncounterStage === 'request' && this.mini?.done) this.afterHuntRequest();
      else if (this.huntEncounterStage === 'capture' && this.capture?.done) void this.finishCatch();
      return;
    }
    if (phase === 'FIND' && this.peek?.done) {
      this.dispatch({ type: 'FOUND' });
      const plan = this.plan!;
      this.mini = createMiniGame(plan);
      this.inactivity.reset();
      this.refreshStage('request');
      void this.d.audio.playCue(plan.miniGameId);
    } else if (phase === 'REQUEST' && this.mini?.done) {
      this.pendingCatchResult = this.mini.result();
      this.dispatch({ type: 'REQUEST_DONE' });
      this.capture = createCapture({ holdMs: this.plan!.captureHoldMs });
      const r = this.save.activeRun!;
      this.captureSlot = { runId: r.id, slotIndex: r.activeSlotIndex };
      this.inactivity.setCounting(true);
      this.refreshStage('capture');
      this.d.audio.sfx('chime');
      void this.d.audio.playCue('capture');
    } else if (phase === 'CAPTURE' && this.capture?.done) {
      void this.finishCatch();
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
      const ok = await this.update((cur) => applyCatch(cur, { runId, slotIndex, result, nowIso: at }, this.d.content));
      if (ok) {
        this.catchPending = false;
        this.captureSlot = null;
        if (this.app.phase === 'HUNT_ENCOUNTER') this.completeHuntCatch();
        else if (this.app.phase === 'CAPTURE') this.completeCatchUi();
        else this.catchUiOwed = true; // 일시정지 중이면 재개할 때 친구 카드(사냥은 월드 효과)를 보여 준다
      }
    } finally {
      this.catching = false;
    }
  }
  private catching = false;
  private catchPending = false;
  private catchUiOwed = false;
  private captureSlot: { runId: string; slotIndex: number } | null = null;

  private completeCatchUi(): void {
    this.catchUiOwed = false;
    this.dispatch({ type: 'CAUGHT' });
    this.refreshStage('card');
    this.checkBreak();
    void this.d.audio.playCue(this.newFriend ? 'new-friend' : 'again');
    this.pendingCatchResult = null;
    this.emit();
  }

  private checkBreak(): void {
    const limitMs = this.save.settings.breakMinutes * 60_000;
    if (!this.restNoticeShown && this.activeMs >= limitMs) {
      this.restNoticeShown = true;
      this.notice = 'rest';
      void this.d.audio.playCue('rest');
    }
  }

  async nextFriend(): Promise<void> {
    if (this.app.phase !== 'FRIEND_CARD') return;
    const run = this.save.activeRun;
    const remaining = run ? GAME_CONFIG.encounterCount - run.completedSlots.length : 0;
    this.notice = this.notice === 'rest' ? null : this.notice;
    this.dispatch({ type: 'NEXT_FRIEND', remaining });
    if (this.phase() === 'FIND') this.beginEncounter();
    this.emit();
  }

  async finishAdventure(): Promise<void> {
    const run = this.save.activeRun;
    if (!run) return;
    const at = this.iso();
    // 마지막 장면(모험 마감)을 보여 준 뒤 finish를 저장하고, XR을 종료한 다음 보상 화면으로 간다.
    if (!(await this.update((cur) => applyFinish(cur, run.id, at, this.d.content)))) return;
    await this.endAR();
    this.dispatch({ type: 'FINISH_SHOWN', hasPendingReward: !!this.save.pendingReward });
    this.resetEncounter();
    this.emit();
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
      offerRehide: this.huntOfferRehide,
      canStartSeeking: sess.phase === 'HIDING' && sess.friends.length === sess.roster.length && sess.roster.length > 0,
    };
  }

  /**
   * 숨바꼭질 시작/이어하기. AR 세션을 연다(사용자 제스처 안에서). AR이 없거나 거부되면 홈에 머문다(AR 전용).
   * 저장된 hunt 판이 있으면 새 판을 만들지 않고 이어서 한다: 못 찾은 친구만 다시 숨긴다.
   */
  async startHuntRound(overlayRoot: HTMLElement): Promise<void> {
    this.huntStartFailed = false;
    const ar = this.d.ar;
    if (!ar || !this.arSupport.supported) {
      this.huntStartFailed = true;
      this.emit();
      return;
    }
    if (this.save.pendingReward) {
      this.dispatch({ type: 'OPEN_REWARD' });
      this.emit();
      return;
    }
    let resumedExisting = false;
    try {
      this.recoverUnfinishedRun();
      const existing = this.save.activeRun;
      const resume = !!existing && existing.kind === 'hunt' && existing.completedSlots.length < existing.slots.length;
      resumedExisting = resume;
      if (!resume && !existing) {
        const roster = this.d.content.characters.map((c) => c.id);
        const ids = pickFriendsForRound(roster, this.d.newSeed());
        const req = { seed: this.d.newSeed(), runId: this.d.newId(), nowIso: this.iso(), characterIds: ids };
        if (!(await this.update((cur) => startHunt(cur, req, this.d.content)))) return;
      } else if (existing && existing.kind !== 'hunt') {
        // 예전 '이야기 모험' 진행이 남아 있다. 숨바꼭질이 그것을 대체하므로 포기 처리하고 새 판을 연다.
        // 이미 저장된 친구·친밀도·장식은 그대로 남고, 마무리되지 않은 이야기는 완료로 치지 않는다(보상 중복 없음).
        const roster = this.d.content.characters.map((c) => c.id);
        const ids = pickFriendsForRound(roster, this.d.newSeed());
        const req = { seed: this.d.newSeed(), runId: this.d.newId(), nowIso: this.iso(), characterIds: ids };
        const at = this.iso();
        if (!(await this.update((cur) => (cur.activeRun?.id === existing.id ? { ...cur, activeRun: null, revision: cur.revision + 1, updatedAt: at } : cur)))) return;
        if (!(await this.update((cur) => startHunt(cur, req, this.d.content)))) return;
      }
    } catch {
      this.huntStartFailed = true;
      this.emit();
      return;
    }

    try {
      this.scene = await ar.start(overlayRoot);
      this.unsubAR = ar.subscribe((e) => this.onARStatus(e));
    } catch {
      this.huntStartFailed = true;
      // 시작하지 못했으니 방금 만든 *새* 판은 남겨 두지 않는다(재시도하면 다시 만든다).
      // 이미 찾은 친구가 있는 이어하기 판은 그대로 둔다.
      const created = this.save.activeRun;
      if (created && created.kind === 'hunt' && created.completedSlots.length === 0 && !resumedExisting) {
        await this.update((cur) => (cur.activeRun?.id === created.id ? { ...cur, activeRun: null, revision: cur.revision + 1, updatedAt: this.iso() } : cur));
      }
      this.emit();
      return;
    }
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

  /** 월드에서 눌린 점. HUD 위의 탭과 낡은 epoch는 무시한다 */
  tapWorld(pointer: { x: number; y: number }, epoch: number): void {
    const sess = this.huntSession;
    const cam = this.d.ar?.cameraState();
    if (!sess || !cam || epoch !== this.epoch || this.app.phase !== 'HUNT_SEEKING') return;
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
    const target = sess.friends.find((f) => f.slot === slot)!;
    const dist = Math.hypot(target.pos[0] - cam.pos[0], target.pos[1] - cam.pos[1], target.pos[2] - cam.pos[2]);
    const { session, feedback } = tapFriend(sess, slot, dist);
    this.huntSession = session;
    this.huntFeedback = feedback;
    if (feedback === 'too-far') {
      this.huntMessage = MSG.tooFar; // 벌이 아니다: 친구가 몸을 흔들며 안내한다
      this.d.ar?.huntEffect('bounce', slot);
      this.emit();
      return;
    }
    if (feedback !== 'found') {
      this.emit();
      return;
    }
    this.huntMessage = null;
    this.beginHuntEncounter(slot);
  }

  setHuntBlockers(rects: ScreenRect[]): void {
    this.huntBlockers = rects;
  }

  private beginHuntEncounter(slot: number): void {
    const run = this.save.activeRun!;
    const world = this.d.content.worlds.find((w) => w.id === run.worldId)!;
    const base = planEncounter({ slot: run.slots[slot]!, slotIndex: slot, save: this.save, run, worldCap: world.levelCap });
    // 숨바꼭질에서는 친구가 이미 눈앞에 나타났으므로 "발견 소품 탭" 단계가 없다. 곧바로 부탁이다.
    this.plan = { ...base, peekRevealed: true, peekPropCount: 0 };
    this.mini = createMiniGame(this.plan);
    this.capture = null;
    this.pendingCatchResult = null;
    this.huntSlot = slot;
    this.huntEncounterStage = 'request';
    this.newFriend = !(run.slots[slot]!.characterId in this.save.friends);
    this.lastCaughtId = run.slots[slot]!.characterId;
    this.inactivity.reset();
    this.inactivity.setCounting(true);
    this.dispatch({ type: 'HUNT_ENCOUNTER' });
    this.d.ar?.huntEffect('bounce', slot);
    void this.d.audio.playCue(this.plan.miniGameId);
    this.emit();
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
        return { slot: f.slot, pos: f.pos, found: f.found, appearance: a, color: palette[i % palette.length]! };
      }),
    );
    this.d.ar?.setHuntFrame({ level: sess.level, helped: (slot) => this.huntSession?.helpLevel[slot] ?? 0 });
  }

  /** 부탁이 끝났을 때 하트 캐치 단계로 */
  private afterHuntRequest(): void {
    this.pendingCatchResult = this.mini!.result();
    this.capture = createCapture({ holdMs: this.plan!.captureHoldMs });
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
    this.d.ar?.markHuntFound(slot);
    this.d.ar?.huntEffect('burst', slot);
    this.d.ar?.showFootprints(null);
    this.d.audio.sfx('catch');
    void this.d.audio.playCue(this.newFriend ? 'new-friend' : 'again');
    this.plan = null;
    this.mini = null;
    this.capture = null;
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
    if (this.tickHunt(dt)) return;
    const playing = ['FIND', 'REQUEST', 'CAPTURE'].includes(this.app.phase);
    if (!playing) return;
    this.activeMs += dt;
    // 시범(demoing)은 무응답으로 세지 않는다. 시범이 끝나면 자동으로 다시 센다.
    const view = this.currentSession()?.view() as { demoing?: boolean } | null | undefined;
    this.inactivity.setCounting(!view?.demoing);
    this.inactivity.tick(dt);
    if (this.inactivity.stage >= 1) {
      this.pause('inactive');
      return;
    }
    const s = this.currentSession();
    s?.tick(dt);
    this.afterStep();
    this.emit();
  }

  /**
   * 사냥 단계의 시간. 숨기는 중·걸어 다니며 찾는 중에는 무입력 정지를 세지 않는다(걷는 동안 화면을 누르지 않는 것이 정상).
   * 부탁 놀이·캐치 중에만 30초 무입력 정지가 적용된다. 이 단계를 처리했으면 true.
   */
  private tickHunt(dt: number): boolean {
    const phase = this.app.phase;
    if (phase === 'HUNT_HIDING' || phase === 'HUNT_SEEKING') {
      if (this.huntSession) {
        const next = huntTick(this.huntSession, dt);
        if (next !== this.huntSession) {
          this.huntSession = next;
          if (!next.nudge && this.huntMessage === MSG.tooFar) this.huntMessage = null;
        }
        this.emit(); // 화살표·고리 상태는 매 프레임 바뀐다
      }
      return true;
    }
    if (phase === 'HUNT_ENCOUNTER') {
      this.activeMs += dt;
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

  // ───────── 일시정지 / 재개 / 종료 ─────────
  pause(reason: PauseReason): void {
    if (!['AR_PLACEMENT', 'INTRO', 'FIND', 'REQUEST', 'CAPTURE', 'FRIEND_CARD', 'HUNT_HIDING', 'HUNT_SEEKING', 'HUNT_ENCOUNTER'].includes(this.app.phase)) return;
    // 눌러 둔 hold를 해제한다 (보이지 않는 동안 누르기가 누적되지 않는다)
    this.currentSession()?.act({ type: 'cancel' });
    this.d.audio.stopVoice();
    this.dispatch({ type: 'PAUSE', reason });
    this.emit();
  }

  resume(): void {
    if (this.app.phase !== 'PAUSED') return;
    if (this.app.pauseReason === 'save-failed') return;
    const needsPlacement = this.app.pauseReason === 'tracking' && this.app.mode === 'ar' && this.trackingNeedsReplace;
    this.pausedFrom = needsPlacement ? (this.app.returnState?.phase ?? null) : null;
    this.trackingNeedsReplace = false;
    this.inactivity.reset();
    this.notice = this.notice === 'tracking' ? null : this.notice;
    this.dispatch({ type: 'RESUME', needsPlacement });
    if (needsPlacement) this.d.ar?.restartPlacement(); // 진행은 보존한 채 배치 모드만 다시 연다
    // 일시정지 중에 캐치 저장이 끝났다면 이제 친구 카드를 보여 준다
    if (this.catchUiOwed && this.phase() === 'CAPTURE') this.completeCatchUi();
    else if (this.catchUiOwed && this.phase() === 'HUNT_ENCOUNTER') this.completeHuntCatch();
    // 크게 어긋났다는 판단이 있었다면 재개한 뒤 "다시 숨기기"를 제안한다 (진행은 그대로)
    if (this.huntSession && this.huntOfferRehide && this.phase() === 'HUNT_SEEKING') this.emit();
    this.emit();
  }
  private trackingNeedsReplace = false;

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
    if (!run || run.completedSlots.length !== GAME_CONFIG.encounterCount) return;
    const at = this.iso();
    if (!(await this.update((cur) => applyFinish(cur, run.id, at, this.d.content)))) return;
    if (this.save.pendingReward) this.dispatch({ type: 'OPEN_REWARD' });
  }

  async switchTo2D(): Promise<void> {
    if (this.app.phase !== 'PAUSED' && this.app.phase !== 'AR_PLACEMENT') return;
    await this.endAR();
    this.dispatch({ type: 'START_2D' });
    this.enterEncounterIfResuming();
    this.emit();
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
    this.peek = null;
    this.capture = null;
    this.stageModel = null;
    this.pendingCatchResult = null;
  }

  private readonly placementListeners = new Set<(e: 'placement-ready' | 'placement-lost') => void>();

  /** AR 배치 화면이 안정 후보 상태를 구독한다 */
  onARPlacement(cb: (e: 'placement-ready' | 'placement-lost') => void): () => void {
    this.placementListeners.add(cb);
    return () => void this.placementListeners.delete(cb);
  }

  private onARStatus(e: ARRuntimeEvent): void {
    switch (e.type) {
      case 'placement-ready':
      case 'placement-lost':
        this.placementListeners.forEach((l) => l(e.type as 'placement-ready' | 'placement-lost'));
        break;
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
        if (this.huntSession) {
          // 숨바꼭질: 무대를 다시 놓는 게 아니라, 숨긴 위치가 틀어졌을 수 있으니 "다시 숨기기"를 제안한다
          this.huntOfferRehide = true;
        } else {
          this.trackingNeedsReplace = true;
        }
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
  goHome(): void {
    this.dispatch({ type: 'GO_HOME' });
    this.emit();
  }
  dismissNotice(): void {
    this.notice = this.notice === 'rest' ? null : this.notice;
    this.emit();
  }
}

