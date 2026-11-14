import { useRef, useState } from 'react';
import { useApp, useUi } from '../app/store';
import type { SaveV1 } from '../core/types';

type Settings = SaveV1['settings'];

function Toggle({ label, on, onChange, id }: { label: string; on: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <div className="setting-row">
      <label htmlFor={id}>{label}</label>
      <button id={id} type="button" className="btn toggle" aria-pressed={on} data-testid={id} onClick={() => onChange(!on)}>
        {on ? '켜짐' : '꺼짐'}
      </button>
    </div>
  );
}

export const STORAGE_TEXT: Record<string, string> = {
  corrupt: '저장된 기록을 읽지 못했어요. 기록은 지우지 않았어요. 백업에서 복구하거나 가져오기를 해 보세요.',
  'read-only': '다른 창에서 놀고 있어서 이 창에서는 기록이 저장되지 않아요.',
  unavailable: '이 기기에서는 기록을 남길 수 없어요. 놀이는 계속할 수 있지만 창을 닫으면 사라져요.',
  'save-failed': '방금 기록을 저장하지 못했어요. 다시 저장해 보세요.',
};

const REASONS: Record<string, string> = {
  ok: 'AR 사용 가능',
  insecure: 'HTTPS(보안 연결)가 아니에요',
  'no-webxr': '이 브라우저는 WebXR을 지원하지 않아요',
  unsupported: '이 기기는 AR 세션을 지원하지 않거나 AR 서비스가 준비되지 않았어요',
};

