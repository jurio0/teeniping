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
import { applyCatch, applyFinish, beginPetalRedemption, cancelPendingReward, choosePendingReward, nextStoryEpisodeId, recoverOnBoot, startRun } from '../core/progression';
import { createDefaultSave } from '../core/saveSchema';
import type { EncounterPlan, GameContent, GameMode, MiniResult, SaveV1 } from '../core/types';
import type { ScenePort, StageModel } from '../render/ScenePort';
import { buildStage } from '../render/StageBuilder';
import { RevisionConflictError, claimWriter, type SaveRepository } from '../storage/SaveRepository';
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

export type Notice = null | 'storage-unavailable' | 'save-failed' | 'corrupt' | 'rest' | 'tracking' | 'read-only';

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
      newFriend: this.newFriend,
      lastCaughtId: this.lastCaughtId,
      arSupport: this.arSupport,
      canResume: !!run && run.completedSlots.length < GAME_CONFIG.encounterCount,
      persistent: this.d.repo.persistent,
      activeSlotIndex: run?.activeSlotIndex ?? 0,
      episodeId: run?.episodeId ?? (this.save ? nextStoryEpisodeId(this.save, this.d.content) : null),
      scene: this.scene,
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
    this.readOnly = !(await (this.d.claimWriter ?? claimWriter)());
    const loaded = await repo.load();
    if (loaded.kind === 'ok') {
      this.save = recoverOnBoot(loaded.save, content);
      if (this.save !== loaded.save) await this.persist(this.save);
    } else {
      // empty이거나 corrupt: 손상된 기록은 절대 자동으로 덮어쓰지 않는다.
      this.save = createDefaultSave(new Date(now()).toISOString(), content);
      if (loaded.kind === 'corrupt') this.notice = 'corrupt';
    }
    if (this.notice === null) {
      if (this.readOnly) this.notice = 'read-only';
      else if (!repo.persistent) this.notice = 'storage-unavailable';
    }
    this.d.audio.setSettings(this.save.settings);
    this.arSupport = this.d.ar ? await this.d.ar.support().catch(() => NO_AR) : NO_AR;
    this.dispatch({ type: 'BOOT_OK' });
    if (this.save.pendingReward) this.dispatch({ type: 'OPEN_REWARD' });
    this.emit();
  }

  // ───────── 저장 ─────────
  /** 한 번에 하나씩 순서대로 저장한다. 실패하면 Error를 던진다. */
  private persist(next: SaveV1): Promise<void> {
    const run = async (): Promise<void> => {
      if (this.readOnly) throw new Error('read-only');
      await this.d.repo.commit(next);
    };
    const p = this.pendingSaves.then(run);
    this.pendingSaves = p.catch(() => {});
    return p;
  }

  /** 진행 중인 저장이 모두 끝날 때까지 기다린다 */
  async flush(): Promise<void> {
    await this.pendingSaves;
    await Promise.resolve();
  }

  private async commit(next: SaveV1): Promise<boolean> {
    try {
      await this.persist(next);
      this.save = next;
      this.failedSave = null;
      return true;
    } catch (e) {
      this.failedSave = next;
      if (e instanceof RevisionConflictError) {
        // 다른 창이 먼저 저장했다. 우리 변경은 보류해 두고 보호자가 다시 시도하게 한다.
      }
      this.enterSaveFailed();
      return false;
    }
  }

  private enterSaveFailed(): void {
    this.notice = 'save-failed';
    this.dispatch({ type: 'PAUSE', reason: 'save-failed' });
    this.emit();
  }

  async retrySave(): Promise<void> {
    const pending = this.failedSave;
    if (!pending) return;
    try {
      // 다른 창이 먼저 저장했다면 최신 revision에 맞춰 올려서 다시 시도한다.
      const loaded = await this.d.repo.load();
      const rebased = loaded.kind === 'ok' && loaded.save.revision >= pending.revision ? { ...pending, revision: loaded.save.revision + 1 } : pending;
      await this.persist(rebased);
      this.save = rebased;
      this.failedSave = null;
      this.notice = this.d.repo.persistent ? null : 'storage-unavailable';
      this.resumeFromSaveFailure();
    } catch {
      this.notice = 'save-failed';
    }
    this.emit();
  }

  private resumeFromSaveFailure(): void {
    if (this.app.phase === 'PAUSED' && this.app.pauseReason === 'save-failed') {
      this.dispatch({ type: 'RESUME', needsPlacement: false });
      // 저장하지 못했던 캐치가 있었다면 이제 확정된 것이므로 친구 카드로 간다.
      if (this.pendingCatchResult) {
        this.completeCatchUi();
      }
    }
  }

  async restoreBackup(): Promise<void> {
    try {
      this.save = await this.d.repo.restoreBackup();
      this.notice = null;
    } catch {
      this.notice = 'corrupt';
    }
    this.emit();
  }

  async saveSettings(patch: Partial<SaveV1['settings']>): Promise<void> {
    const next: SaveV1 = { ...this.save, settings: { ...this.save.settings, ...patch }, revision: this.save.revision + 1, updatedAt: this.iso() };
    if (await this.commit(next)) {
      this.d.audio.setSettings(next.settings);
      this.scene?.setReducedMotion(next.settings.reducedMotion);
    }
    this.emit();
  }

  private iso(): string {
    return new Date(this.d.now()).toISOString();
  }

  // ───────── 홈 → 모험 → 모드 ─────────
  openAdventures(): void {
    this.dispatch({ type: 'OPEN_ADVENTURES' });
    this.emit();
  }

  /** episodeId를 생략하면 이어서 하거나(없으면) 다음 이야기를 확정한다. 첫 실행은 선택 화면 없이 w1-e1이다. */
  async confirmAdventure(episodeId?: string): Promise<void> {
    if (this.app.phase === 'HOME' || this.app.phase === 'GARDEN') this.dispatch({ type: 'OPEN_ADVENTURES' });
    const run = this.save.activeRun;
    const resume = !!run && run.completedSlots.length < GAME_CONFIG.encounterCount;
    if (!resume) {
      const id = episodeId ?? nextStoryEpisodeId(this.save, this.d.content);
      if (!id) return;
      const replay = this.save.completedEpisodeIds.includes(id);
      const next = startRun(
        this.save,
        { kind: replay ? 'replay' : 'story', episodeId: id, seed: this.d.newSeed(), runId: this.d.newId(), nowIso: this.iso() },
        this.d.content,
      );
      if (!(await this.commit(next))) return;
    }
    this.dispatch({ type: 'CONFIRM_ADVENTURE', resumeMidRun: resume });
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
    this.d.ar?.confirmPlacement();
    this.dispatch({ type: 'PLACED', restoreTo: null });
    this.enterEncounterIfResuming();
    this.emit();
  }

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
      if (this.app.phase === 'REQUEST' && this.mini === s) for (const a of s.debugSolution()) this.act(a, this.epoch);
    }
    return true;
  }

  private afterStep(): void {
    const phase = this.app.phase;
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
      this.inactivity.setCounting(true);
      this.refreshStage('capture');
      this.d.audio.sfx('chime');
      void this.d.audio.playCue('capture');
    } else if (phase === 'CAPTURE' && this.capture?.done) {
      void this.finishCatch();
    }
  }

  /** 캐치 확정: 저장이 성공한 뒤에만 친구 카드를 보여 준다. 이벤트는 한 번만 적용된다. */
  private async finishCatch(): Promise<void> {
    if (this.catching) return;
    this.catching = true;
    try {
      const run = this.save.activeRun!;
      const slotIndex = run.activeSlotIndex;
      const slot = run.slots[slotIndex]!;
      const wasFriend = slot.characterId in this.save.friends;
      const next = applyCatch(
        this.save,
        { runId: run.id, slotIndex, result: this.pendingCatchResult, nowIso: this.iso() },
        this.d.content,
      );
      this.lastCaughtId = slot.characterId;
      this.newFriend = !wasFriend;
      this.d.audio.sfx('catch');
      if (await this.commit(next)) this.completeCatchUi();
    } finally {
      this.catching = false;
    }
  }
  private catching = false;

  private completeCatchUi(): void {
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
    this.dispatch({ type: 'NEXT_FRIEND', remaining });
    if (this.phase() === 'FIND') this.beginEncounter();
    this.emit();
  }

  async finishAdventure(): Promise<void> {
    const run = this.save.activeRun;
    if (!run) return;
    // 마지막 장면(모험 마감)을 보여 준 뒤 finish를 저장하고, XR을 종료한 다음 보상 화면으로 간다.
    const next = applyFinish(this.save, run.id, this.iso(), this.d.content);
    if (!(await this.commit(next))) return;
    await this.endAR();
    this.dispatch({ type: 'FINISH_SHOWN', hasPendingReward: !!this.save.pendingReward });
    this.resetEncounter();
    this.emit();
  }

  async pickReward(chosenId: string): Promise<void> {
    const p = this.save.pendingReward;
    if (!p) return;
    const next = choosePendingReward(this.save, p.id, chosenId, this.d.content);
    if (!(await this.commit(next))) return;
    this.dispatch({ type: 'REWARD_CHOSEN' });
    this.emit();
  }

  async startPetalRedemption(): Promise<void> {
    const next = beginPetalRedemption(this.save, this.d.content);
    if (!(await this.commit(next))) return;
    this.dispatch({ type: 'OPEN_REWARD' });
    this.emit();
  }

  async cancelReward(): Promise<void> {
    const next = cancelPendingReward(this.save);
    if (next === this.save) return;
    if (!(await this.commit(next))) return;
    this.dispatch({ type: 'REWARD_CHOSEN' });
    this.emit();
  }

  async answerLevelOffer(game: keyof SaveV1['skills'], accept: boolean): Promise<void> {
    const skills = { ...this.save.skills, [game]: acceptLevelOffer(this.save.skills[game], accept) };
    await this.commit({ ...this.save, skills, revision: this.save.revision + 1, updatedAt: this.iso() });
    this.emit();
  }

  // ───────── 시간 ─────────
  /** 프레임 루프에서 호출. wallDtMs는 실제 경과 시간이며 여기서 clamp한다. */
  tick(wallDtMs: number): void {
    const dt = clampDt(wallDtMs);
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

  // ───────── 일시정지 / 재개 / 종료 ─────────
  pause(reason: PauseReason): void {
    if (!['AR_PLACEMENT', 'INTRO', 'FIND', 'REQUEST', 'CAPTURE', 'FRIEND_CARD'].includes(this.app.phase)) return;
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
    this.trackingNeedsReplace = false;
    this.inactivity.reset();
    this.notice = this.notice === 'tracking' ? null : this.notice;
    this.dispatch({ type: 'RESUME', needsPlacement });
    this.emit();
  }
  private trackingNeedsReplace = false;

  async quit(): Promise<void> {
    await this.flush();
    await this.endAR();
    this.resetEncounter();
    this.dispatch({ type: 'QUIT' });
    this.emit();
  }

  async switchTo2D(): Promise<void> {
    if (this.app.phase !== 'PAUSED' && this.app.phase !== 'AR_PLACEMENT') return;
    await this.endAR();
    this.dispatch({ type: 'START_2D' });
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
        this.trackingNeedsReplace = true;
        this.pause('tracking');
        break;
      case 'ended': {
        // OS가 XR을 강제 종료: 진행은 이미 캐치마다 저장되어 있다. 자동으로 세션을 다시 요청하지 않는다.
        this.unsubAR?.();
        this.unsubAR = null;
        this.scene = null;
        this.resetEncounter();
        this.dispatch({ type: 'QUIT' });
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
    if (characterId !== null && !(characterId in this.save.friends)) return;
    if (this.save.favoriteCharacterId === characterId) return;
    await this.editGarden((s) => ({ ...s, revision: s.revision + 1, favoriteCharacterId: characterId }));
  }

  // ───────── 보호자: 백업 / 초기화 ─────────
  exportJson(): Promise<string> {
    return this.d.repo.exportJson();
  }

  /** 검증에 실패하면 던지고 현재 기록은 그대로 둔다 */
  async importJson(text: string): Promise<void> {
    await this.flush();
    this.save = await this.d.repo.importJson(text);
    this.notice = this.d.repo.persistent ? null : 'storage-unavailable';
    this.d.audio.setSettings(this.save.settings);
    this.emit();
  }

  /** 보호자 화면에서 한 번 더 확인한 뒤에만 호출한다. 직전 기록은 저장소 백업에 남는다 */
  async resetAll(): Promise<void> {
    await this.flush();
    const fresh = createDefaultSave(this.iso(), this.d.content);
    const loaded = await this.d.repo.load();
    const revision = loaded.kind === 'ok' ? loaded.save.revision + 1 : 1;
    const next = { ...fresh, revision };
    if (!(await this.commit(next))) return;
    this.resetEncounter();
    this.app = { ...initialAppState, phase: 'HOME' };
    this.epoch++;
    this.emit();
  }

  private async editGarden(fn: (s: SaveV1) => SaveV1): Promise<void> {
    const next = fn(this.save);
    if (next === this.save) return;
    await this.commit({ ...next, updatedAt: this.iso() });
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
    this.notice = this.notice === 'storage-unavailable' || this.notice === 'rest' ? null : this.notice;
    this.emit();
  }
}

