<template>
  <div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>保活</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <div class="keepalive-status-row">
        <span class="keepalive-dot" :class="{ active: isActive, standby: isPlaying && !isActive }"></span>
        <span>{{ !isPlaying ? '未啟動' : isActive ? '保活中' : '待命中（送出訊息後開始保活）' }}</span>
      </div>
      <p class="keepalive-hint">
        <template v-if="settings.streamMode === 'pip'"
          >📌 PiP 模式：不搶音樂。請先點小窗的 🖼 手動進入子母畫面再切出去，上滑不一定會自動進入</template
        >
        <template v-else-if="isAmbient"
          >🍃 背景環境音模式：和音樂、遊戲同時播放，不暫停背景音樂、不佔控制中心</template
        >
        <template v-else>🎵 音頻模式：佔鎖屏媒體控制欄，會暫停背景音樂</template>
      </p>
      <p v-if="settings.streamMode === 'pip' && isIOS" class="keepalive-hint keepalive-warn">
        ⚠️ iOS：子母畫面小窗開著時可保活，但鎖屏後小窗會暫停、生成可能中斷。需要關螢幕等待請改用 🎵 音頻模式
      </p>
      <div class="keepalive-btn-row">
        <button class="menu_button keepalive-btn" @click="toggle">
          {{ isDetectMode ? (isPlaying ? '⏹ 停用偵測' : '▶ 啟用偵測') : isPlaying ? '⏹ 停止保活' : '▶ 啟動保活' }}
        </button>
      </div>
      <div class="keepalive-section">
        <div style="margin-bottom: 8px">保活模式：</div>
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.streamMode" type="radio" value="ambient" @change="onModeChange" /> 🍃
          背景環境音模式（不搶音樂，可鎖屏）</label
        >
        <p v-if="isTauriTavern" class="keepalive-hint keepalive-sub-option">
          TT 裡背景主要靠 TT 內建保護，這個模式不會暫停音樂，多測試看看
        </p>
        <p v-else-if="!audioSessionSupported" class="keepalive-hint keepalive-sub-option">
          如果保活有問題，可以問作者
        </p>
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.streamMode" type="radio" value="audio" @change="onModeChange" /> 🎵
          音頻模式（會暫停音樂、佔控制中心，可鎖屏）</label
        >
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.streamMode" type="radio" value="pip" @change="onModeChange" /> 📌 PiP
          影片模式（不搶音樂，iOS 需保持亮屏）</label
        >
      </div>
      <div class="keepalive-section">
        <div style="margin-bottom: 8px">保活時機：</div>
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.trigger" type="radio" value="always" @change="onModeChange" /> ⏺
          常駐保活（啟動後一直保活）</label
        >
        <label class="keepalive-checkbox-label"
          ><input
            v-model="settings.trigger"
            type="radio"
            value="generation"
            :disabled="settings.streamMode === 'pip'"
            @change="onModeChange"
          />
          ⚡ 僅生成時保活（按送出後開始，生成結束後延遲停止）</label
        >
        <p v-if="settings.streamMode === 'pip'" class="keepalive-hint">PiP 模式不支援僅生成時保活，一律常駐</p>
        <template v-else-if="settings.trigger === 'generation'">
          <div class="keepalive-delay-row">
            <span>生成結束後</span>
            <label v-for="sec in IDLE_STOP_DELAY_OPTIONS" :key="sec" class="keepalive-checkbox-label"
              ><input v-model="settings.idleStopDelay" type="radio" :value="sec" /> {{ sec }} 秒</label
            >
            <span>停止</span>
          </div>
          <p class="keepalive-hint">太短的話，生成後的變數更新或旁支生成可能在背景被凍結；遇到這種情況請調長</p>
          <p v-if="!isAmbient" class="keepalive-hint keepalive-warn">
            ⚠️ 每次送出都會暫停你正在聽的背景音樂，保活停止後系統不會自動恢復播放
          </p>
        </template>
      </div>
      <div class="keepalive-section">
        <div style="margin-bottom: 8px">背景診斷：</div>
        <p class="keepalive-hint" :class="{ 'keepalive-warn': !diag.reportOk }">
          {{ diag.report || '還沒有紀錄。保活中切到背景超過 30 秒再回來，這裡會顯示背景期間心跳有沒有停' }}
        </p>
        <p class="keepalive-hint">本次啟動後，被打斷又自動恢復：{{ diag.recoveries }} 次</p>
      </div>
      <div class="keepalive-section">
        <div class="keepalive-status-row">
          <span
            class="keepalive-dot"
            :class="{ active: settings.notifyEnabled && notifyPermission === 'granted' }"
          ></span>
          <span>生成完畢通知：{{ settings.notifyEnabled ? notifyLabel : '已關閉' }}</span>
        </div>
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.notifyEnabled" type="checkbox" /> 啟用 PWA 推播通知</label
        >
        <p class="keepalive-hint">iOS 需加到主畫面以 PWA 模式開啟才能收到鎖屏通知</p>
        <div class="keepalive-btn-row">
          <button
            class="menu_button keepalive-btn"
            :disabled="!settings.notifyEnabled || notifyPermission === 'denied'"
            @click="requestNotify"
          >
            {{
              notifyPermission === 'granted'
                ? '✅ 已授權'
                : notifyPermission === 'denied'
                  ? '🚫 已拒絕（請至系統設定開啟）'
                  : '🔔 申請通知權限'
            }}
          </button>
        </div>
      </div>
      <div class="keepalive-section">
        <label class="keepalive-checkbox-label"
          ><input v-model="settings.showQrButton" type="checkbox" /> 在 QR 顯示保活按鈕</label
        >
        <p class="keepalive-hint">啟用後，QR 欄會出現「▶ 啟動保活」/「⏹ 停止保活」按鈕，狀態與實際保活同步</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { klona } from 'klona';
