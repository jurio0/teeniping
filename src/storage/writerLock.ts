/**
 * 두 탭이 동시에 쓰지 않도록 하는 single-writer 정책(설계서 13.1).
 * 인증/보안이 아니라 실수 방지다. 최종 원자성은 DB 트랜잭션과 revision 검증이 보장한다.
 */
export function claimWriter(opts: { timeoutMs?: number; channelName?: string } = {}): Promise<boolean> {
  const { timeoutMs = 200, channelName = 'teeniping-writer' } = opts;
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    const channel = new BroadcastChannel(channelName);
    let decided = false;
    channel.onmessage = (ev: MessageEvent) => {
      if (ev.data === 'who-is-writer') {
        if (decided) channel.postMessage('writer-here');
      } else if (ev.data === 'writer-here' && !decided) {
        decided = true;
        channel.close();
        resolve(false);
      }
    };
    channel.postMessage('who-is-writer');
    setTimeout(() => {
      if (decided) return;
      decided = true; // 내가 작성자: 채널을 열어 두고 다른 탭의 질문에 답한다.
      (channel as unknown as { unref?: () => void }).unref?.();
      resolve(true);
    }, timeoutMs);
  });
}
