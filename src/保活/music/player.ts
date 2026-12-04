import { computed, reactive, toRaw, watch } from 'vue';
import { createSilentWavUrl, restoreAudioSession } from '../audio-util';
import { settings, type MusicSource, type Track } from '../settings';
import { getCoverUrl, getLyric, resolvePlayUrl, searchSongs, trackKey } from './api';
import { findLyricIndex, parseLrc, type LrcLine } from './lrc';

export const music = reactive({
  queue: [] as Track[],
  index: -1,
  /** <audio> 正在出聲（含換歌時的靜音佔位）；保活看這個讓位 */
  playing: false,
  /** 有歌載入過且還沒清掉（含暫停）；這段期間鎖屏控制歸聽歌 */
  loaded: false,
  loading: false,
  error: '',
  currentTime: 0,
  duration: 0,
  lyric: [] as LrcLine[],
  lyricIndex: -1,
  lyricState: 'idle' as 'idle' | 'loading' | 'ok' | 'none',
  windowOpen: false,
});
export const currentTrack = computed<Track | null>(() => music.queue[music.index] ?? null);
export const currentLyric = computed(() => music.lyric[music.lyricIndex]?.text ?? '');
export const nextLyric = computed(() => music.lyric[music.lyricIndex + 1]?.text ?? '');

// 和保活的靜音音檔一樣建在 iframe 裡，鎖屏資訊也設在 iframe 的 navigator 上
const audio = new Audio();
audio.preload = 'auto';

const P = {
  silentUrl: null as string | null,
  // 換歌時先放靜音佔位：iOS 只允許在點擊當下起播，拿網址是非同步的；背景換歌時也靠它撐住不被凍結
  placeholder: false,
  hasRealSrc: false,
  loadToken: 0,
  failStreak: 0,
  retriedToken: -1,
  pendingSeek: 0,
  prefetchKey: '',
  lyricKey: '',
};

// 播放網址會過期，只快取一小段時間
const URL_TTL_MS = 10 * 60_000;
const urlCache = new Map<string, { url: string; at: number }>();
const lyricCache = new Map<string, LrcLine[]>();

async function getUrl(track: Track) {
  const key = trackKey(track);
  const hit = urlCache.get(key);
  if (hit && Date.now() - hit.at < URL_TTL_MS) return hit.url;
  const url = await resolvePlayUrl(track);
  urlCache.set(key, { url, at: Date.now() });
  return url;
}

function syncPlaying() {
  music.playing = !audio.paused;
  if (music.loaded && 'mediaSession' in navigator) {
    navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  }
}

// ---------- 鎖屏與控制中心 ----------
function setMediaHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
  try {
    navigator.mediaSession.setActionHandler(action, handler);
  } catch {
    /* 有些瀏覽器不支援某些動作 */
  }
}
function updateMediaSession(track: Track) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork: track.cover ? [{ src: track.cover, sizes: '300x300' }] : [],
    });
  } catch (e) {
    console.warn('[保活] 聽歌：設定鎖屏資訊失敗:', e);
  }
  setMediaHandler('play', () => {
    if (audio.paused && !music.loading) togglePlay();
  });
  setMediaHandler('pause', () => audio.pause());
  setMediaHandler('previoustrack', () => prev());
  setMediaHandler('nexttrack', () => next());
  setMediaHandler('seekto', d => {
    if (d.seekTime != null) seek(d.seekTime);
  });
}
function clearMediaSession() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  for (const action of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'] as const)
    setMediaHandler(action, null);
}
function updatePositionState() {
  if (!('mediaSession' in navigator) || P.placeholder || !Number.isFinite(audio.duration)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      position: Math.min(audio.currentTime, audio.duration),
      playbackRate: audio.playbackRate || 1,
    });
  } catch {
    /* 不支援就算了 */
  }
}