import { computed, onUnmounted, ref, watch } from 'vue';

const KEEPALIVE_VERSION = 'v4';
console.info(`[保活] 腳本已加載 ${KEEPALIVE_VERSION}`);

// 本機產生的靜音音檔載入失敗時才用這個遠端檔
const SILENT_AUDIO_URL = 'https://bqb.aguacloud.uk/%E7%84%A1%E8%81%B2%E9%9F%B3%E9%A0%BB10%E5%88%86%E9%90%98.m4a';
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
const audioSessionSupported = 'audioSession' in window.parent.navigator || 'audioSession' in navigator;
console.info(`[保活] audioSession ${audioSessionSupported ? '可用' : '偵測不到'}`);
const DEFAULT_MODE = 'ambient';

const Settings = z
  .object({
    showQrButton: z.boolean().default(false),
    // ambient：背景環境音（可和其他聲音同時播放）；audio：一般媒體播放；pip：子母畫面影片
    streamMode: z.enum(['ambient', 'audio', 'pip']).default(DEFAULT_MODE).catch(DEFAULT_MODE),
    trigger: z.enum(['always', 'generation']).default('always').catch('always'),
    // 生成結束後幾秒停止保活（秒）
    idleStopDelay: z
      .union([z.literal(10), z.literal(15), z.literal(20)])
      .default(20)
      .catch(20),
    keepAliveEnabled: z.boolean().default(false),
    notifyEnabled: z.boolean().default(false),
  })
  .prefault({});
let initialSettings: z.infer<typeof Settings>;
try {
  const raw = getVariables({ type: 'script' }) ?? {};
  // 舊版的「混音」開關併入背景環境音模式
  if (raw.mixMode === true && raw.streamMode === 'audio') raw.streamMode = 'ambient';
  initialSettings = Settings.parse(raw);
} catch (e) {
  console.warn('[保活] settings 解析失敗，使用默認值:', e);
  initialSettings = Settings.parse({});
}
const settings = ref(initialSettings);
watch(settings, val => replaceVariables(klona(val), { type: 'script' }), { deep: true });

