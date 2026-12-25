// 子母畫面小窗裡顯示的生成狀態。
// 小窗只能顯示影片畫面，放不了文字元素，所以在畫布上寫字、把畫布的即時畫面當成影片來源；
// iOS 不給沒有音軌的影片開子母畫面，另外接一條聽不見的聲音進去

export type PipStatus = 'idle' | 'generating' | 'done' | 'failed';

const W = 640;
const H = 360;
const FONT = '-apple-system, "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';
const LOOK: Record<PipStatus, { title: string; color: string }> = {
  idle: { title: '待命中', color: '#d0d0d0' },
  generating: { title: '正在生成中…', color: '#e8a33d' },
  done: { title: '生成好了', color: '#4caf50' },
  failed: { title: '生成失敗', color: '#e05252' },
};

export interface PipStatusSource {
  stream: MediaStream;
  setStatus(status: PipStatus, sub: string): void;
  // AudioContext 沒在手勢裡建立時是暫停的，點小窗進子母畫面時再叫醒
  resumeAudio(): void;
  dispose(): void;
}

// 全部建在 win（酒館主頁）那邊，跟 <video> 同一個視窗；建不起來回傳 null，改用預錄影片
export function createPipStatusSource(win: Window, withAudio = true): PipStatusSource | null {
  const w = win as any;
  const canvas = win.document.createElement('canvas');
  const g = canvas.getContext('2d');
  const AC = w.AudioContext ?? w.webkitAudioContext;
  if (!g || (withAudio && !AC) || typeof canvas.captureStream !== 'function') return null;
  canvas.width = W;
  canvas.height = H;

  let actx: AudioContext | null = null;
  try {
    let osc: OscillatorNode | undefined;
    let audioTrack: MediaStreamTrack | undefined;
    if (withAudio) {
      actx = new AC() as AudioContext;
      osc = actx.createOscillator();
      osc.frequency.value = 1;
      const gain = actx.createGain();
      gain.gain.value = 0.001;
      const dest = actx.createMediaStreamDestination();
      osc.connect(gain).connect(dest);
      osc.start();
      audioTrack = dest.stream.getAudioTracks()[0];
    }
    const stream = canvas.captureStream();
    if (audioTrack) stream.addTrack(audioTrack);

    let status: PipStatus = 'idle';
    let sub = '';
    const paint = () => {
      const look = LOOK[status];
      g.fillStyle = '#1a1a2e';
      g.fillRect(0, 0, W, H);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = look.color;
      g.font = `bold 72px ${FONT}`;
      g.fillText(look.title, W / 2, H / 2 - 28, W - 48);
      if (sub) {
        g.fillStyle = 'rgba(255, 255, 255, 0.6)';
        g.font = `36px ${FONT}`;
        g.fillText(sub, W / 2, H / 2 + 52, W - 64);
      }
    };
    paint();
    // 畫布沒變就不出新畫面；每秒重畫一次，讓影片一直有畫面進來
    const timer = setInterval(paint, 1000);

    const ctx = actx;
    return {
      stream,
      setStatus(next, nextSub) {
        status = next;
        sub = nextSub;
        paint();
      },
      resumeAudio() {
        if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
      },
      dispose() {
        clearInterval(timer);
        for (const track of stream.getTracks()) track.stop();
        try {
          osc?.stop();
        } catch {
          /* 已停 */
        }
        ctx?.close().catch(() => {});
      },
    };
  } catch (e) {
    console.warn('[保活] 子母畫面的狀態畫面建立失敗，改用預錄影片:', e);
    actx?.close().catch(() => {});
    return null;
  }
}
