import { klona } from 'klona';
import { ref, watch } from 'vue';

export const DEFAULT_MODE = 'ambient';

// 收藏只存歌的編號和顯示用資料；播放網址會過期，每次播放時再拿
export const TrackSchema = z.object({
  source: z.enum(['qq', 'netease']),
  id: z.string().min(1),
  title: z.string(),
  artist: z.string().default(''),
  album: z.string().default(''),
  cover: z.string().default(''),
  // 網易雲的封面要另外用 pic_id 換網址
  picId: z.string().default(''),
  // 秒；搜尋結果沒給就是 0
  duration: z.number().default(0),
});
export type Track = z.infer<typeof TrackSchema>;
export type MusicSource = Track['source'];

// 導入的網易雲歌單只存編號和名稱；歌單內容會變，每次打開再重新抓
export const PlaylistRefSchema = z.object({
  id: z.string().regex(/^\d+$/),
  name: z.string().default(''),
});
export type PlaylistRef = z.infer<typeof PlaylistRefSchema>;

// 單筆壞掉只丟那一筆，不要整個清單清空
const lenientArray = <T extends z.ZodType>(schema: T) =>
  z
    .array(z.unknown())
    .default([])
    .catch([])
    .transform(list =>
      list.flatMap(item => {
        const result = schema.safeParse(item);
        return result.success ? [result.data as z.infer<T>] : [];
      }),
    );

const MusicSettings = z
  .object({
    showFab: z.boolean().default(false).catch(false),
    showLyric: z.boolean().default(false).catch(false),
    loop: z.enum(['list', 'one']).default('list').catch('list'),
    source: z.enum(['qq', 'netease']).default('qq').catch('qq'),
    // 角落按鈕的位置（父頁面座標）；null 表示用預設位置
    fabPos: z.object({ x: z.number(), y: z.number() }).nullable().default(null).catch(null),
    favorites: lenientArray(TrackSchema),
    playlists: lenientArray(PlaylistRefSchema),
  })
  .prefault({});

const Settings = z
  .object({
    showQrButton: z.boolean().default(false),
    // 未選時依裝置判斷，讓使用桌面版 UA 的瀏覽器也能手動開啟
    harmonyCompat: z.boolean().optional().catch(undefined),
    streamMode: z.enum(['ambient', 'audio', 'pip']).default(DEFAULT_MODE).catch(DEFAULT_MODE),
    trigger: z.enum(['always', 'generation']).default('always').catch('always'),
    // 生成結束後幾秒停止保活（秒）
    idleStopDelay: z
      .union([z.literal(10), z.literal(15), z.literal(20)])
      .default(20)
      .catch(20),
    keepAliveEnabled: z.boolean().default(false),
    notifyEnabled: z.boolean().default(false),
    music: MusicSettings,
  })
  .prefault({});
export type KeepaliveSettings = z.infer<typeof Settings>;

function loadSettings(): KeepaliveSettings {
  try {
    const raw = getVariables({ type: 'script' }) ?? {};
    // 舊版的「混音」開關併入背景環境音模式
    if (raw.mixMode === true && raw.streamMode === 'audio') raw.streamMode = 'ambient';
    return Settings.parse(raw);
  } catch (e) {
    console.warn('[保活] settings 解析失敗，使用默認值:', e);
    return Settings.parse({});
  }
}

export const settings = ref(loadSettings());
watch(settings, val => replaceVariables(klona(val), { type: 'script' }), { deep: true });