export function ParentPanel({ onClose }: { onClose: () => void }) {
  const { controller, content } = useApp();
  const ui = useUi();
  const s = ui.save.settings;
  const [confirmReset, setConfirmReset] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Settings>): void => void controller.saveSettings(patch);

  async function doExport(): Promise<string | null> {
    try {
      const text = await controller.exportJson();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'teeniping-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return text;
    } catch {
      setMessage('내보낼 기록이 없어요');
      return null;
    }
  }

  async function doImport(f: File | undefined): Promise<void> {
    if (!f) return;
    try {
      await controller.importJson(await f.text());
      setMessage('기록을 가져왔어요');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  const friends = Object.keys(ui.save.friends);
  const secure = typeof window !== 'undefined' && window.isSecureContext;
  const hasXr = typeof navigator !== 'undefined' && 'xr' in navigator;

  return (
    <div className="parent-panel" role="dialog" aria-label="보호자 설정" data-testid="parent-panel">
      <div className="screen">
        <h1 className="title">보호자 설정</h1>

        <Toggle id="set-sound" label="효과음" on={s.sound} onChange={(v) => set({ sound: v })} />
        <Toggle id="set-voice" label="음성 안내" on={s.voice} onChange={(v) => set({ voice: v })} />
        <Toggle id="set-music" label="배경 음악" on={s.music} onChange={(v) => set({ music: v })} />
        <Toggle id="set-motion" label="움직임 줄이기" on={s.reducedMotion} onChange={(v) => set({ reducedMotion: v })} />

        <div>
          <p className="setting-row" style={{ fontWeight: 700 }}>난이도</p>
          <div className="choice-row">
            <button type="button" className="btn" aria-pressed={s.comfortMode} data-testid="mode-comfort" onClick={() => set({ comfortMode: true })}>편안하게</button>
            <button type="button" className="btn" aria-pressed={!s.comfortMode} data-testid="mode-auto" onClick={() => set({ comfortMode: false })}>자동 맞춤</button>
          </div>
        </div>

        <div>
          <p className="setting-row" style={{ fontWeight: 700 }}>쉬는 시간 안내</p>
          <div className="choice-row">
            {([5, 8, 12] as const).map((m) => (
              <button key={m} type="button" className="btn" aria-pressed={s.breakMinutes === m} data-testid={`break-${m}`} onClick={() => set({ breakMinutes: m })}>
                {m}분
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="setting-row" style={{ fontWeight: 700 }}>기본 놀이 장소</p>
          <div className="choice-row">
            <button type="button" className="btn" aria-pressed={s.preferredMode === 'flat'} onClick={() => set({ preferredMode: 'flat' })}>그림 정원</button>
            <button type="button" className="btn" aria-pressed={s.preferredMode === 'ar'} onClick={() => set({ preferredMode: 'ar' })}>우리 집(AR)</button>
          </div>
        </div>

        {friends.length > 0 && (
          <div>
            <p className="setting-row" style={{ fontWeight: 700 }}>좋아하는 친구</p>
            <div className="choice-row" style={{ flexWrap: 'wrap' }}>
              {friends.map((id) => (
                <button key={id} type="button" className="btn" aria-pressed={ui.save.favoriteCharacterId === id} data-testid={`fav-${id}`} onClick={() => void controller.setFavorite(id)}>
                  {content.characters.find((c) => c.id === id)?.nameKo}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="card">
          <h2 className="instruction" style={{ textAlign: 'left' }}>저장</h2>
          {ui.storageIssue && <p className="notice" role="status" data-testid="storage-issue">{STORAGE_TEXT[ui.storageIssue]}</p>}
          <p className="sub" style={{ textAlign: 'left' }}>
            {ui.persistent ? '이 기기의 브라우저에 저장돼요.' : '지금은 이 기기에 기록을 남길 수 없어요. 창을 닫으면 사라져요.'} 사이트 데이터를 지우면 기록도 사라질 수 있어요.
          </p>
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn" data-testid="export" onClick={() => void doExport()}>내보내기</button>
            <button type="button" className="btn" data-testid="import" onClick={() => file.current?.click()}>가져오기</button>
          </div>
          <input ref={file} type="file" accept="application/json,.json" hidden data-testid="import-file" onChange={(e) => void doImport(e.target.files?.[0])} />
          {(ui.storageIssue === 'corrupt' || ui.storageIssue === 'save-failed') && (
            <button type="button" className="btn btn-soft" style={{ marginTop: 12, width: '100%' }} data-testid="restore-backup" onClick={() => void controller.restoreBackup()}>
              백업에서 복구
            </button>
          )}
          {!confirmReset ? (
            <button type="button" className="btn" style={{ marginTop: 12, width: '100%' }} data-testid="reset" onClick={() => setConfirmReset(true)}>
              처음부터 다시 시작
            </button>
          ) : (
            <div style={{ marginTop: 12 }} data-testid="reset-confirm">
              <p className="sub">모든 친구와 장식이 지워져요. 먼저 내보내기로 기록을 남겨 두면 좋아요.</p>
              <div className="row" style={{ marginTop: 8 }}>
                <button type="button" className="btn" onClick={() => void doExport()}>내보내기</button>
                <button type="button" className="btn" data-testid="reset-yes" onClick={() => void controller.resetAll().then(() => { setConfirmReset(false); onClose(); })}>정말 지우기</button>
              </div>
              <button type="button" className="btn btn-soft" style={{ marginTop: 8, width: '100%' }} onClick={() => setConfirmReset(false)}>그만두기</button>
            </div>
          )}
          {message && <p className="notice" role="status" style={{ marginTop: 12 }} data-testid="parent-message">{message}</p>}
        </div>

        <div className="card tech-info" data-testid="device-info">
          <h2 className="instruction" style={{ textAlign: 'left' }}>기기 상태</h2>
          <p>보안 연결(HTTPS): {secure ? '예' : '아니요'}</p>
          <p>WebXR 지원: {hasXr ? '있음' : '없음'}</p>
          <p>AR: {REASONS[ui.arSupport.reason] ?? ui.arSupport.reason}</p>
          <p>저장: {ui.persistent ? '영구 저장' : '임시(메모리)'}</p>
          {ui.huntFailure && (
            <p data-testid="hunt-failure" style={{ background: 'var(--yellow)', borderRadius: 12, padding: '8px 10px' }}>
              마지막 시작 실패: [{ui.huntFailure.stage}] {ui.huntFailure.name}: {ui.huntFailure.message}
            </p>
          )}
          <p className="sub" style={{ textAlign: 'left' }}>API 오류만으로 ARCore 설치 여부를 확정할 수 없어요.</p>
        </div>

        <div className="spacer" />
        <button type="button" className="btn btn-primary" data-testid="close-parent" onClick={onClose}>닫기</button>
      </div>
    </div>
  );
}
