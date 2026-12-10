<template>
  <div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>保活</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <!-- 不要把 flex 之類的 display 設在 .inline-drawer-content 上，會蓋掉酒館的收合 -->
      <div class="ka">
        <!-- 狀態 -->
        <div class="ka-hero" :class="`is-${statusState}`">
          <div class="ka-hero-main">
            <span class="ka-dot"></span>
            <div class="ka-hero-text">
              <div class="ka-hero-title">{{ statusTitle }}</div>
              <div class="ka-hero-sub">{{ statusSub }}</div>
            </div>
          </div>
          <button class="menu_button ka-main-btn" :class="isPlaying ? 'is-stop' : 'is-start'" @click="toggle">
            <i class="fa-solid" :class="isPlaying ? 'fa-stop' : 'fa-play'"></i>
            <span>{{ mainButtonLabel }}</span>
          </button>
        </div>

        <!-- 模式 -->
        <div class="ka-group">
          <div class="ka-label">保活模式</div>
          <div class="ka-tiles">
            <label
              v-for="m in MODES"
              :key="m.value"
              class="ka-pick ka-tile"
              :class="{ selected: settings.streamMode === m.value }"
            >
              <input v-model="settings.streamMode" type="radio" :value="m.value" @change="onModeChange" />
              <i class="fa-solid ka-tile-icon" :class="m.icon"></i>
              <span class="ka-tile-name">{{ m.name }}</span>
              <span class="ka-tile-tags">
                <span v-for="t in m.tags" :key="t" class="ka-tag">{{ t }}</span>
              </span>
            </label>
          </div>
          <template v-if="settings.streamMode === 'ambient'">
            <div class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span v-if="isAndroid">安卓做不到完全不搶：別的 App 的聲音會變小，少數 App 會直接暫停</span>
              <span v-else>和音樂、遊戲同時播放，不暫停背景音樂，也不佔控制中心</span>
            </div>
            <div v-if="isTauriTavern" class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span v-if="isAndroid">TT 裡背景主要靠 TT 內建保護（生成時的常駐通知），關掉 TT 的生成通知就沒有</span>
              <span v-else>TT 裡背景主要靠 TT 內建保護，這個模式不會暫停音樂，多測試看看</span>
            </div>
            <div v-else-if="!audioSessionSupported" class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span>如果保活有問題，可以問作者</span>
            </div>
          </template>
          <div v-else-if="settings.streamMode === 'audio'" class="ka-note">
            <i class="fa-solid fa-circle-info"></i>
            <span>佔用鎖屏的媒體控制欄，會暫停正在聽的背景音樂</span>
          </div>
          <template v-else>
            <div class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span
                >不搶音樂，小窗會顯示「正在生成中」「生成好了」。啟動後請先點小窗的 🖼
                手動進入子母畫面再切出去，上滑不一定會自動進入</span
              >
            </div>
            <div v-if="isIOS" class="ka-note warn">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <span>iOS 鎖屏後小窗會暫停、生成可能中斷。需要關螢幕等待，請改用音頻模式</span>
            </div>
          </template>
        </div>

        <!-- 時機 -->
        <div class="ka-group">
          <div class="ka-label">保活時機</div>
          <div class="ka-seg">
            <label class="ka-pick ka-seg-opt" :class="{ selected: !isDetectMode }">
              <input v-model="settings.trigger" type="radio" value="always" @change="onModeChange" />
              <i class="fa-solid fa-infinity"></i>
              <span>常駐</span>
            </label>
            <label
              class="ka-pick ka-seg-opt"
              :class="{ selected: isDetectMode, disabled: settings.streamMode === 'pip' }"
            >
              <input
                v-model="settings.trigger"
                type="radio"
                value="generation"
                :disabled="settings.streamMode === 'pip'"
                @change="onModeChange"
              />
              <i class="fa-solid fa-bolt"></i>
              <span>僅生成時</span>
            </label>
          </div>
          <div v-if="settings.streamMode === 'pip'" class="ka-note">
            <i class="fa-solid fa-circle-info"></i>
            <span>子母畫面模式不支援僅生成時保活，一律常駐</span>
          </div>
          <div v-else-if="!isDetectMode" class="ka-note">
            <i class="fa-solid fa-circle-info"></i>
            <span>啟動後一直保活，直到手動停止</span>
          </div>
          <template v-else>
            <div class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span>按送出後開始，生成結束後延遲停止</span>
            </div>
            <div class="ka-delay">
              <span>生成結束後</span>
              <label
                v-for="sec in IDLE_STOP_DELAY_OPTIONS"
                :key="sec"
                class="ka-pick ka-chip-opt"
                :class="{ selected: settings.idleStopDelay === sec }"
              >
                <input v-model="settings.idleStopDelay" type="radio" :value="sec" />
                {{ sec }} 秒
              </label>
              <span>停止</span>
            </div>
            <div class="ka-note">
              <i class="fa-solid fa-circle-info"></i>
              <span>太短的話，生成後的變數更新或旁支生成可能在背景被凍結；遇到這種情況請調長</span>
            </div>
            <div v-if="!isAmbient" class="ka-note warn">
              <i class="fa-solid fa-triangle-exclamation"></i>
              <span>每次送出都會暫停你正在聽的背景音樂，保活停止後系統不會自動恢復播放</span>
            </div>
          </template>
        </div>

        <!-- 聽歌 -->
        <div class="ka-group">
          <div class="ka-label">聽歌</div>
          <div class="ka-music" :class="{ 'is-playing': music.playing && !music.loading }">
            <div class="ka-music-now">
              <div class="ka-music-cover">
                <img v-if="currentTrack?.cover" :src="currentTrack.cover" alt="" referrerpolicy="no-referrer" />
                <i v-else class="fa-solid fa-music"></i>
              </div>
              <div class="ka-music-text">
                <div class="ka-music-title">{{ currentTrack?.title ?? '還沒有在放歌' }}</div>
                <div class="ka-music-sub" :class="{ warn: !!music.error }">{{ musicSub }}</div>
              </div>
              <div v-if="currentTrack" class="ka-music-ctrl">
                <button class="ka-icon-btn" title="上一首" @click="musicPrev">
                  <i class="fa-solid fa-backward-step"></i>
                </button>
                <button class="ka-icon-btn ka-music-play" :title="music.playing ? '暫停' : '播放'" @click="musicToggle">
                  <i
                    class="fa-solid"
                    :class="music.loading ? 'fa-hourglass-half' : music.playing ? 'fa-pause' : 'fa-play'"
                  ></i>
                </button>
                <button class="ka-icon-btn" title="下一首" @click="musicNext">
                  <i class="fa-solid fa-forward-step"></i>
                </button>
              </div>
            </div>
            <button class="menu_button ka-music-open" @click="music.windowOpen = true">
              <i class="fa-solid fa-magnifying-glass"></i>
              <span>打開點歌面板</span>
            </button>
          </div>
          <div class="ka-list ka-music-options">
            <div class="ka-list-item">
              <label class="ka-switch-row">
                <i class="fa-solid fa-circle-play ka-row-icon"></i>
                <span class="ka-row-text">
                  <span class="ka-row-title">畫面角落的聽歌按鈕</span>
                  <span class="ka-row-desc">常駐一顆小按鈕，點了打開點歌面板；可以拖到想放的位置</span>
                </span>
                <input v-model="settings.music.showFab" type="checkbox" class="ka-switch" />
              </label>
            </div>
            <div class="ka-list-item">
              <label class="ka-switch-row">
                <i class="fa-solid fa-align-left ka-row-icon"></i>
                <span class="ka-row-text">
                  <span class="ka-row-title">顯示歌詞</span>
                  <span class="ka-row-desc">跟著歌走，顯示正在唱的那一句</span>
                </span>
                <input v-model="settings.music.showLyric" type="checkbox" class="ka-switch" />
              </label>
            </div>
          </div>
          <div class="ka-note">
            <i class="fa-solid fa-circle-info"></i>
            <span>放歌時頁面本身就不會被凍結；保活的靜音會先讓開，歌停了再接回來</span>
          </div>
        </div>

        <!-- 通知與快捷 -->
        <div class="ka-group">
          <div class="ka-label">通知與快捷</div>
          <div class="ka-list">
            <div class="ka-list-item">
              <label class="ka-switch-row">
                <i class="fa-solid fa-bell ka-row-icon"></i>
                <span class="ka-row-text">
                  <span class="ka-row-title">生成完畢通知</span>
                  <span class="ka-row-desc">切到背景或鎖屏時，回覆生成完會推播提醒</span>
                </span>
                <input v-model="settings.notifyEnabled" type="checkbox" class="ka-switch" />
              </label>
              <div v-if="settings.notifyEnabled" class="ka-row-foot">
                <span class="ka-chip" :class="`is-${notifyChip}`">{{ notifyLabel }}</span>
                <button v-if="notifyPermission !== 'denied'" class="menu_button ka-small-btn" @click="requestNotify">
                  {{ notifyPermission === 'granted' ? '發送測試通知' : '申請通知權限' }}
                </button>
                <span v-else-if="NotificationAPI" class="ka-foot-text">請到系統設定開啟通知權限</span>
              </div>
              <div v-if="settings.notifyEnabled && isIOS" class="ka-note">
                <i class="fa-solid fa-circle-info"></i>
                <span>iOS 需加到主畫面、以 PWA 模式開啟才收得到鎖屏通知</span>
              </div>
            </div>
            <div class="ka-list-item">
              <label class="ka-switch-row">
                <i class="fa-solid fa-hand-pointer ka-row-icon"></i>
                <span class="ka-row-text">
                  <span class="ka-row-title">QR 快捷按鈕</span>
                  <span class="ka-row-desc">在 QR 欄放「▶ 啟動保活」／「⏹ 停止保活」，狀態與實際保活同步</span>
                </span>
                <input v-model="settings.showQrButton" type="checkbox" class="ka-switch" />
              </label>
            </div>
          </div>
        </div>

        <!-- 診斷 -->
        <div class="ka-group">
          <div class="ka-label">背景診斷</div>
          <div class="ka-diag" :class="`is-${diagState}`">
            <i
              class="fa-solid"
              :class="{
                'fa-stethoscope': diagState === 'empty',
                'fa-heart-pulse': diagState === 'ok',
                'fa-triangle-exclamation': diagState === 'bad',
              }"
            ></i>
            <span>{{
              diag.report || '還沒有紀錄。保活中切到背景超過 30 秒再回來，這裡會顯示背景期間心跳有沒有停'
            }}</span>
          </div>
          <div class="ka-meta">
            <i class="fa-solid fa-rotate-right"></i>
            <span>本次啟動後被打斷又自動恢復</span>
            <span class="ka-count">{{ diag.recoveries }}</span>
            <span>次</span>
          </div>
        </div>

        <div class="ka-footer">保活 {{ KEEPALIVE_VERSION }}</div>
      </div>
    </div>
    <Teleport :to="parentBody">
      <MusicFab v-if="settings.music.showFab" />
      <MusicWindow v-if="music.windowOpen" />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { audioSessionSupported, createSilentWavUrl, restoreAudioSession, setAmbientAudioSession } from './audio-util';
