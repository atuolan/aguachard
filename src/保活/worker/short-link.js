// 網易雲短連結展開（Cloudflare Worker）
// 手機分享的 163cn.tv/xxxx 會 302 跳到 music.163.com/...playlist?id=...，但跳轉回應沒開跨域，
// 瀏覽器拿不到跳轉後的網址，交給這支 Worker 代為跟一次跳轉，只回網址本身。
//
// GET /resolve?url=https://163cn.tv/xxxx → { url: "https://music.163.com/..." }；短連結無效時 { url: null }
//
// 只接受 163cn 的短連結，不轉發其他網址，也不回傳網頁內容，不會被拿去當開放代理。
// 部署：Worker 名稱 netease-short-link，綁自訂網域 netease.aguacloud.uk（workers.dev 關閉）。
// 改了就在 Cloudflare 後台貼上這份程式碼（ES module 格式），或用 Cloudflare API 上傳。
// 注意：aguacloud.uk 的安全防護會擋 curl 這類非瀏覽器 User-Agent，用 curl 測要帶瀏覽器的 UA。

const SHORT_HOST = /(?:^|\.)163cn\.(?:tv|link)$/i;
const MAX_HOPS = 5;
// 短連結建好就不會變，展開結果在邊緣快取一週；無效的只記十分鐘
const CACHE_OK = 7 * 24 * 3600;
const CACHE_INVALID = 600;
const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

function json(body, status = 200, cacheSeconds = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-store',
    },
  });
}

/** 跟著跳轉直到離開短連結網域；回傳 null 表示短連結無效 */
async function expand(start) {
  let url = start;
  for (let i = 0; i < MAX_HOPS; i++) {
    const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA } });
    const location = res.headers.get('Location');
    if (res.status < 300 || res.status >= 400 || !location) break;
    url = new URL(location, url).href;
    if (!SHORT_HOST.test(new URL(url).hostname)) break;
  }
  // 不存在的短碼會跳到 music.163.com/#404
  if (url === start || SHORT_HOST.test(new URL(url).hostname) || /#\/?404\b/.test(url)) return null;
  return url;
}

export default {
  async fetch(request, _env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);

    const { pathname, searchParams } = new URL(request.url);
    if (pathname !== '/resolve') return json({ error: 'not found' }, 404);

    let target;
    try {
      target = new URL(searchParams.get('url') ?? '');
    } catch {
      return json({ error: 'bad url' }, 400);
    }
    if (!/^https?:$/.test(target.protocol) || !SHORT_HOST.test(target.hostname)) {
      return json({ error: 'only 163cn short links' }, 400);
    }
    target.protocol = 'https:';
    target.hash = '';

    // workers.dev 網域上 Cache API 不生效（no-op），綁自訂網域才有快取
    const cache = typeof caches === 'undefined' ? null : caches.default;
    const cacheKey = new Request(`${new URL(request.url).origin}/resolve?url=${encodeURIComponent(target.href)}`);
    const hit = await cache?.match(cacheKey);
    if (hit) return hit;

    let url;
    try {
      url = await expand(target.href);
    } catch (e) {
      return json({ error: `upstream: ${e?.message ?? e}` }, 502);
    }
    const res = json({ url }, 200, url ? CACHE_OK : CACHE_INVALID);
    if (cache) ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  },
};
