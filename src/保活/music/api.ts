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

// ---------- 網易雲歌單 ----------
// 手機分享的 163cn.tv 短連結要跟著跳轉才看得到歌單編號，瀏覽器跨域拿不到跳轉網址，交給這支 Worker 展開（原始碼在 src/保活/worker/）
const SHORT_LINK_RESOLVER = 'https://netease.aguacloud.uk';

// 分享文字裡常夾著中文說明，只抓網址本身；網址可以不帶 https://
const NETEASE_LINK = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:163cn\.(?:tv|link)|music\.163\.com)\/[\w\-.~:/?#[\]@!$&'*+,;=%]*/i;
const SHORT_HOST = /(?:^|\.)163cn\.(?:tv|link)$/i;

function playlistIdFromUrl(url: string): string {
  if (/(?:playlist|toplist)/i.test(url)) {
    const id = url.match(/[?&]id=(\d+)/)?.[1] ?? url.match(/playlist\/(\d+)/i)?.[1];
    if (id) return id;
  } else if (/\/(?:song|album|artist|mv|video|djradio|program|user)\b/i.test(url)) {
    throw new Error('這是單曲、專輯或歌手的連結，請貼歌單的連結');
  }
  throw new Error('連結裡找不到歌單編號');
}

async function expandShortLink(url: string): Promise<string> {
  let d: any;
  try {
    d = await getJson(`${SHORT_LINK_RESOLVER}/resolve?url=${encodeURIComponent(url)}`);
  } catch (e) {
    console.info(`[保活] 聽歌：短連結展開失敗 ${url}：${e}`);
    throw new Error('短連結展開失敗，請在瀏覽器打開後，複製網址列的網址再貼', { cause: e });
  }
  if (!d?.url) throw new Error('短連結無效或已過期');
  return String(d.url);
}

/** 貼上的歌單連結、分享文字或純編號 → 歌單編號 */
export async function resolvePlaylistId(input: string): Promise<string> {
  const s = input.trim();
  if (/^\d{3,}$/.test(s)) return s;
  const found = s.match(NETEASE_LINK)?.[0].replace(/[.,;:!?'"]+$/, '');
  if (!found) throw new Error('看不出是網易雲歌單的連結');
  let url = /^https?:\/\//i.test(found) ? found : `https://${found}`;
  if (SHORT_HOST.test(new URL(url).hostname)) url = await expandShortLink(url);
  return playlistIdFromUrl(url);
}

export type PlaylistDetail = { id: string; name: string; cover: string; total: number; tracks: Track[] };

// 網易雲圖片網址加 ?param= 可以直接拿縮圖
const neteaseThumb = (url: unknown) => (url ? `${toHttps(String(url))}?param=300y300` : '');

export async function fetchPlaylist(id: string): Promise<PlaylistDetail> {
  // 沒寫在 GD 文件裡的接口，原樣回網易雲的歌單詳情；超過 1000 首只回前 1000 首
  const d = await getJson(`${GD}?types=playlist&source=netease&id=${encodeURIComponent(id)}`, 20_000);
  const p = d?.playlist;
  if (d?.code !== 200 || !p) throw new Error('讀不到這個歌單（可能是私密歌單或已被刪除）');
  // 同一首重複加進歌單時只留一首，佇列不收重複的歌
  const seen = new Set<string>();
  const tracks: Track[] = (Array.isArray(p.tracks) ? p.tracks : []).flatMap((x: any) =>
    x?.id && !seen.has(String(x.id)) && seen.add(String(x.id))
      ? [
          {
            source: 'netease',
            id: String(x.id),
            title: String(x.name ?? ''),
            artist: Array.isArray(x.ar) ? x.ar.map((a: any) => a?.name ?? '').filter(Boolean).join(' / ') : '',
            album: String(x.al?.name ?? ''),
            cover: neteaseThumb(x.al?.picUrl),
            picId: '',
            duration: Math.round((Number(x.dt) || 0) / 1000),
          },
        ]
      : [],
  );
  return {
    id: String(p.id ?? id),
    name: String(p.name ?? ''),
    cover: neteaseThumb(p.coverImgUrl),
    total: Number(p.trackCount) || tracks.length,
    tracks,
  };
}

// ---------- 封面（網易雲） ----------
export async function getCoverUrl(track: Track): Promise<string> {
  if (track.cover || track.source !== 'netease' || !track.picId) return track.cover;
  const d = await getJson(`${GD}?types=pic&source=netease&id=${encodeURIComponent(track.picId)}&size=300`);
  return d?.url ? toHttps(String(d.url)) : '';
}