import MusicFab from './music/MusicFab.vue';
import MusicWindow from './music/MusicWindow.vue';
import {
  currentLyric,
  currentTrack,
  disposePlayer,
  music,
  next as musicNext,
  prev as musicPrev,
  togglePlay as musicToggle,
} from './music/player';
import { createPipStatusSource, type PipStatus, type PipStatusSource } from './pip-status';
import { settings } from './settings';

const KEEPALIVE_VERSION = 'v9';
console.info(`[保活] 腳本已加載 ${KEEPALIVE_VERSION}`);

// 本機產生的靜音音檔載入失敗時才用這個遠端檔
const SILENT_AUDIO_URL = 'https://bqb.aguacloud.uk/%E7%84%A1%E8%81%B2%E9%9F%B3%E9%A0%BB10%E5%88%86%E9%90%98.m4a';
// 安卓環境音用的靜音音檔長度（秒）。Chromium 對 5 秒以內的媒體只要「可壓低」的暫時焦點，
// 別的 App 變小聲；超過 5 秒就要完整焦點，別的 App 的歌會被停掉
const SHORT_SILENT_SECONDS = 4;
// iOS 環境音用的靜音音檔長度（秒）。WebKit 不讓 0.95 秒以內的純音訊進控制中心，跟音訊類別無關；
// 光靠 ambient 擋不住，類別偶爾掉回 auto 時 10 秒的檔就會冒出來
const TINY_SILENT_SECONDS = 0.5;
// Worker 心跳間隔；背景診斷用它判斷心跳是不是停了
const HEARTBEAT_MS = 15_000;
// H.264 Baseline、854×480 5fps、10 分鐘、215 KB
// 必須保留（靜音的）音軌：iOS 對無音軌影片會以 NotSupportedError 拒絕 PiP
const SILENT_VIDEO_URL = 'https://aguacloudreve.aguacloud.uk/f/gOpIR/pip%E4%BF%9D%E6%B4%BB_silent_audio.mp4';
// 收起後的小頁籤尺寸（與劇情走向助手的頁籤一致）
const TAB_W = 96;
const TAB_H = 36;
const QR_BUTTON_NAME = '▶ 啟動保活';
const QR_BUTTON_NAME_STOP = '⏹ 停止保活';

// 僅生成時保活：生成結束後再等一段時間才停（秒數由使用者選），留給 MVU 更新、旁支生成與通知收尾，連續重骰也不會一停一開
const IDLE_STOP_DELAY_OPTIONS = [10, 15, 20] as const;
// 酒館助手的旁支生成若出錯沒發結束事件，超過這個時間就不再當成進行中
const HELPER_GENERATION_STALE_MS = 10 * 60_000;
// 這些按鈕按下時就在手勢內開始播放；iOS 只允許在使用者點擊當下起播
const TRIGGER_SELECTOR = '#send_but, #option_regenerate, #option_continue, #mes_continue, #mes_impersonate, .swipe_right';

// 背景環境音模式靠 navigator.audioSession（WebKit，iOS 16.4+）把音訊類別設成 ambient；
// 偵測不到時照樣能選，只是改不了音訊類別，實際效果等同音頻模式
console.info(`[保活] audioSession ${audioSessionSupported ? '可用' : '偵測不到'}`);
// 安卓沒有 audioSession，只能靠音檔長度決定要哪種音訊焦點
const isAndroid = /Android/i.test(window.parent.navigator.userAgent);

// 點歌面板與角落按鈕要放在酒館主頁上，不是腳本的 iframe 裡
const parentBody = window.parent.document.body;

// isPlaying：使用者已啟動（常駐模式下即保活中，偵測模式下可能只是待命）
// isActive：媒體與心跳真正在跑
const isPlaying = ref(false);
const isActive = ref(false);
// PiP 每次都要手動進子母畫面，不適合跟著生成開關，只有兩種音訊模式能用偵測
const isDetectMode = computed(() => settings.value.trigger === 'generation' && settings.value.streamMode !== 'pip');
const isAmbient = computed(() => settings.value.streamMode === 'ambient');

// ---------- 介面顯示 ----------
const MODES = [
  { value: 'ambient', icon: 'fa-leaf', name: '環境音', tags: [isAndroid ? '壓低音樂' : '不搶音樂', '可鎖屏'] },
  { value: 'audio', icon: 'fa-music', name: '音頻', tags: ['暫停音樂', '可鎖屏'] },
  { value: 'pip', icon: 'fa-clone', name: '子母畫面', tags: ['不搶音樂', 'iOS 需亮屏'] },
] as const;
const MODE_NAMES = { ambient: '背景環境音', audio: '音頻', pip: '子母畫面' } as const;
const statusState = computed(() => (!isPlaying.value ? 'off' : isActive.value ? 'active' : 'standby'));
const statusTitle = computed(() => ({ off: '未啟動', active: '保活中', standby: '待命中' })[statusState.value]);
const statusSub = computed(() => {
  const mode = MODE_NAMES[settings.value.streamMode];
  if (statusState.value === 'standby') return `送出訊息後自動開始 · ${mode}`;
  return `${mode} · ${isDetectMode.value ? '僅生成時' : '常駐'}`;
});
const mainButtonLabel = computed(() => {
  if (isDetectMode.value) return isPlaying.value ? '停用偵測' : '啟用偵測';
  return isPlaying.value ? '停止保活' : '啟動保活';
});

// iPadOS 桌面模式的 UA 是 Macintosh，用觸控點數區分
const isIOS = (() => {
  const nav = window.parent.navigator;
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
})();
// TauriTavern 開了 withGlobalTauri，主頁面會有 window.__TAURI__
const isTauriTavern = (() => {
  try {
    return '__TAURI__' in window.parent || '__TAURI_INTERNALS__' in window.parent;
  } catch {
    return false;
  }
})();

// 用物件包裝可變狀態，避免 Vue <script setup> 把 let 編譯成 const
const S = {
  audioCtx: null as AudioContext | null,
  oscillator: null as OscillatorNode | null,
  gainNode: null as GainNode | null,
  silentAudioEl: null as HTMLAudioElement | null,
  heartbeatWorker: null as Worker | null,
  workerBlobUrl: null as string | null,
  webLockAbortController: null as AbortController | null,
  broadcastChannel: null as BroadcastChannel | null,
  broadcastTimer: null as ReturnType<typeof setInterval> | null,
  pipVideoEl: null as HTMLVideoElement | null,
  // 子母畫面裡畫生成狀態的畫布畫面；環境不支援時是 null，改放預錄影片
  pipStatusSource: null as PipStatusSource | null,
  // 正在回覆的角色，寫在小窗的第二行
  genCharName: '',
  // 這次主生成的類型，與開始時最後一樓的樣子（結束時比對有沒有新回覆）
  genType: '',
  genSnapshot: '',
  idleTimer: null as ReturnType<typeof setTimeout> | null,
  // 酒館助手 generate/generateRaw 的進行中生成：id → 開始時間
  helperGenerations: new Map<string, number>(),
  silentBlobUrl: null as string | null,
  // 安卓環境音用的短音檔
  shortSilentBlobUrl: null as string | null,
  // iOS 環境音用的極短音檔，進不了控制中心
  tinySilentBlobUrl: null as string | null,
  // 播放被拒（缺使用者手勢），已掛上點一下就恢復的監聽
  gestureArmed: false,
};