// ---------- 播放 ----------
function startPlaceholder() {
  P.silentUrl ??= createSilentWavUrl(2);
  P.placeholder = true;
  P.hasRealSrc = false;
  audio.loop = true;
  audio.src = P.silentUrl;
  music.loaded = true;
  restoreAudioSession();
  audio.play().catch(() => {});
  syncPlaying();
}

function stopAudio() {
  P.loadToken++;
  P.placeholder = false;
  P.hasRealSrc = false;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  music.loading = false;
  syncPlaying();
}

export async function playAt(i: number, resumeAt = 0) {
  const track = music.queue[i];
  if (!track) return;
  const token = ++P.loadToken;
  music.index = i;
  music.error = '';
  music.loading = true;
  music.currentTime = resumeAt;
  music.duration = track.duration || 0;
  updateMediaSession(track);
  startPlaceholder();
  void loadLyric(track);
  void ensureCover(track);
  try {
    const url = await getUrl(track);
    if (token !== P.loadToken) return;
    P.placeholder = false;
    P.hasRealSrc = true;
    P.pendingSeek = resumeAt;
    audio.loop = settings.value.music.loop === 'one';
    audio.src = url;
    const playing = audio.play();
    // play() 會同步把 paused 設成 false，同一輪更新就不會讓保活誤以為歌停了
    syncPlaying();
    await playing;
    if (token !== P.loadToken) return;
    P.failStreak = 0;
  } catch (e) {
    if (token !== P.loadToken) return;
    onFail(e, token);
  } finally {
    if (token === P.loadToken) {
      music.loading = false;
      syncPlaying();
    }
  }
}

function onFail(e: unknown, token: number) {
  const name = (e as Error)?.name;
  if (name === 'AbortError') return;
  if (name === 'NotAllowedError') {
    // 沒有使用者手勢（多半是剛重新整理），網址已經放好，等使用者自己按播放
    music.error = '點一下播放鍵開始';
    return;
  }
  const title = currentTrack.value?.title ?? '';
  music.error = (e as Error)?.message || '播放失敗';
  console.warn(`[保活] 聽歌：${title} 播放失敗：${music.error}`);
  P.failStreak++;
  if (P.failStreak < music.queue.length) {
    toastr.warning(`${title}：${music.error}，跳到下一首`, '🎵 聽歌', { timeOut: 3000 });
    // 靜音佔位繼續放著，背景時才不會在跳歌之間被凍結
    setTimeout(() => {
      if (token === P.loadToken) next();
    }, 1200);
  } else {
    P.failStreak = 0;
    stopAudio();
    toastr.warning(`${title}：${music.error}`, '🎵 聽歌', { timeOut: 4000 });
  }
}

export function togglePlay() {
  if (music.loading) {
    // 載入中按下去＝取消
    stopAudio();
    return;
  }
  if (!audio.paused) {
    audio.pause();
    return;
  }
  if (!currentTrack.value) {
    if (music.queue.length) void playAt(0);
    return;
  }
  if (P.hasRealSrc && !audio.error) {
    music.error = '';
    restoreAudioSession();
    audio.play().catch(e => {
      // 網址過期之類的，重新拿一次接著放
      if (e?.name !== 'AbortError') void playAt(music.index, music.currentTime);
    });
    syncPlaying();
    return;
  }
  void playAt(music.index, music.currentTime);
}

export function next() {
  const n = music.queue.length;
  if (n) void playAt((music.index + 1) % n);
}
export function prev() {
  const n = music.queue.length;
  if (!n) return;
  if (P.hasRealSrc && !P.placeholder && audio.currentTime > 3) {
    seek(0);
    return;
  }
  void playAt((music.index - 1 + n) % n);
}
export function seek(t: number) {
  if (!P.hasRealSrc || P.placeholder) return;
  audio.currentTime = t;
  music.currentTime = t;
  syncLyric();
}

// ---------- 佇列 ----------
const sameTrack = (a: Track, b: Track) => trackKey(a) === trackKey(b);
const copyTrack = (t: Track): Track => ({ ...toRaw(t) });