// isPlaying：使用者已啟動（常駐模式下即保活中，偵測模式下可能只是待命）
// isActive：媒體與心跳真正在跑
const isPlaying = ref(false);
const isActive = ref(false);
// PiP 每次都要手動進子母畫面，不適合跟著生成開關，只有兩種音訊模式能用偵測
const isDetectMode = computed(() => settings.value.trigger === 'generation' && settings.value.streamMode !== 'pip');
const isAmbient = computed(() => settings.value.streamMode === 'ambient');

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
  idleTimer: null as ReturnType<typeof setTimeout> | null,
  // 酒館助手 generate/generateRaw 的進行中生成：id → 開始時間
  helperGenerations: new Map<string, number>(),
  silentBlobUrl: null as string | null,
  // 已改過 navigator.audioSession.type，停止時要還原
  audioSessionTouched: false,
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
    video.src = SILENT_VIDEO_URL;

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
      cta.querySelector('.pip-cta-sub')!.textContent = '下拉控制中心，有「酒館」在播放就代表保活已生效';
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
        // iOS 要求非 muted 才能進入 PiP
        video.muted = false;
        video.volume = 0.001;
        setMediaSessionTitle(window.parent);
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
        if ((e as DOMException)?.name !== 'NotSupportedError') {
          toastr.warning('子母畫面開啟失敗，請再點一次');
        } else if (info.readyState === 0 || info.mediaError) {
          toastr.warning('保活影片載入失敗，請檢查網路後重新啟動保活');
        } else if (!video.paused && !video.muted) {
          // iOS 主畫面 PWA 不給開 PiP，但影片已取消靜音在播放，靠媒體播放一樣能保活
          audioFallback = true;
          showAudioFallbackHint();
          syncPill();
          toastr.info('子母畫面無法開啟，請下拉控制中心，看到「酒館」正在播放就代表保活已生效', '📌 PiP 保活', {
            timeOut: 8000,
          });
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
    cta.querySelector<HTMLElement>('.pip-cta-icon')!.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }],
      { duration: 1200, iterations: Infinity },
    );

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
  }
}
function stopPipVideo() {
  if (!S.pipVideoEl) return;
  // 影片建在父頁面，PiP 狀態也掛在父頁面的 document 上
  const pDoc = window.parent.document;
  if (pDoc.pictureInPictureElement === S.pipVideoEl) pDoc.exitPictureInPicture().catch(() => {});
  S.pipVideoEl.pause();
  if ('mediaSession' in window.parent.navigator) window.parent.navigator.mediaSession.metadata = null;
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
// navigator.audioSession 是 WebKit 的 Audio Session API；ambient 會和其他 App 的聲音同時播放，
// 不暫停音樂、不佔控制中心。iframe 與酒館主頁各有一個 navigator，兩邊都設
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
function applyAudioSession() {
  if (!audioSessionSupported) return;
  if (isAmbient.value) {
    setAudioSessionType('ambient');
    S.audioSessionTouched = true;
  } else {
    restoreAudioSession();
  }
}
function restoreAudioSession() {
  if (!S.audioSessionTouched) return;
  setAudioSessionType('auto');
  S.audioSessionTouched = false;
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
// 在本機產生 10 秒 8kHz 8-bit 單聲道的全靜音 WAV（約 80 KB），不必從網路下載
function createSilentWavUrl(seconds = 10, sampleRate = 8000) {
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
function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  setMediaSessionTitle(window);
  navigator.mediaSession.setActionHandler('play', () => S.silentAudioEl?.play().catch(() => {}));
  navigator.mediaSession.setActionHandler('pause', () => S.silentAudioEl?.play().catch(() => {}));
}
function clearMediaSession() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.setActionHandler('play', null);
  navigator.mediaSession.setActionHandler('pause', null);
}
function createSilentAudio() {
  if (S.silentAudioEl) return;
  try {
    S.silentBlobUrl ??= createSilentWavUrl();
    const el = new Audio(S.silentBlobUrl);
    el.loop = true;
    // 只在桌面瀏覽器有效：iOS 的 volume 唯讀、固定是 1，聽不見全靠音檔本身是靜音
    el.volume = 0.001;
    el.preload = 'auto';
    let fellBack = false;
    el.addEventListener('error', () => {
      if (el !== S.silentAudioEl || fellBack) return;
      fellBack = true;
      console.warn('[保活] 本機靜音音檔無法播放，改用遠端音檔');
      el.src = SILENT_AUDIO_URL;
      if (isActive.value) startSilentAudio();
    });
    el.addEventListener('ended', () => {
      if (el === S.silentAudioEl && isActive.value) startSilentAudio();
    });
    // 保活中卻被暫停＝被系統或其他 App 打斷（來電、Siri、獨佔音訊的 App）
    el.addEventListener('pause', () => {
      if (el !== S.silentAudioEl || !isActive.value) return;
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
  // 起播前先定好音訊類別；PiP 模式則還原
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
const genListener = eventOn(tavern_events.GENERATION_ENDED, () => {
  sendNotification();
  scheduleIdleStop();
});
const genStartListener = eventOn(tavern_events.GENERATION_STARTED, (_type, _option, dryRun) => {
  if (!dryRun) onGenerationStart();
});
// 酒館助手停止生成時會帶上生成 id，按酒館停止鈕則沒有參數
const genStopListener = eventOn(tavern_events.GENERATION_STOPPED, (id?: unknown) => {
  if (typeof id === 'string') S.helperGenerations.delete(id);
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
  document.removeEventListener('visibilitychange', onVisibilityDiag);
  if (S.silentBlobUrl) URL.revokeObjectURL(S.silentBlobUrl);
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
.keepalive-section {
  margin-top: 12px;
  border-top: 1px solid var(--SmartThemeBorderColor);
  padding-top: 10px;
}
.keepalive-btn-row {
  display: flex;
  margin-bottom: 6px;
}
.keepalive-btn {
  white-space: nowrap;
  writing-mode: horizontal-tb;
  width: auto;
}
.keepalive-status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.keepalive-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background-color: var(--SmartThemeBorderColor);
  flex-shrink: 0;
  transition: background-color 0.3s;
}
.keepalive-dot.active {
  background-color: #4caf50;
  box-shadow: 0 0 6px #4caf50;
}
.keepalive-delay-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  margin: 4px 0 6px;
}
.keepalive-delay-row .keepalive-checkbox-label {
  margin-bottom: 0;
}
.keepalive-dot.standby {
  background-color: #e8a33d;
}
.keepalive-hint {
  font-size: 12px;
  color: var(--SmartThemeEmColor);
  font-style: italic;
  margin: 0 0 10px 0;
}
.keepalive-sub-option {
  margin-left: 22px;
}
.keepalive-warn {
  color: #e8a33d;
  font-style: normal;
}
.keepalive-checkbox-label {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  margin-bottom: 6px;
  user-select: none;
}
</style>