// 背景診斷：切到背景時心跳還有沒有在跑
const diag = ref({
  recoveries: 0,
  hiddenAt: null as number | null,
  hiddenBeats: 0,
  // 在背景時因生成結束而正常停止保活的時間
  idleStoppedAt: null as number | null,
  report: '',
  reportOk: true,
});
const diagState = computed(() => (!diag.value.report ? 'empty' : diag.value.reportOk ? 'ok' : 'bad'));

// 控制中心／鎖屏「正在播放」顯示的名稱。
// 要用播放元素所在視窗自己的 MediaMetadata，跨 iframe 混用建構子會拋錯
function setMediaSessionTitle(win: Window) {
  try {
    if (!('mediaSession' in win.navigator)) return;
    win.navigator.mediaSession.metadata = new (win as any).MediaMetadata({ title: '酒館', artist: '保活中' });
  } catch (e) {
    console.warn('[保活] 設定媒體名稱失敗:', e);
  }
}

// ---------- PiP 影片保活 ----------
function startPipVideo() {
  if (S.pipVideoEl) return;
  try {
    const parentJQ = (window.parent as any).jQuery || $;
    parentJQ('#keepalive-pip-dialog').remove();

    // 直接用父頁面 DOM 建立所有元素，確保 click 事件是父頁面的 user activation
    const pDoc = window.parent.document;
    const dialog = pDoc.createElement('div');
    dialog.id = 'keepalive-pip-dialog';
    dialog.style.cssText =
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(240px,80vw);max-width:80vw;z-index:2147483647;background:#1a1a2e;border:2px solid #666;border-radius:8px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.6);';
    dialog.innerHTML = `
      <div class="pip-header" style="display:flex;align-items:center;justify-content:space-between;padding:4px 8px;cursor:move;background:#222;border-bottom:1px solid #444;font-size:12px;color:#ccc;user-select:none;">
        <span>📌 PiP 保活</span>
        <div style="display:flex;gap:8px;">
          <span class="pip-enter" style="cursor:pointer;font-size:14px;" title="子母畫面">🖼</span>
          <span class="pip-collapse" style="cursor:pointer;font-size:14px;" title="縮小到角落">➖</span>
          <span class="pip-close" style="cursor:pointer;font-size:14px;" title="停止保活">✕</span>
        </div>
      </div>
      <div class="pip-body" style="position:relative;">
        <video playsinline autopictureinpicture loop muted preload="auto" style="width:100%;display:block;"></video>
        <div class="pip-cta" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:rgba(0,0,0,0.55);color:#fff;font-size:13px;text-align:center;cursor:pointer;">
          <span class="pip-cta-icon" style="font-size:26px;">🖼</span>
          <span class="pip-cta-title">點這裡開啟子母畫面</span>
          <span class="pip-cta-sub" style="font-size:11px;opacity:0.75;">開啟後才算真正保活</span>
        </div>
        <div class="pip-pill" style="display:none;position:absolute;inset:0;align-items:center;justify-content:center;gap:4px;background:rgba(0,0,0,0.6);color:#fff;font-size:12px;cursor:pointer;user-select:none;">
          <span class="pip-pill-dot" style="width:8px;height:8px;border-radius:50%;background:#888;flex-shrink:0;"></span>
          <span>📌 保活</span>
        </div>
      </div>
    `;

    const video = dialog.querySelector('video')!;
    // 能畫生成狀態就用畫布畫面，建不起來才用預錄影片
    const statusSource = createPipStatusSource(window.parent);
    if (statusSource) {
      S.pipStatusSource = statusSource;
      video.srcObject = statusSource.stream;
      paintPipStatus();
    } else {
      video.src = SILENT_VIDEO_URL;
    }
    // 這個環境不收畫布畫面進子母畫面時，改回預錄影片
    const useFileVideo = () => {
      S.pipStatusSource?.dispose();
      S.pipStatusSource = null;
      video.srcObject = null;
      video.muted = true;
      video.src = SILENT_VIDEO_URL;
      video.addEventListener('canplay', () => void video.play().catch(() => {}), { once: true });
    };

    // 所有 click handler 都綁在父頁面 DOM 元素上，確保 user activation 有效
    dialog.querySelector('.pip-close')!.addEventListener('click', () => stop());
    const wv = video as any;
    const cta = dialog.querySelector<HTMLElement>('.pip-cta')!;
    const isInPip = () =>
      (pDoc as any).pictureInPictureElement === video || wv.webkitPresentationMode === 'picture-in-picture';
    // 環境不支援時不再重複報錯，直接把提示層改成說明
    let unsupported = false;
    // PiP 開不了但影片有聲播放中：已由媒體播放接手保活
    let audioFallback = false;
    const showAudioFallbackHint = () => {
      cta.querySelector<HTMLElement>('.pip-cta-icon')!.textContent = '🎵';
      cta.querySelector('.pip-cta-title')!.textContent = '子母畫面無法開啟';
      cta.querySelector('.pip-cta-sub')!.textContent = '影片照樣在播放，切到背景一樣保活；回來後可看「背景診斷」';
    };
    const markUnsupported = (reason: string) => {
      unsupported = true;
      cta.querySelector('.pip-cta-title')!.textContent = '此環境不支援子母畫面';
      cta.querySelector('.pip-cta-sub')!.textContent = reason;
      cta.querySelector<HTMLElement>('.pip-cta-icon')!.textContent = '🚫';
    };
    const diagnose = () => {
      const pWin = window.parent as any;
      const standalone = pWin.navigator.standalone === true || pWin.matchMedia?.('(display-mode: standalone)').matches;
      return {
        standalone,
        pictureInPictureEnabled: (pDoc as any).pictureInPictureEnabled,
        webkitPiP: wv.webkitSupportsPresentationMode?.('picture-in-picture'),
        readyState: video.readyState,
        // iOS 疑似要求影片有音軌才允許 PiP
        hasAudio: wv.webkitHasAudio ?? wv.mozHasAudio ?? wv.audioTracks?.length,
        networkState: video.networkState,
        mediaError: video.error?.code,
        ua: pWin.navigator.userAgent,
      };
    };
    const togglePip = async () => {
      if (unsupported) {
        toastr.warning('此環境不支援子母畫面，請改用 🎵 音頻模式');
        return;
      }
      try {
        if ((pDoc as any).pictureInPictureElement || wv.webkitPresentationMode === 'picture-in-picture') {
          if ((pDoc as any).pictureInPictureElement) await (pDoc as any).exitPictureInPicture();
          else wv.webkitSetPresentationMode('inline');
          return;
        }
        // iOS 要求非 muted 才能進入 PiP。聲音一打開，iOS 就把酒館當成在放音樂、停掉別的 App 的歌、佔走控制中心，
        // 所以先把音訊類別設成環境音（同環境音模式），也不設鎖屏的媒體資訊。放歌時音訊類別歸聽歌，不動
        if (!music.playing) setAmbientAudioSession();
        S.pipStatusSource?.resumeAudio();
        video.muted = false;
        video.volume = 0.001;
        if (video.paused) void video.play().catch(() => {});
        if (typeof video.requestPictureInPicture === 'function') {
          try {
            await video.requestPictureInPicture();
            return;
          } catch (e) {
            // 標準 API 失敗時，iOS 舊版 API 有時仍可用
            if (!wv.webkitSupportsPresentationMode?.('picture-in-picture')) throw e;
          }
        }
        if (wv.webkitSupportsPresentationMode?.('picture-in-picture')) {
          wv.webkitSetPresentationMode('picture-in-picture');
          return;
        }
        throw new DOMException('no PiP API', 'NotSupportedError');
      } catch (e) {
        const info = diagnose();
        // 攤平成字串，酒館的日誌轉發只會顯示字串部分
        console.warn(
          `[保活] PiP 切換失敗: ${e} | standalone=${info.standalone} pipEnabled=${info.pictureInPictureEnabled} ` +
            `webkitPiP=${info.webkitPiP} readyState=${info.readyState} hasAudio=${info.hasAudio} err=${info.mediaError}`,
        );
        if ((e as DOMException)?.name === 'NotSupportedError' && S.pipStatusSource) {
          // 手勢已經用掉了，換成預錄影片後要使用者再點一次
          useFileVideo();
          toastr.info('這裡的子母畫面顯示不了生成狀態，已改回一般保活影片，請再點一次 🖼', '📌 PiP 保活', {
            timeOut: 8000,
          });
        } else if ((e as DOMException)?.name !== 'NotSupportedError') {
          toastr.warning('子母畫面開啟失敗，請再點一次');
        } else if (info.readyState === 0 || info.mediaError) {
          toastr.warning('保活影片載入失敗，請檢查網路後重新啟動保活');
        } else if (!video.paused && !video.muted) {
          // iOS 主畫面 PWA 不給開 PiP，但影片已取消靜音在播放，靠媒體播放一樣能保活
          audioFallback = true;
          showAudioFallbackHint();
          syncPill();
          toastr.info(
            '子母畫面無法開啟，但影片照樣在播放，切到背景一樣保活；回來後可看「背景診斷」確認',
            '📌 PiP 保活',
            { timeOut: 8000 },
          );
        } else {
          markUnsupported('請改用 🎵 音頻模式，或用 Safari 開啟');
          toastr.warning('此環境不支援子母畫面，請改用 🎵 音頻模式');
        }
      }
    };
    dialog.querySelector('.pip-enter')!.addEventListener('click', togglePip);
    cta.addEventListener('click', togglePip);
    // 提示層跟著實際 PiP 狀態顯示/隱藏，退出子母畫面後會再出現提醒
    const syncCta = () => {
      cta.style.display = collapsed || isInPip() ? 'none' : 'flex';
    };
    video.addEventListener('enterpictureinpicture', syncCta);
    video.addEventListener('leavepictureinpicture', syncCta);
    video.addEventListener('webkitpresentationmodechanged', syncCta);

    // ---- 縮小成角落小頁籤 ----
    // 關鍵：收起時仍保留 <video> 在 DOM 且維持可見（只是縮到頁籤大小），
    // 一旦把它移除或 display:none，PiP 會被系統關掉、保活也跟著失效
    const header = dialog.querySelector<HTMLElement>('.pip-header')!;
    const body = dialog.querySelector<HTMLElement>('.pip-body')!;
    const pill = dialog.querySelector<HTMLElement>('.pip-pill')!;
    const pillDot = dialog.querySelector<HTMLElement>('.pip-pill-dot')!;
    let collapsed = false;
    const setCollapsed = (next: boolean) => {
      collapsed = next;
      header.style.display = next ? 'none' : 'flex';
      pill.style.display = next ? 'flex' : 'none';
      cta.style.display = next || isInPip() ? 'none' : 'flex';
      dialog.style.width = next ? `${TAB_W}px` : 'min(240px,80vw)';
      body.style.height = next ? `${TAB_H}px` : '';
      video.style.height = next ? '100%' : '';
      video.style.objectFit = next ? 'cover' : '';
      try {
        parentJQ(dialog).resizable('option', 'disabled', next);
      } catch (_e) {
        /* resizable 尚未初始化 */
      }
      if (next) keepInViewport();
    };
    // 收起後若貼齊在畫面外，拉回可視範圍
    const keepInViewport = () => {
      const maxLeft = window.parent.innerWidth - TAB_W - 4;
      const maxTop = window.parent.innerHeight - TAB_H - 4;
      dialog.style.left = `${Math.min(Math.max(4, dialog.offsetLeft), Math.max(4, maxLeft))}px`;
      dialog.style.top = `${Math.min(Math.max(4, dialog.offsetTop), Math.max(4, maxTop))}px`;
    };
    dialog.querySelector('.pip-collapse')!.addEventListener('click', () => setCollapsed(true));
    // 小頁籤：點擊展開（拖動時不觸發）
    let pillMoved = false;
    pill.addEventListener('pointerdown', () => (pillMoved = false));
    pill.addEventListener('pointermove', () => (pillMoved = true));
    pill.addEventListener('click', () => {
      if (!pillMoved) setCollapsed(false);
    });
    // 小頁籤上的圓點顯示是否真的在子母畫面中
    const syncPill = () => {
      const color = isInPip() ? '#4caf50' : audioFallback && !video.paused ? '#e8a33d' : '#888';
      pillDot.style.background = color;
      pillDot.style.boxShadow = color === '#888' ? 'none' : `0 0 6px ${color}`;
    };
    video.addEventListener('enterpictureinpicture', syncPill);
    video.addEventListener('leavepictureinpicture', syncPill);
    video.addEventListener('webkitpresentationmodechanged', syncPill);

    pDoc.body.appendChild(dialog);

    // 穩定播放：muted + loop，不會被 iOS 打斷
    video.addEventListener(
      'canplay',
      () => {
        video
          .play()
          .then(() => console.info('[保活] PiP 影片已啟動播放'))
          .catch(e => console.warn('[保活] PiP 影片播放失敗:', e));
      },
      { once: true },
    );

    // jQuery UI 拖動 + 縮放
    try {
      const $d = parentJQ(dialog);
      $d.draggable({ handle: '.pip-header, .pip-pill', containment: 'window' });
      $d.resizable({ minWidth: 120, minHeight: 80, handles: 'se' });
      dialog.style.transform = 'none';
      dialog.style.top = Math.max(0, (window.parent.innerHeight - dialog.offsetHeight) / 2) + 'px';
      dialog.style.left = Math.max(0, (window.parent.innerWidth - dialog.offsetWidth) / 2) + 'px';
    } catch (_e) {
      console.warn('[保活] jQuery UI 拖動/縮放初始化失敗');
    }

    S.pipVideoEl = video;
  } catch (e) {
    console.warn('[保活] PiP 影片建立失敗:', e);
    S.pipStatusSource?.dispose();
    S.pipStatusSource = null;
  }
}
function stopPipVideo() {
  if (!S.pipVideoEl) return;
  // 影片建在父頁面，PiP 狀態也掛在父頁面的 document 上
  const pDoc = window.parent.document;
  if (pDoc.pictureInPictureElement === S.pipVideoEl) pDoc.exitPictureInPicture().catch(() => {});
  S.pipVideoEl.pause();
  S.pipVideoEl.srcObject = null;
  S.pipStatusSource?.dispose();
  S.pipStatusSource = null;
  S.pipVideoEl.removeAttribute('src');
  S.pipVideoEl.load();
  const parentJQ = (window.parent as any).jQuery || $;
  parentJQ('#keepalive-pip-dialog').remove();
  S.pipVideoEl = null;
  console.info('[保活] PiP 影片已停止');
}