/** 點一首就播：排在目前這首後面 */
export function playNow(track: Track) {
  const found = music.queue.findIndex(t => sameTrack(t, track));
  if (found >= 0) {
    if (found === music.index && (music.playing || music.loading)) return;
    if (found === music.index) togglePlay();
    else void playAt(found);
    return;
  }
  const at = music.index >= 0 ? music.index + 1 : music.queue.length;
  music.queue.splice(at, 0, copyTrack(track));
  void playAt(at);
}
/** 加到佇列最後；已經在裡面就回傳 false */
export function enqueue(track: Track) {
  if (music.queue.some(t => sameTrack(t, track))) return false;
  music.queue.push(copyTrack(track));
  return true;
}
/** 整份清單換進佇列，從第 start 首開始放 */
export function playList(list: Track[], start = 0) {
  if (!list.length) return;
  music.queue = list.map(copyTrack);
  P.failStreak = 0;
  void playAt(Math.min(start, list.length - 1));
}
export function removeAt(i: number) {
  if (i < 0 || i >= music.queue.length) return;
  const wasCurrent = i === music.index;
  const wasPlaying = music.playing || music.loading;
  music.queue.splice(i, 1);
  if (!music.queue.length) {
    clearQueue();
    return;
  }
  if (i < music.index) {
    music.index--;
    return;
  }
  if (!wasCurrent) return;
  music.index = Math.min(i, music.queue.length - 1);
  if (wasPlaying) {
    void playAt(music.index);
  } else {
    stopAudio();
    music.currentTime = 0;
    music.duration = currentTrack.value?.duration ?? 0;
    updateMediaSession(currentTrack.value!);
    void loadLyric(currentTrack.value);
  }
}
export function clearQueue() {
  stopAudio();
  music.queue = [];
  music.index = -1;
  music.loaded = false;
  music.error = '';
  music.currentTime = 0;
  music.duration = 0;
  clearMediaSession();
  void loadLyric(null);
}

// ---------- 收藏 ----------
export const favoriteKeys = computed(() => new Set(settings.value.music.favorites.map(trackKey)));
export function toggleFavorite(track: Track) {
  const list = settings.value.music.favorites;
  const i = list.findIndex(t => sameTrack(t, track));
  if (i >= 0) list.splice(i, 1);
  else list.unshift(copyTrack(track));
}

// ---------- 封面 ----------
async function ensureCover(track: Track) {
  if (track.cover || !track.picId) return;
  const url = await getCoverUrl(track).catch(() => '');
  if (!url) return;
  track.cover = url;
  // 收藏裡的同一首也補上，下次就不用再拿
  const fav = settings.value.music.favorites.find(t => sameTrack(t, track));
  if (fav && !fav.cover) fav.cover = url;
  if (currentTrack.value && sameTrack(currentTrack.value, track)) updateMediaSession(track);
}

// ---------- 歌詞 ----------
function syncLyric() {
  if (!music.lyric.length) return;
  const i = findLyricIndex(music.lyric, music.currentTime);
  if (i !== music.lyricIndex) music.lyricIndex = i;
}
async function loadLyric(track: Track | null) {
  if (!track || !settings.value.music.showLyric) {
    P.lyricKey = '';
    music.lyric = [];
    music.lyricIndex = -1;
    music.lyricState = 'idle';
    return;
  }
  const key = trackKey(track);
  if (key === P.lyricKey) return;
  P.lyricKey = key;
  music.lyricIndex = -1;
  const cached = lyricCache.get(key);
  if (cached) {
    music.lyric = cached;
    music.lyricState = cached.length ? 'ok' : 'none';
    syncLyric();
    return;
  }
  music.lyric = [];
  music.lyricState = 'loading';
  try {
    const lines = parseLrc(await getLyric(track));
    lyricCache.set(key, lines);
    if (lyricCache.size > 50) lyricCache.delete(lyricCache.keys().next().value!);
    if (P.lyricKey !== key) return;
    music.lyric = lines;
    music.lyricState = lines.length ? 'ok' : 'none';
    syncLyric();
  } catch {
    if (P.lyricKey === key) music.lyricState = 'none';
  }
}
watch(
  () => settings.value.music.showLyric,
  () => void loadLyric(currentTrack.value),
);

