// 保活與聽歌共用的聲音工具

// 在本機產生全靜音 WAV（8kHz 8-bit 單聲道，每秒約 8 KB），不必從網路下載
export function createSilentWavUrl(seconds = 10, sampleRate = 8000) {
  const n = seconds * sampleRate;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // 單聲道
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate, true); // byte rate
  v.setUint16(32, 1, true); // block align
  v.setUint16(34, 8, true); // 8-bit
  str(36, 'data');
  v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128); // 8-bit PCM 的靜音是 128
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

// ---------- 音訊類別 ----------
// navigator.audioSession 是 WebKit 的 Audio Session API（iOS 16.4+）；ambient 會和其他 App 的聲音同時播放，
// 不暫停音樂、不佔控制中心。iframe 與酒館主頁各有一個 navigator，兩邊都設
export const audioSessionSupported = 'audioSession' in window.parent.navigator || 'audioSession' in navigator;

// 已改過類別，還原時才需要動
let touched = false;

function setAudioSessionType(type: string) {
  for (const win of [window, window.parent]) {
    try {
      const session = (win.navigator as any).audioSession;
      if (session && session.type !== type) session.type = type;
    } catch (e) {
      console.warn('[保活] 設定音訊類別失敗:', e);
    }
  }
}
export function setAmbientAudioSession() {
  if (!audioSessionSupported) return;
  setAudioSessionType('ambient');
  touched = true;
}
// 放歌前也要還原：ambient 在 iOS 會被靜音鍵關掉、鎖屏可能停
export function restoreAudioSession() {
  if (!touched) return;
  setAudioSessionType('auto');
  touched = false;
}