// ---------- Web Lock ----------
function acquireWebLock() {
  releaseWebLock();
  if (!('locks' in navigator)) return;
  S.webLockAbortController = new AbortController();
  navigator.locks
    .request('tavern-keep-alive', { signal: S.webLockAbortController.signal }, () => new Promise<void>(() => {}))
    .catch(e => {
      if (e.name !== 'AbortError') console.warn('[保活] Web Lock 失敗:', e);
    });
}
function releaseWebLock() {
  S.webLockAbortController?.abort();
  S.webLockAbortController = null;
}

// ---------- 靜音振盪器 ----------
function startSilentOscillator() {
  if (S.audioCtx) return;
  try {
    // playback 讓音訊執行緒用較大的緩衝、較少喚醒，比預設的 interactive 省電
    S.audioCtx = new AudioContext({ latencyHint: 'playback' });
    S.gainNode = S.audioCtx.createGain();
    S.gainNode.gain.value = 0.001;
    S.oscillator = S.audioCtx.createOscillator();
    S.oscillator.frequency.value = 1;
    S.oscillator.connect(S.gainNode);
    S.gainNode.connect(S.audioCtx.destination);
    S.oscillator.start();
    console.info('[保活] OscillatorNode 已啟動');
  } catch (e) {
    console.warn('[保活] 振盪器啟動失敗:', e);
  }
}
function stopSilentOscillator() {
  try {
    S.oscillator?.stop();
  } catch (_e) {
    /* noop */
  }
  S.oscillator?.disconnect();
  S.oscillator = null;
  S.gainNode?.disconnect();
  S.gainNode = null;
  S.audioCtx?.close().catch(() => {});
  S.audioCtx = null;
}
// 偵測模式閒置時用：暫停而不關閉，下次生成時不必再靠手勢建立新的 AudioContext
function suspendSilentOscillator() {
  if (S.audioCtx?.state === 'running') S.audioCtx.suspend().catch(() => {});
}

// ---------- 音訊類別（背景環境音） ----------
// 實作在 audio-util.ts，聽歌放歌前也要用到。
// 子母畫面也用 ambient：小窗的影片要開聲音才進得了子母畫面，不用 ambient 會停掉別的 App 的歌
function applyAudioSession() {
  if (isAmbient.value || settings.value.streamMode === 'pip') setAmbientAudioSession();
  else restoreAudioSession();
}