// ---------- 快播完時先拿下一首的網址，背景換歌比較穩 ----------
function maybePrefetch() {
  const n = music.queue.length;
  if (n < 2 || settings.value.music.loop === 'one') return;
  if (!Number.isFinite(audio.duration) || audio.duration - audio.currentTime > 30) return;
  const upcoming = music.queue[(music.index + 1) % n];
  const key = trackKey(upcoming);
  if (P.prefetchKey === key) return;
  P.prefetchKey = key;
  getUrl(upcoming).catch(() => {});
}

// ---------- <audio> 事件 ----------
audio.addEventListener('play', syncPlaying);
audio.addEventListener('pause', syncPlaying);
audio.addEventListener('emptied', syncPlaying);
audio.addEventListener('loadedmetadata', () => {
  if (P.placeholder) return;
  if (Number.isFinite(audio.duration)) music.duration = audio.duration;
  if (P.pendingSeek > 0 && P.pendingSeek < audio.duration) audio.currentTime = P.pendingSeek;
  P.pendingSeek = 0;
  updatePositionState();
});
audio.addEventListener('timeupdate', () => {
  if (P.placeholder) return;
  music.currentTime = audio.currentTime;
  syncLyric();
  maybePrefetch();
});
audio.addEventListener('seeked', updatePositionState);
audio.addEventListener('ended', () => {
  syncPlaying();
  if (P.placeholder) return;
  next();
});
audio.addEventListener('error', () => {
  if (P.placeholder || !P.hasRealSrc) return;
  const track = currentTrack.value;
  if (!track) return;
  urlCache.delete(trackKey(track));
  // 網址多半是過期了：重拿一次，從原本的位置接著放
  if (P.retriedToken !== P.loadToken) {
    P.retriedToken = P.loadToken + 1;
    void playAt(music.index, music.currentTime);
    return;
  }
  onFail(new Error('音檔載入失敗'), P.loadToken);
});
watch(
  () => settings.value.music.loop,
  loop => {
    if (!P.placeholder) audio.loop = loop === 'one';
  },
);

// 關掉再打開時，面板回到上次的位置和分頁（只在這次開著酒館期間記得）
export const windowUi = reactive({
  pos: null as { x: number; y: number } | null,
  tab: 'search' as 'search' | 'playlist' | 'fav' | 'queue',
});

// ---------- 搜尋（關掉面板再打開，結果還在） ----------
export const search = reactive({
  keyword: '',
  list: [] as Track[],
  page: 1,
  hasMore: false,
  loading: false,
  error: '',
  searched: false,
});
let searchToken = 0;
export async function runSearch(more = false) {
  const keyword = search.keyword.trim();
  if (!keyword) return;
  const source: MusicSource = settings.value.music.source;
  const page = more ? search.page + 1 : 1;
  const token = ++searchToken;
  search.loading = true;
  search.error = '';
  if (!more) {
    search.list = [];
    search.hasMore = false;
  }
  try {
    const result = await searchSongs(source, keyword, page);
    if (token !== searchToken) return;
    const seen = new Set(search.list.map(trackKey));
    search.list = [...search.list, ...result.list.filter(t => !seen.has(trackKey(t)))];
    search.page = page;
    search.hasMore = result.hasMore;
    search.searched = true;
  } catch (e) {
    if (token === searchToken) search.error = (e as Error)?.message || '搜尋失敗';
  } finally {
    if (token === searchToken) search.loading = false;
  }
}

export function disposePlayer() {
  stopAudio();
  clearMediaSession();
  if (P.silentUrl) URL.revokeObjectURL(P.silentUrl);
  P.silentUrl = null;
}
