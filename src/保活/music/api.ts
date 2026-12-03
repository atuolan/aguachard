import type { MusicSource, Track } from '../settings';

// 落月 API（QQ 音樂）：https://doc.vkeys.cn — 搜尋與播放連結是 V3，文件標「開發中」，網址或參數可能會變
const VKEYS = 'https://api.vkeys.cn';
// GD 音樂台（網易雲）：https://music-api.gdstudio.xyz/api.php — 有頻率限制，封面只替正在放的歌拿
const GD = 'https://music-api.gdstudio.xyz/api.php';
const PAGE_SIZE = 20;

export const trackKey = (t: Pick<Track, 'source' | 'id'>) => `${t.source}:${t.id}`;

// 酒館用 https 開時，http 音檔會被瀏覽器擋掉；兩邊的 https 都能用
const toHttps = (url: string) => url.replace(/^http:\/\//, 'https://');

async function getJson(url: string, timeoutMs = 12_000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`伺服器回應 ${res.status}`);
    return await res.json();
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new Error('連線逾時', { cause: e });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- 搜尋 ----------
export async function searchSongs(
  source: MusicSource,
  keyword: string,
  page: number,
): Promise<{ list: Track[]; hasMore: boolean }> {
  const kw = encodeURIComponent(keyword);
  if (source === 'qq') {
    const d = await getJson(`${VKEYS}/music/tencent/search/song?keyword=${kw}&page=${page}&limit=${PAGE_SIZE}`);
    if (d?.code !== 0) throw new Error('搜尋失敗');
    const list: Track[] = (d.data?.list ?? []).flatMap((x: any) =>
      x?.songMID
        ? [
            {
              source: 'qq',
              id: String(x.songMID),
              title: String(x.title ?? ''),
              artist: String(x.singer ?? ''),
              album: String(x.album ?? ''),
              // 原圖 800×800，縮圖用 300 就夠
              cover: x.cover ? toHttps(String(x.cover)).replace('R800x800', 'R300x300') : '',
              picId: '',
              duration: Number(x.interval) || 0,
            },
          ]
        : [],
    );
    return { list, hasMore: list.length >= PAGE_SIZE };
  }
  const d = await getJson(`${GD}?types=search&source=netease&name=${kw}&count=${PAGE_SIZE}&pages=${page}`);
  if (!Array.isArray(d)) throw new Error('搜尋失敗');
  const list: Track[] = d.flatMap((x: any) =>
    x?.id
      ? [
          {
            source: 'netease',
            id: String(x.id),
            title: String(x.name ?? ''),
            artist: Array.isArray(x.artist) ? x.artist.join(' / ') : String(x.artist ?? ''),
            album: String(x.album ?? ''),
            cover: '',
            picId: x.pic_id ? String(x.pic_id) : '',
            duration: 0,
          },
        ]
      : [],
  );
  return { list, hasMore: list.length >= PAGE_SIZE };
}

// ---------- QQ 拿不到時，改找網易雲的同一首 ----------
const stripBrackets = (s: string) => s.replace(/[（(【[].*?[)）】\]]/g, '');
const norm = (s: string) => s.toLowerCase().replace(/[\s\-—_·・.,，。'"!！?？:：]/g, '');
const splitArtists = (s: string) =>
  s
    .split(/\s*[/、,，&]\s*/)
    .map(norm)
    .filter(Boolean);

function isSameSong(a: Track, b: Track) {
  const ta = norm(stripBrackets(a.title));
  if (!ta || ta !== norm(stripBrackets(b.title))) return false;
  const aa = splitArtists(a.artist);
  const bb = splitArtists(b.artist);
  return aa.some(x => bb.some(y => x === y || x.includes(y) || y.includes(x)));
}

async function findOnNetease(track: Track): Promise<Track | null> {
  const firstArtist = track.artist.split(/[/、,，&]/)[0]?.trim() ?? '';
  const { list } = await searchSongs('netease', `${stripBrackets(track.title).trim()} ${firstArtist}`.trim(), 1);
  return list.find(t => isSameSong(track, t)) ?? null;
}

// ---------- 播放連結 ----------
async function qqUrl(mid: string) {
  const d = await getJson(`${VKEYS}/music/tencent/song/link?mid=${encodeURIComponent(mid)}&quality=8`);
  const url = d?.code === 0 ? d.data?.url : '';
  if (!url) {
    console.info(`[保活] 聽歌：QQ 播放連結取得失敗 ${mid}：${d?.code} ${d?.message ?? ''}`);
    throw new Error('拿不到播放連結（可能是付費歌）');
  }
  return toHttps(String(url));
}
async function neteaseUrl(id: string) {
  const d = await getJson(`${GD}?types=url&source=netease&id=${encodeURIComponent(id)}&br=320`);
  if (!d?.url) throw new Error('拿不到播放連結（可能是付費歌）');
  return toHttps(String(d.url));
}

export async function resolvePlayUrl(track: Track): Promise<string> {
  if (track.source === 'netease') return neteaseUrl(track.id);
  try {
    return await qqUrl(track.id);
  } catch (e) {
    const alt = await findOnNetease(track).catch(() => null);
    if (alt) {
      try {
        const url = await neteaseUrl(alt.id);
        console.info(`[保活] 聽歌：${track.title} 改用網易雲的同一首播放`);
        return url;
      } catch {
        /* 用原本的錯誤訊息 */
      }
    }
    throw e;
  }
}

// ---------- 歌詞 ----------
const hasTimedLines = (lrc: string) => /\[\d{1,3}:\d{1,2}/.test(lrc);

async function neteaseLyric(id: string): Promise<string> {
  const d = await getJson(`${GD}?types=lyric&source=netease&id=${encodeURIComponent(id)}`);
  return String(d?.lyric ?? '');
}

export async function getLyric(track: Track): Promise<string> {
  let lrc = '';
  try {
    if (track.source === 'qq') {
      const d = await getJson(`${VKEYS}/v2/music/tencent/lyric?mid=${encodeURIComponent(track.id)}`);
      lrc = String(d?.data?.lrc ?? '');
    } else {
      lrc = await neteaseLyric(track.id);
    }
  } catch (e) {
    console.info(`[保活] 聽歌：歌詞取得失敗 ${track.title}：${e}`);
  }
  if (!hasTimedLines(lrc) && track.source === 'qq') {
    const alt = await findOnNetease(track).catch(() => null);
    if (alt) lrc = await neteaseLyric(alt.id).catch(() => '');
  }
  return lrc;
}

// ---------- 封面（網易雲） ----------
export async function getCoverUrl(track: Track): Promise<string> {
  if (track.cover || track.source !== 'netease' || !track.picId) return track.cover;
  const d = await getJson(`${GD}?types=pic&source=netease&id=${encodeURIComponent(track.picId)}&size=300`);
  return d?.url ? toHttps(String(d.url)) : '';
}