// ---------- 缺手勢時點一下恢復 ----------
// iOS 只允許在使用者點擊當下起播；酒館重新載入後自動啟動的保活會被拒，要等使用者點一下
function onGestureResume() {
  disarmGestureResume();
  resumeIfNeeded();
}
function armGestureResume() {
  if (S.gestureArmed) return;
  S.gestureArmed = true;
  const doc = window.parent.document;
  // touchstart 不算啟用播放的手勢，要用 touchend / click
  doc.addEventListener('click', onGestureResume, { capture: true });
  doc.addEventListener('touchend', onGestureResume, { capture: true });
  if (document.visibilityState === 'visible') toastr.info('點一下畫面就會恢復保活', '🎵 保活', { timeOut: 6000 });
}
function disarmGestureResume() {
  if (!S.gestureArmed) return;
  S.gestureArmed = false;
  const doc = window.parent.document;
  doc.removeEventListener('click', onGestureResume, { capture: true });
  doc.removeEventListener('touchend', onGestureResume, { capture: true });
}

// ---------- 靜音 <audio> + Media Session ----------
// 靜音音檔在本機產生（audio-util.ts 的 createSilentWavUrl，10 秒約 80 KB），不必從網路下載。
// 聽歌有載入歌時，鎖屏資訊和控制鍵歸聽歌，保活不去動
function setupMediaSession() {
  if (!('mediaSession' in navigator) || music.loaded) return;
  setMediaSessionTitle(window);
  navigator.mediaSession.setActionHandler('play', () => S.silentAudioEl?.play().catch(() => {}));
  navigator.mediaSession.setActionHandler('pause', () => S.silentAudioEl?.play().catch(() => {}));
}
function clearMediaSession() {
  if (!('mediaSession' in navigator) || music.loaded) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.setActionHandler('play', null);
  navigator.mediaSession.setActionHandler('pause', null);
}
function createSilentAudio() {
  if (S.silentAudioEl) return;
  try {
    // 換模式會先 stop() 銷毀這個元素，所以建立時看當下的模式就好
    const short = isAndroid && isAmbient.value;
    const tiny = !isAndroid && isAmbient.value;
    const url = short
      ? (S.shortSilentBlobUrl ??= createSilentWavUrl(SHORT_SILENT_SECONDS))
      : tiny
        ? (S.tinySilentBlobUrl ??= createSilentWavUrl(TINY_SILENT_SECONDS))
        : (S.silentBlobUrl ??= createSilentWavUrl());
    const el = new Audio(url);
    el.loop = true;
    // 只在桌面瀏覽器有效：iOS 的 volume 唯讀、固定是 1，聽不見全靠音檔本身是靜音
    el.volume = 0.001;
    el.preload = 'auto';
    let fellBack = false;
    el.addEventListener('error', () => {
      if (el !== S.silentAudioEl || fellBack) return;
      fellBack = true;
      // 遠端檔長 10 分鐘，在安卓會要完整焦點、停掉別的 App 的歌，環境音寧可不放
      if (short) {
        console.warn('[保活] 本機靜音音檔無法播放');
        return;
      }
      console.warn('[保活] 本機靜音音檔無法播放，改用遠端音檔');
      el.src = SILENT_AUDIO_URL;
      if (isActive.value) startSilentAudio();
    });
    el.addEventListener('ended', () => {
      if (el === S.silentAudioEl && isActive.value) startSilentAudio();
    });
    // 保活中卻被暫停＝被系統或其他 App 打斷（來電、Siri、獨佔音訊的 App）；放歌時是保活自己讓開的，不算
    el.addEventListener('pause', () => {
      if (el !== S.silentAudioEl || !isActive.value || music.playing) return;
      diag.value.recoveries++;
      console.info(`[保活] 音頻被打斷，自動恢復（第 ${diag.value.recoveries} 次）`);
      setTimeout(() => {
        if (isActive.value && S.silentAudioEl?.paused) startSilentAudio();
      }, 500);
    });
    S.silentAudioEl = el;
  } catch (e) {
    console.warn('[保活] 靜音音頻建立失敗:', e);
  }
}
// 同一個 <audio> 在手勢內播過一次後，iOS 之後通常允許它不經手勢再播，所以偵測模式閒置時只暫停、不銷毀
function startSilentAudio() {
  // iOS 同一頁通常只讓一個聲音在放，這時候搶回來會把歌擠掉
  if (music.playing) return;
  createSilentAudio();
  applyAudioSession();
  S.silentAudioEl
    ?.play()
    .then(() => {
      // 環境音本來就不會進控制中心，不設定媒體資訊
      if (isAmbient.value) clearMediaSession();
      else setupMediaSession();
      console.info(`[保活] 靜音音頻已啟動${isAmbient.value ? '（背景環境音）' : ''}`);
    })
    .catch(e => {
      console.warn('[保活] 靜音音頻播放失敗:', e);
      if (e?.name === 'NotAllowedError' && isActive.value) armGestureResume();
    });
}
function pauseSilentAudio() {
  S.silentAudioEl?.pause();
  clearMediaSession();
}
function stopSilentAudio() {
  if (S.silentAudioEl) {
    const el = S.silentAudioEl;
    S.silentAudioEl = null;
    el.pause();
    // 移除 src 而不是設成空字串：空字串會觸發 error 事件
    el.removeAttribute('src');
    el.load();
  }
  clearMediaSession();
}

function resumeIfNeeded() {
  if (!isActive.value) return;
  const mode = settings.value.streamMode;
  // 放歌時歌本身就讓頁面在背景活著；保活的聲音先讓開，音訊類別也交給聽歌
  if (music.playing) {
    if (mode === 'pip' && !S.pipVideoEl) startPipVideo();
    return;
  }
  // 起播前先定好音訊類別
  applyAudioSession();
  if (mode === 'pip') {
    if (S.pipVideoEl?.paused) S.pipVideoEl.play().catch(() => {});
    else if (!S.pipVideoEl) startPipVideo();
    return;
  }
  // iOS 被來電等打斷時是非標準的 interrupted 狀態，不只 suspended
  if (S.audioCtx && S.audioCtx.state !== 'running' && S.audioCtx.state !== 'closed') S.audioCtx.resume().catch(() => {});
  else if (!S.audioCtx) startSilentOscillator();
  if (!S.silentAudioEl || S.silentAudioEl.paused) startSilentAudio();
}
function onModeChange() {
  if (isPlaying.value) {
    stop();
    start();
  }
}

// ---------- Web Worker 心跳 ----------
function startHeartbeatWorker() {
  if (S.heartbeatWorker) return;
  // 只發 ping 不打網路：定時 HEAD 請求會反覆喚醒行動網路，耗電發熱且對保活沒有幫助
  const code = `let t=null;self.onmessage=e=>{if(e.data==='start')t=setInterval(()=>self.postMessage('ping'),${HEARTBEAT_MS});else if(e.data==='stop'){clearInterval(t);t=null;}};`;
  const blob = new Blob([code], { type: 'application/javascript' });
  S.workerBlobUrl = URL.createObjectURL(blob);
  S.heartbeatWorker = new Worker(S.workerBlobUrl);
  S.heartbeatWorker.onmessage = () => {
    recordHiddenBeat();
    resumeIfNeeded();
    // 補抓漏發的結束事件
    scheduleIdleStop();
  };
  S.heartbeatWorker.onerror = () => {
    console.warn('[保活] 心跳 Worker 終止，重啟中');
    cleanupWorker();
    if (isActive.value) setTimeout(startHeartbeatWorker, 1000);
  };
  S.heartbeatWorker.postMessage('start');
}
function cleanupWorker() {
  S.heartbeatWorker?.postMessage('stop');
  S.heartbeatWorker?.terminate();
  S.heartbeatWorker = null;
  if (S.workerBlobUrl) {
    URL.revokeObjectURL(S.workerBlobUrl);
    S.workerBlobUrl = null;
  }
}

// ---------- BroadcastChannel ----------
function startBroadcastHeartbeat() {
  if (S.broadcastChannel) return;
  try {
    S.broadcastChannel = new BroadcastChannel('tavern-keepalive');
    S.broadcastChannel.onmessage = () => {
      resumeIfNeeded();
      if (!S.heartbeatWorker && isActive.value) startHeartbeatWorker();
    };
    S.broadcastTimer = setInterval(() => {
      try {
        S.broadcastChannel?.postMessage('heartbeat');
      } catch (_e) {
        /* noop */
      }
    }, 30000);
  } catch {
    console.warn('[保活] BroadcastChannel 不支援');
  }
}
function stopBroadcastHeartbeat() {
  if (S.broadcastTimer) {
    clearInterval(S.broadcastTimer);
    S.broadcastTimer = null;
  }
  S.broadcastChannel?.close();
  S.broadcastChannel = null;
}

// ---------- 背景診斷 ----------
// 記錄背景期間最長的心跳間隔：頁面被凍結時心跳會停，最長間隔就會遠超過 HEARTBEAT_MS。
// 不只看最後一次心跳，因為解凍瞬間可能先補發一次心跳、才收到 visibilitychange
const D = {
  prevBeat: 0,
  maxGap: 0,
};
function fmtDuration(ms: number) {
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec} 秒`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分 ${sec % 60} 秒`;
  return `${Math.floor(min / 60)} 小時 ${min % 60} 分`;
}
function noteGap(now: number) {
  D.maxGap = Math.max(D.maxGap, now - D.prevBeat);
  D.prevBeat = now;
}
function recordHiddenBeat() {
  const d = diag.value;
  if (d.hiddenAt === null || d.idleStoppedAt !== null) return;
  d.hiddenBeats++;
  noteGap(Date.now());
}
// 在背景時保活停止（生成結束），之後沒有心跳是正常的
function recordHiddenStop() {
  const d = diag.value;
  if (d.hiddenAt === null || d.idleStoppedAt !== null) return;
  d.idleStoppedAt = Date.now();
  noteGap(d.idleStoppedAt);
}
function onVisibilityDiag() {
  const d = diag.value;
  const now = Date.now();
  if (document.visibilityState === 'hidden') {
    if (!isActive.value) return;
    d.hiddenAt = now;
    d.hiddenBeats = 0;
    d.idleStoppedAt = null;
    D.prevBeat = now;
    D.maxGap = 0;
    return;
  }
  if (d.hiddenAt === null) return;
  const hiddenAt = d.hiddenAt;
  d.hiddenAt = null;
  const away = now - hiddenAt;
  // 太短看不出心跳有沒有停
  if (away < HEARTBEAT_MS * 2) return;
  if (d.idleStoppedAt === null) noteGap(now);
  // 背景計時器可能被放慢，間隔在三倍以內都算還活著
  const ok = D.maxGap <= HEARTBEAT_MS * 3;
  let text = `上次背景 ${fmtDuration(away)}，心跳 ${d.hiddenBeats} 次，最長間隔 ${fmtDuration(D.maxGap)}`;
  if (d.idleStoppedAt !== null) text += `；第 ${fmtDuration(d.idleStoppedAt - hiddenAt)} 生成結束、照設定停止保活`;
  text += ok ? '。期間一直在跑 ✅' : '。中間停過，頁面在背景被凍結 ❌';
  d.report = `${text}（${new Date(now).toLocaleTimeString()}，${isAmbient.value ? `背景環境音${audioSessionSupported ? '' : '・未偵測到 audioSession'}` : settings.value.streamMode === 'pip' ? 'PiP' : '音頻'}）`;
  d.reportOk = ok;
  console.info(`[保活] 背景診斷：${d.report}`);
  if (!ok) toastr.warning(text, '🎵 保活', { timeOut: 8000 });
}
document.addEventListener('visibilitychange', onVisibilityDiag);

// ---------- 頁面生命週期 ----------
function handleVisibility() {
  if (document.visibilityState === 'visible' && isActive.value) {
    resumeIfNeeded();
    if (!S.webLockAbortController) acquireWebLock();
    if (!S.heartbeatWorker) startHeartbeatWorker();
  }
}
function handleResume() {
  if (!isActive.value) return;
  resumeIfNeeded();
  if (!S.webLockAbortController) acquireWebLock();
  if (!S.heartbeatWorker) startHeartbeatWorker();
  if (!S.broadcastChannel) startBroadcastHeartbeat();
}

// ---------- QR 按鈕同步 ----------
function syncQrButtons(playing: boolean) {
  if (!settings.value.showQrButton) {
    updateScriptButtonsWith(buttons =>
      buttons.filter(b => b.name !== QR_BUTTON_NAME && b.name !== QR_BUTTON_NAME_STOP),
    );
    return;
  }
  updateScriptButtonsWith(buttons => [
    ...buttons.filter(b => b.name !== QR_BUTTON_NAME && b.name !== QR_BUTTON_NAME_STOP),
    { name: QR_BUTTON_NAME, visible: !playing },
    { name: QR_BUTTON_NAME_STOP, visible: playing },
  ]);
}
watch(
  () => settings.value.showQrButton,
  () => syncQrButtons(isPlaying.value),
);

// ---------- 僅生成時保活 ----------
// 主生成看酒館的 body[data-generating]（出錯也會被清掉），旁支生成看酒館助手的事件
function isGenerating() {
  const now = Date.now();
  for (const [id, startedAt] of S.helperGenerations) {
    if (now - startedAt > HELPER_GENERATION_STALE_MS) S.helperGenerations.delete(id);
  }
  return window.parent.document.body.dataset.generating === 'true' || S.helperGenerations.size > 0;
}
function cancelIdleStop() {
  if (S.idleTimer) {
    clearTimeout(S.idleTimer);
    S.idleTimer = null;
  }
}
function scheduleIdleStop() {
  if (!isDetectMode.value || !isActive.value || S.idleTimer || isGenerating()) return;
  S.idleTimer = setTimeout(() => {
    S.idleTimer = null;
    // 還在生成就等下一次結束事件或心跳再判斷
    if (!isGenerating()) deactivate();
  }, settings.value.idleStopDelay * 1000);
}
function onGenerationStart() {
  if (!isPlaying.value || !isDetectMode.value) return;
  cancelIdleStop();
  activate();
}
// 必須在使用者手勢的同一個呼叫堆疊裡起播，所以直接掛在點擊與按鍵上，不等生成事件
function onTriggerClick(e: Event) {
  if ((e.target as Element | null)?.closest?.(TRIGGER_SELECTOR)) activate();
}
function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  if ((e.target as Element | null)?.id === 'send_textarea') activate();
}
function armDetection() {
  createSilentAudio();
  window.parent.document.addEventListener('click', onTriggerClick, { capture: true });
  window.parent.document.addEventListener('keydown', onTriggerKeydown, { capture: true });
}
function disarmDetection() {
  window.parent.document.removeEventListener('click', onTriggerClick, { capture: true });
  window.parent.document.removeEventListener('keydown', onTriggerKeydown, { capture: true });
}

// ---------- 主控 ----------
// start/stop：使用者開關；activate/deactivate：媒體與心跳真正開關。常駐模式兩者同步，偵測模式跟著生成走
function activate() {
  if (!isPlaying.value) return;
  if (!isActive.value) {
    isActive.value = true;
    acquireWebLock();
    startHeartbeatWorker();
    startBroadcastHeartbeat();
    resumeIfNeeded();
    console.info('[保活] 保活中');
  }
  // 按了送出卻沒有真的生成時，也會在延遲後自動停止
  scheduleIdleStop();
}
function deactivate() {
  if (!isActive.value) return;
  isActive.value = false;
  recordHiddenStop();
  cancelIdleStop();
  releaseWebLock();
  stopPipVideo();
  suspendSilentOscillator();
  pauseSilentAudio();
  cleanupWorker();
  stopBroadcastHeartbeat();
  disarmGestureResume();
  if (isPlaying.value) console.info('[保活] 生成已結束，回到待命');
}
function start() {
  if (isPlaying.value) return;
  isPlaying.value = true;
  settings.value.keepAliveEnabled = true;
  diag.value.recoveries = 0;
  document.addEventListener('visibilitychange', handleVisibility);
  document.addEventListener('resume', handleResume);
  syncQrButtons(true);
  const mode = settings.value.streamMode;
  if (isDetectMode.value) {
    armDetection();
    console.info('[保活] 已啟用偵測，送出訊息後開始保活');
    return;
  }
  activate();
  if (mode === 'pip') toastr.info('請點小窗開啟子母畫面，開啟後才算真正保活', '📌 PiP 保活');
  console.info(`[保活] 已啟動（${mode} 模式）`);
}
function stop() {
  if (!isPlaying.value) return;
  isPlaying.value = false;
  settings.value.keepAliveEnabled = false;
  disarmDetection();
  deactivate();
  stopSilentOscillator();
  stopSilentAudio();
  restoreAudioSession();
  document.removeEventListener('visibilitychange', handleVisibility);
  document.removeEventListener('resume', handleResume);
  syncQrButtons(false);
  console.info('[保活] 已停止');
}
function toggle() {
  if (isPlaying.value) stop();
  else start();
}

// ---------- 聽歌 ----------
// 開始放歌：保活的靜音音檔讓開（pause 監聽看到 music.playing 不會當成被打斷）；
// 歌停了：保活中就把自己的聲音接回來，音訊類別也照保活模式設回去
watch(
  () => music.playing,
  playing => {
    if (playing) {
      S.silentAudioEl?.pause();
      return;
    }
    if (isActive.value) resumeIfNeeded();
  },
);
const musicSub = computed(() => {
  if (!currentTrack.value) return '在點歌面板搜一首歌開始';
  if (music.error) return music.error;
  if (music.loading) return '載入中…';
  if (settings.value.music.showLyric && music.playing && currentLyric.value) return currentLyric.value;
  return currentTrack.value.artist;
});

const startListener = eventOn(getButtonEvent(QR_BUTTON_NAME), () => start());
const stopListener = eventOn(getButtonEvent(QR_BUTTON_NAME_STOP), () => stop());

// --- 推播通知 ---
const NotificationAPI = (window.parent as any)?.Notification ?? (window as any).Notification;
const notifyPermission = ref<NotificationPermission>(NotificationAPI ? NotificationAPI.permission : 'denied');
const notifyLabel = computed(() => {
  if (!NotificationAPI) return '此瀏覽器不支援';
  if (notifyPermission.value === 'granted') return '已開啟';
  if (notifyPermission.value === 'denied') return '已拒絕';
  return '未授權';
});
const notifyChip = computed(() => {
  if (!NotificationAPI) return 'off';
  if (notifyPermission.value === 'granted') return 'ok';
  if (notifyPermission.value === 'denied') return 'bad';
  return 'pending';
});
// 取得可用的 ServiceWorkerRegistration（移動端 Android Chrome / iOS PWA 只能透過它發通知）
async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  try {
    const sw = (window.parent as any)?.navigator?.serviceWorker ?? (navigator as any)?.serviceWorker;
    if (!sw) return null;
    const reg = await sw.getRegistration();
    if (reg) return reg;
    // 沒有註冊時 ready 永遠不會 resolve，加逾時避免通知無聲卡死
    return await Promise.race([sw.ready, new Promise<null>(resolve => setTimeout(() => resolve(null), 3000))]);
  } catch {
    return null;
  }
}

// 統一發通知：優先 SW.showNotification（移動端唯一可靠），失敗再回退 new Notification（桌面）
async function showNotification(title: string, options: NotificationOptions) {
  const reg = await getSwRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(title, options);
      console.info('[保活] 通知已送出（Service Worker）');
      return;
    } catch (e) {
      console.warn('[保活] SW 通知失敗，回退 Notification:', e);
    }
  }
  console.info(`[保活] 無可用 Service Worker（reg=${!!reg}），改用 new Notification`);
  try {
    const n = new NotificationAPI(title, options);
    n.onclick = (e: Event) => {
      e.preventDefault();
      window.parent.focus();
      n.close();
    };
  } catch (e) {
    console.warn('[保活] Notification 構造失敗（移動端需 SW）:', e);
  }
}

async function requestNotify() {
  if (!NotificationAPI) {
    toastr.warning('此瀏覽器不支援通知');
    return;
  }
  const result = await NotificationAPI.requestPermission();
  notifyPermission.value = result;
  const sw = (window.parent as any)?.navigator?.serviceWorker;
  const reg = sw ? await sw.getRegistration().catch(() => null) : null;
  // 攤平成字串，酒館的日誌轉發只會顯示字串部分
  console.info(
    `[保活] 測試通知：權限=${result} SW支援=${!!sw} SW註冊=${!!reg} SW狀態=${reg?.active?.state ?? '無'} ` +
      `scope=${reg?.scope ?? '無'} standalone=${(window.parent.navigator as any).standalone === true}`,
  );
  if (result === 'granted')
    await showNotification('保活通知已開啟', { body: 'AI 生成完畢時會通知你', icon: '/favicon.ico' });
}
function sendNotification() {
  if (!settings.value.notifyEnabled) return;
  // 即時讀取權限：載入時的快照可能已過期（例如重裝 PWA 後權限被重置）
  if (NotificationAPI) notifyPermission.value = NotificationAPI.permission;
  if (notifyPermission.value !== 'granted') {
    console.info(`[保活] 未發通知：權限為 ${NotificationAPI ? notifyPermission.value : '不支援通知 API'}`);
    return;
  }
  // 頁面在前台可見時不打擾，只在切到後台/鎖屏時通知
  if (document.visibilityState === 'visible' && window.parent.document.visibilityState === 'visible') {
    console.info('[保活] 未發通知：頁面仍在前台');
    return;
  }
  const charName = getCurrentCharacterName() ?? 'TA';
  void showNotification(`${charName} 回應你了`, { body: '我們的故事還在延續...', icon: '/favicon.ico' });
}
// ---------- 子母畫面上的生成狀態 ----------
// 只看酒館自己的主回覆，不看 quiet 與酒館助手的旁支生成，免得回覆好了又跳回生成中
const pipStatus = ref<PipStatus>('idle');
function pipStatusSub(status: PipStatus) {
  if (status === 'generating') return S.genCharName ? `${S.genCharName} 正在回覆` : '正在回覆';
  if (status === 'done' || status === 'failed') return '回酒館看看';
  return '酒館保活中';
}
function paintPipStatus() {
  S.pipStatusSource?.setStatus(pipStatus.value, pipStatusSub(pipStatus.value));
}
watch(pipStatus, paintPipStatus);
// 回到酒館畫面就看得到結果了，小窗改回待命
function onVisibilityPipStatus() {
  if (document.visibilityState === 'visible' && (pipStatus.value === 'done' || pipStatus.value === 'failed')) {
    pipStatus.value = 'idle';
  }
}
document.addEventListener('visibilitychange', onVisibilityPipStatus);
// 出錯時酒館照樣發結束事件，所以比對最後一樓：多了角色回覆、或回覆內容變了（重骰、繼續）才算生成好了。
// 結束事件發出時回覆已經寫進聊天：非串流先 saveReply 才解鎖，串流邊收邊寫
function lastMessageSnapshot() {
  const chat = SillyTavern.chat;
  const last = chat[chat.length - 1];
  return `${chat.length}|${last?.swipe_id ?? ''}|${last?.mes ?? ''}`;
}
function hasNewReply() {
  const chat = SillyTavern.chat;
  const last = chat[chat.length - 1];
  if (!last || last.is_user || ['', '...'].includes(last.mes.trim())) return false;
  return lastMessageSnapshot() !== S.genSnapshot;
}

const genListener = eventOn(tavern_events.GENERATION_ENDED, () => {
  sendNotification();
  scheduleIdleStop();
  if (pipStatus.value !== 'generating') return;
  // 代筆的結果寫在輸入框，不在聊天裡
  pipStatus.value = S.genType === 'impersonate' || hasNewReply() ? 'done' : 'failed';
});
const genStartListener = eventOn(tavern_events.GENERATION_STARTED, (type, _option, dryRun) => {
  if (dryRun) return;
  onGenerationStart();
  if (type === 'quiet') return;
  S.genType = type;
  S.genSnapshot = lastMessageSnapshot();
  S.genCharName = getCurrentCharacterName() ?? '';
  pipStatus.value = 'generating';
});
// 酒館助手停止生成時會帶上生成 id，按酒館停止鈕則沒有參數（人就在酒館畫面上，小窗直接回待命）
const genStopListener = eventOn(tavern_events.GENERATION_STOPPED, (id?: unknown) => {
  if (typeof id === 'string') S.helperGenerations.delete(id);
  else pipStatus.value = 'idle';
  scheduleIdleStop();
});
const helperStartListener = eventOn(iframe_events.GENERATION_STARTED, id => {
  S.helperGenerations.set(id, Date.now());
  onGenerationStart();
});
const helperEndListener = eventOn(iframe_events.GENERATION_ENDED, (_text, id) => {
  S.helperGenerations.delete(id);
  scheduleIdleStop();
});

if (settings.value.keepAliveEnabled) start();

onUnmounted(() => {
  stop();
  disposePlayer();
  document.removeEventListener('visibilitychange', onVisibilityDiag);
  document.removeEventListener('visibilitychange', onVisibilityPipStatus);
  if (S.silentBlobUrl) URL.revokeObjectURL(S.silentBlobUrl);
  if (S.shortSilentBlobUrl) URL.revokeObjectURL(S.shortSilentBlobUrl);
  if (S.tinySilentBlobUrl) URL.revokeObjectURL(S.tinySilentBlobUrl);
  genListener.stop();
  genStartListener.stop();
  genStopListener.stop();
  helperStartListener.stop();
  helperEndListener.stop();
  startListener.stop();
  stopListener.stop();
});
</script>

<style scoped>
/* 顏色都跟著酒館主題走；半透明灰在深色、淺色主題上都看得見 */
.ka {
  --ka-green: #4caf50;
  --ka-amber: #e8a33d;
  --ka-red: #e05252;
  --ka-accent: var(--SmartThemeQuoteColor, #e18a24);
  --ka-surface: rgba(127, 127, 127, 0.08);
  --ka-surface-2: rgba(127, 127, 127, 0.16);
  --ka-line: rgba(127, 127, 127, 0.24);
  --ka-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 6px 0 4px;
  line-height: 1.45;
}

/* ---------- 狀態卡 ---------- */
.ka-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--ka-line);
  border-radius: 12px;
  background: var(--ka-surface);
  transition:
    background-color 0.3s,
    border-color 0.3s;
}
.ka-hero.is-active {
  border-color: rgba(76, 175, 80, 0.5);
  background: rgba(76, 175, 80, 0.12);
}
.ka-hero.is-standby {
  border-color: rgba(232, 163, 61, 0.5);
  background: rgba(232, 163, 61, 0.1);
}
.ka-hero-main {
  display: flex;
  flex: 1 1 160px;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.ka-dot {
  position: relative;
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: rgba(127, 127, 127, 0.6);
}
.is-active .ka-dot {
  background: var(--ka-green);
}
.is-standby .ka-dot {
  background: var(--ka-amber);
}
.ka-hero-text {
  min-width: 0;
}
.ka-hero-title {
  font-size: 1.2em;
  font-weight: 700;
  line-height: 1.3;
}
.ka-hero-sub {
  margin-top: 2px;
  font-size: 0.85em;
  color: var(--SmartThemeEmColor);
}
.menu_button.ka-main-btn {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: auto;
  margin: 0;
  padding: 8px 18px;
  border-radius: 999px;
  font-weight: 600;
  white-space: nowrap;
  writing-mode: horizontal-tb;
}
.menu_button.ka-main-btn.is-start {
  border-color: rgba(76, 175, 80, 0.7);
  background: rgba(76, 175, 80, 0.22);
}
.menu_button.ka-main-btn.is-stop {
  border-color: rgba(224, 82, 82, 0.6);
  background: rgba(224, 82, 82, 0.16);
}

/* ---------- 區塊 ---------- */
.ka-label {
  margin-bottom: 8px;
  font-size: 0.8em;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--SmartThemeEmColor);
}
.ka-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
  font-size: 0.85em;
  color: var(--SmartThemeEmColor);
}
.ka-note > i {
  flex-shrink: 0;
  margin-top: 0.3em;
  font-size: 0.9em;
  opacity: 0.8;
}
.ka-note.warn {
  color: var(--ka-amber);
}
.ka-note.warn > i {
  opacity: 1;
}

/* ---------- 可點選項（隱藏原生 radio，保留鍵盤操作） ---------- */
.ka-pick {
  position: relative;
  cursor: pointer;
  user-select: none;
  transition:
    background-color 0.2s,
    border-color 0.2s,
    color 0.2s;
}
.ka-pick > input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}
.ka-pick:has(> input:focus-visible) {
  outline: 2px solid var(--ka-accent);
  outline-offset: 2px;
}
.ka-pick.selected {
  border-color: var(--ka-accent);
  background: rgba(127, 127, 127, 0.16);
  background: color-mix(in srgb, var(--ka-accent) 14%, transparent);
}
.ka-pick.disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.ka-tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.ka-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 6px 10px;
  border: 1px solid var(--ka-line);
  border-radius: var(--ka-radius);
  background: var(--ka-surface);
  text-align: center;
}
.ka-tile:not(.selected):hover {
  background: var(--ka-surface-2);
}
.ka-tile-icon {
  margin-bottom: 2px;
  font-size: 1.35em;
  opacity: 0.75;
}
.ka-tile.selected .ka-tile-icon {
  color: var(--ka-accent);
  opacity: 1;
}
.ka-tile-name {
  font-weight: 600;
}
.ka-tile-tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 3px;
}
.ka-tag {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--ka-surface-2);
  font-size: 0.72em;
  line-height: 1.7;
  color: var(--SmartThemeEmColor);
  white-space: nowrap;
}

.ka-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--ka-line);
  border-radius: var(--ka-radius);
  background: var(--ka-surface);
}
.ka-seg-opt {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 7px;
}
.ka-seg-opt:not(.selected):not(.disabled):hover {
  background: var(--ka-surface-2);
}
.ka-seg-opt > i {
  opacity: 0.75;
}
.ka-seg-opt.selected > i {
  color: var(--ka-accent);
  opacity: 1;
}

.ka-delay {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-top: 10px;
  font-size: 0.9em;
}
.ka-chip-opt {
  padding: 3px 12px;
  border: 1px solid var(--ka-line);
  border-radius: 999px;
  background: var(--ka-surface);
}

/* ---------- 開關列表 ---------- */
.ka-list {
  border: 1px solid var(--ka-line);
  border-radius: var(--ka-radius);
  background: var(--ka-surface);
}
.ka-list-item {
  padding: 12px;
}
.ka-list-item + .ka-list-item {
  border-top: 1px solid var(--ka-line);
}
.ka-switch-row {
  display: flex;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  user-select: none;
}
.ka-row-icon {
  flex-shrink: 0;
  width: 1.2em;
  text-align: center;
  opacity: 0.75;
}
.ka-row-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.ka-row-title {
  font-weight: 600;
}
.ka-row-desc {
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.ka-row-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-left: calc(1.2em + 12px);
}
.ka-list-item > .ka-note {
  padding-left: calc(1.2em + 12px);
}
.ka-foot-text {
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.menu_button.ka-small-btn {
  width: auto;
  margin: 0;
  padding: 3px 12px;
  border-radius: 999px;
  font-size: 0.85em;
  white-space: nowrap;
  writing-mode: horizontal-tb;
}
.ka-chip {
  padding: 1px 10px;
  border: 1px solid var(--ka-line);
  border-radius: 999px;
  font-size: 0.8em;
  color: var(--SmartThemeEmColor);
}
.ka-chip.is-ok {
  border-color: rgba(76, 175, 80, 0.6);
  color: var(--ka-green);
}
.ka-chip.is-pending {
  border-color: rgba(232, 163, 61, 0.6);
  color: var(--ka-amber);
}
.ka-chip.is-bad {
  border-color: rgba(224, 82, 82, 0.6);
  color: var(--ka-red);
}

/* 酒館把所有 checkbox 畫成方框打勾，這裡整個蓋掉改成開關 */
input[type='checkbox'].ka-switch {
  -webkit-appearance: none;
  appearance: none;
  position: relative;
  display: inline-block;
  flex-shrink: 0;
  box-sizing: border-box;
  width: 40px;
  height: 22px;
  margin: 0;
  overflow: visible;
  border: 1px solid var(--ka-line);
  border-radius: 999px;
  outline: none;
  background: var(--ka-surface-2);
  box-shadow: none;
  filter: none;
  transform: none;
  cursor: pointer;
  transition:
    background-color 0.2s,
    border-color 0.2s;
}
input[type='checkbox'].ka-switch::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--SmartThemeBodyColor);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  clip-path: none;
  transform: none;
  transition: transform 0.2s;
}
input[type='checkbox'].ka-switch:checked {
  border-color: var(--ka-accent);
  background: var(--ka-accent);
}
input[type='checkbox'].ka-switch:checked::before {
  background: #fff;
  transform: translateX(18px);
}
input[type='checkbox'].ka-switch:focus-visible {
  outline: 2px solid var(--ka-accent);
  outline-offset: 2px;
}

/* ---------- 聽歌 ---------- */
.ka-music {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--ka-line);
  border-radius: var(--ka-radius);
  background: var(--ka-surface);
}
.ka-music-now {
  display: flex;
  align-items: center;
  gap: 10px;
}
.ka-music-cover {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--ka-surface-2);
  color: var(--SmartThemeEmColor);
}
.ka-music-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ka-music.is-playing .ka-music-cover {
  box-shadow: 0 0 0 2px var(--ka-accent);
}
.ka-music-text {
  flex: 1;
  min-width: 0;
}
.ka-music-title,
.ka-music-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ka-music-title {
  font-weight: 600;
}
.ka-music-sub {
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.ka-music.is-playing .ka-music-sub {
  color: var(--ka-accent);
}
.ka-music .ka-music-sub.warn {
  color: var(--ka-amber);
}
.ka-music-ctrl {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
}
.ka-icon-btn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.ka-icon-btn:hover {
  background: var(--ka-surface-2);
}
.ka-icon-btn:focus-visible {
  outline: 2px solid var(--ka-accent);
  outline-offset: 1px;
}
.ka-icon-btn.ka-music-play {
  width: 36px;
  height: 36px;
  background: var(--ka-surface-2);
}
.menu_button.ka-music-open {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin: 0;
  padding: 8px 12px;
  border-radius: 999px;
  white-space: nowrap;
  writing-mode: horizontal-tb;
}
.ka-music-options {
  margin-top: 8px;
}

/* ---------- 診斷 ---------- */
.ka-diag {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--ka-line);
  border-radius: var(--ka-radius);
  background: var(--ka-surface);
  font-size: 0.88em;
}
.ka-diag > i {
  flex-shrink: 0;
  margin-top: 0.25em;
}
.ka-diag.is-empty {
  color: var(--SmartThemeEmColor);
}
.ka-diag.is-ok > i {
  color: var(--ka-green);
}
.ka-diag.is-bad {
  border-color: rgba(232, 163, 61, 0.5);
  background: rgba(232, 163, 61, 0.08);
}
.ka-diag.is-bad > i {
  color: var(--ka-amber);
}
.ka-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.ka-count {
  min-width: 1.8em;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--ka-surface-2);
  font-weight: 600;
  text-align: center;
  color: var(--SmartThemeBodyColor);
}

.ka-footer {
  font-size: 0.75em;
  text-align: right;
  opacity: 0.45;
}
</style>
