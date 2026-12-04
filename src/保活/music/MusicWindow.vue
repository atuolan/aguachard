<template>
  <div class="mw" :style="boxStyle" role="dialog" aria-label="點歌面板" @keydown.esc="close">
    <div
      class="mw-head"
      @pointerdown="drag.onPointerDown"
      @pointermove="drag.onPointerMove"
      @pointerup="drag.onPointerUp"
      @pointercancel="drag.onPointerCancel"
    >
      <i class="fa-solid fa-music mw-head-icon"></i>
      <span class="mw-head-title">點歌</span>
      <button class="mw-icon-btn" title="關閉（歌會繼續放）" @click="close">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <div class="mw-tabs" role="tablist">
      <button
        v-for="t in tabs"
        :key="t.id"
        class="mw-tab"
        :class="{ active: tab === t.id }"
        role="tab"
        :aria-selected="tab === t.id"
        @click="tab = t.id"
      >
        <i class="fa-solid" :class="t.icon"></i>
        <span>{{ t.label }}</span>
        <span v-if="t.count" class="mw-tab-count">{{ t.count }}</span>
      </button>
    </div>

    <div class="mw-body">
      <!-- 搜尋 -->
      <template v-if="tab === 'search'">
        <div class="mw-search">
          <div class="mw-seg" role="radiogroup" aria-label="音源">
            <button
              v-for="s in SOURCES"
              :key="s.id"
              class="mw-seg-opt"
              :class="{ active: settings.music.source === s.id }"
              role="radio"
              :aria-checked="settings.music.source === s.id"
              @click="setSource(s.id)"
            >
              {{ s.label }}
            </button>
          </div>
          <form class="mw-search-row" @submit.prevent="runSearch()">
            <input
              v-model="search.keyword"
              class="text_pole mw-input"
              type="search"
              placeholder="歌名、歌手"
              enterkeyhint="search"
              autocomplete="off"
            />
            <button class="mw-go" type="submit" title="搜尋" :disabled="search.loading || !search.keyword.trim()">
              <i class="fa-solid fa-magnifying-glass"></i>
            </button>
          </form>
        </div>
        <div class="mw-list">
          <TrackRow
            v-for="t in search.list"
            :key="trackKey(t)"
            :track="t"
            :active="isCurrent(t)"
            :fav="favoriteKeys.has(trackKey(t))"
            @play="playNow(t)"
            @fav="toggleFavorite(t)"
            @add="onEnqueue(t)"
          />
        </div>
        <div v-if="search.loading" class="mw-state"><i class="fa-solid fa-hourglass-half"></i> 搜尋中…</div>
        <div v-else-if="search.error" class="mw-state warn">
          <i class="fa-solid fa-triangle-exclamation"></i> {{ search.error }}
        </div>
        <div v-else-if="!search.searched" class="mw-state">
          <i class="fa-solid fa-headphones mw-state-icon"></i>
          <span>輸入歌名或歌手，點一首就開始播</span>
        </div>
        <div v-else-if="!search.list.length" class="mw-state">找不到結果，換個關鍵字或音源試試</div>
        <button v-else-if="search.hasMore" class="mw-more" @click="runSearch(true)">載入更多</button>
        <div class="mw-credit">音樂台</div>
      </template>

      <!-- 歌單：列表 -->
      <template v-else-if="tab === 'playlist' && !playlistView.openId">
        <div class="mw-search">
          <form class="mw-search-row" @submit.prevent="importPlaylist()">
            <input
              v-model="playlistView.input"
              class="text_pole mw-input"
              type="text"
              placeholder="貼上網易雲歌單連結或編號"
              enterkeyhint="go"
              autocomplete="off"
            />
            <button
              class="mw-go"
              type="submit"
              title="導入歌單"
              :disabled="playlistView.importing || !playlistView.input.trim()"
            >
              <i class="fa-solid" :class="playlistView.importing ? 'fa-hourglass-half' : 'fa-arrow-right'"></i>
            </button>
          </form>
          <div v-if="playlistView.importError" class="mw-hint warn">
            <i class="fa-solid fa-triangle-exclamation"></i> {{ playlistView.importError }}
          </div>
        </div>
        <div class="mw-list">
          <div
            v-for="p in playlists"
            :key="p.id"
            class="mw-pl"
            role="button"
            tabindex="0"
            :title="`打開 ${p.name || p.id}`"
            @click="openPlaylist(p)"
            @keydown.enter.prevent="openPlaylist(p)"
          >
            <div class="mw-pl-icon"><i class="fa-solid fa-list-ul"></i></div>
            <div class="mw-pl-name">{{ p.name || `歌單 ${p.id}` }}</div>
            <button class="mw-pl-del" title="移除這個歌單" @click.stop="removePlaylist(p.id)">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>
        <div v-if="!playlists.length" class="mw-state">
          <i class="fa-solid fa-compact-disc mw-state-icon"></i>
          <span>在網易雲的歌單按「分享 → 複製連結」，貼到上面就能導入</span>
        </div>
      </template>

      <!-- 歌單：內容 -->
      <template v-else-if="tab === 'playlist'">
        <div class="mw-pl-head">
          <button class="mw-icon-btn" title="回到歌單列表" @click="closePlaylist">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
          <div class="mw-pl-head-text">
            <div class="mw-pl-head-name">{{ playlistView.name || '歌單' }}</div>
            <div class="mw-pl-head-sub">{{ playlistSub }}</div>
          </div>
          <button v-if="playlistView.tracks.length" class="mw-pill" @click="playList(playlistView.tracks)">
            <i class="fa-solid fa-play"></i>
            全部播放
          </button>
        </div>
        <div class="mw-list">
          <TrackRow
            v-for="(t, i) in playlistView.tracks"
            :key="trackKey(t)"
            :track="t"
            :active="isCurrent(t)"
            :fav="favoriteKeys.has(trackKey(t))"
            @play="playList(playlistView.tracks, i)"
            @fav="toggleFavorite(t)"
            @add="onEnqueue(t)"
          />
        </div>
        <div v-if="playlistView.loading" class="mw-state"><i class="fa-solid fa-hourglass-half"></i> 歌單載入中…</div>
        <div v-else-if="playlistView.error" class="mw-state">
          <span class="mw-warn-text"><i class="fa-solid fa-triangle-exclamation"></i> {{ playlistView.error }}</span>
          <button class="mw-pill" @click="reloadPlaylist">
            <i class="fa-solid fa-rotate-right"></i>
            重試
          </button>
        </div>
        <div v-else-if="!playlistView.tracks.length" class="mw-state">這個歌單沒有歌</div>
        <div v-else-if="playlistView.total > playlistView.tracks.length" class="mw-credit">
          歌單共 {{ playlistView.total }} 首，只拿得到前 {{ playlistView.tracks.length }} 首
        </div>
      </template>

      <!-- 收藏 -->
      <template v-else-if="tab === 'fav'">
        <div v-if="favorites.length" class="mw-list-head">
          <span>共 {{ favorites.length }} 首</span>
          <button class="mw-pill" @click="playList(favorites)">
            <i class="fa-solid fa-play"></i>
            全部播放
          </button>
        </div>
        <div v-else class="mw-state">
          <i class="fa-solid fa-heart mw-state-icon"></i>
          <span>在歌名旁邊點愛心，就會收進這裡</span>
        </div>
        <div class="mw-list">
          <TrackRow
            v-for="(t, i) in favorites"
            :key="trackKey(t)"
            :track="t"
            :active="isCurrent(t)"
            fav
            @play="playList(favorites, i)"
            @fav="toggleFavorite(t)"
            @add="onEnqueue(t)"
          />
        </div>
      </template>

      <!-- 佇列 -->
      <template v-else>
        <div v-if="music.queue.length" class="mw-list-head">
          <span>共 {{ music.queue.length }} 首</span>
          <button class="mw-pill" @click="clearQueue">
            <i class="fa-solid fa-trash-can"></i>
            清空
          </button>
        </div>
        <div v-else class="mw-state">
          <i class="fa-solid fa-list mw-state-icon"></i>
          <span>還沒有歌。在搜尋、歌單或收藏點一首，就會排進來</span>
        </div>
        <div class="mw-list">
          <TrackRow
            v-for="(t, i) in music.queue"
            :key="trackKey(t)"
            :track="t"
            :active="i === music.index"
            :fav="favoriteKeys.has(trackKey(t))"
            removable
            @play="i === music.index ? togglePlay() : playAt(i)"
            @fav="toggleFavorite(t)"
            @remove="removeAt(i)"
          />
        </div>
      </template>
    </div>

    <!-- 播放列 -->
    <div class="mw-player" :class="{ 'is-playing': music.playing && !music.loading }">
      <div v-if="settings.music.showLyric && track" class="mw-lyric">
        <div class="mw-lyric-cur">{{ lyricLine }}</div>
        <div class="mw-lyric-next">{{ music.lyricState === 'ok' ? nextLyric : '' }}</div>
      </div>
      <div class="mw-now">
        <div class="mw-now-cover">
          <img v-if="track?.cover" :src="track.cover" alt="" referrerpolicy="no-referrer" />
          <i v-else class="fa-solid fa-music"></i>
        </div>
        <div class="mw-now-text">
          <div class="mw-now-title">{{ track?.title ?? '還沒有在放歌' }}</div>
          <div class="mw-now-sub" :class="{ warn: !!music.error }">{{ nowSub }}</div>
        </div>
        <button
          v-if="track"
          class="mw-icon-btn mw-heart"
          :class="{ on: favoriteKeys.has(trackKey(track)) }"
          :title="favoriteKeys.has(trackKey(track)) ? '取消收藏' : '收藏'"
          @click="toggleFavorite(track)"
        >
          <i class="fa-solid fa-heart"></i>
        </button>
      </div>
      <div class="mw-progress">
        <span class="mw-time">{{ formatTime(shownTime) }}</span>
        <input
          class="mw-range"
          type="range"
          min="0"
          :max="music.duration || 1"
          step="0.5"
          :value="shownTime"
          :disabled="!track || !music.duration || music.loading"
          :style="{ '--p': `${progressPct}%` }"
          aria-label="播放進度"
          @input="onSeekInput"
          @change="onSeekCommit"
        />
        <span class="mw-time">{{ formatTime(music.duration) }}</span>
      </div>
      <div class="mw-controls">
        <button
          class="mw-icon-btn mw-toggle"
          :class="{ on: settings.music.loop === 'one' }"
          :title="settings.music.loop === 'one' ? '單曲循環（點一下改列表循環）' : '列表循環（點一下改單曲循環）'"
          @click="settings.music.loop = settings.music.loop === 'one' ? 'list' : 'one'"
        >
          <i class="fa-solid fa-repeat"></i>
          <span v-if="settings.music.loop === 'one'" class="mw-badge">1</span>
        </button>
        <button class="mw-icon-btn" title="上一首" :disabled="!music.queue.length" @click="prev">
          <i class="fa-solid fa-backward-step"></i>
        </button>
        <button
          class="mw-play"
          :title="music.loading ? '取消載入' : music.playing ? '暫停' : '播放'"
          :disabled="!music.queue.length"
          @click="togglePlay"
        >
          <i class="fa-solid" :class="music.loading ? 'fa-hourglass-half' : music.playing ? 'fa-pause' : 'fa-play'"></i>
        </button>
        <button class="mw-icon-btn" title="下一首" :disabled="!music.queue.length" @click="next">
          <i class="fa-solid fa-forward-step"></i>
        </button>
        <button
          class="mw-icon-btn mw-toggle mw-lrc-btn"
          :class="{ on: settings.music.showLyric }"
          :title="settings.music.showLyric ? '關閉歌詞' : '顯示歌詞'"
          @click="settings.music.showLyric = !settings.music.showLyric"
        >
          詞
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { settings, type MusicSource, type Track } from '../settings';
import { trackKey } from './api';
import { clampPos, useDrag, useParentViewport } from './drag';
import { formatTime } from './lrc';
import {
  clearQueue,
  currentLyric,
  currentTrack,
  enqueue,
  favoriteKeys,
  music,
  next,
  nextLyric,
  playAt,
  playList,
  playNow,
  prev,
  removeAt,
  runSearch,
  search,
  seek,
  toggleFavorite,
  togglePlay,
  windowUi,
} from './player';
import { closePlaylist, importPlaylist, openPlaylist, playlistView, reloadPlaylist, removePlaylist } from './playlists';
import TrackRow from './TrackRow.vue';

const SOURCES: { id: MusicSource; label: string }[] = [
  { id: 'qq', label: 'QQ 音樂' },
  { id: 'netease', label: '網易雲' },
];

const tab = computed({
  get: () => windowUi.tab,
  set: v => (windowUi.tab = v),
});
const favorites = computed(() => settings.value.music.favorites);
const playlists = computed(() => settings.value.music.playlists);
const track = computed(() => currentTrack.value);
const tabs = computed(() => [
  { id: 'search' as const, label: '搜尋', icon: 'fa-magnifying-glass', count: 0 },
  { id: 'playlist' as const, label: '歌單', icon: 'fa-compact-disc', count: playlists.value.length },
  { id: 'fav' as const, label: '收藏', icon: 'fa-heart', count: favorites.value.length },
  { id: 'queue' as const, label: '佇列', icon: 'fa-list', count: music.queue.length },
]);

function close() {
  music.windowOpen = false;
}
function setSource(source: MusicSource) {
  if (settings.value.music.source === source) return;
  settings.value.music.source = source;
  if (search.keyword.trim()) void runSearch();
}
function isCurrent(t: Track) {
  return !!track.value && trackKey(track.value) === trackKey(t);
}
const playlistSub = computed(() => {
  if (playlistView.loading && !playlistView.tracks.length) return '載入中…';
  return playlistView.total ? `${playlistView.total} 首` : '';
});
function onEnqueue(t: Track) {
  if (enqueue(t)) toastr.success(`已加到佇列：${t.title}`, '', { timeOut: 1500 });
  else toastr.info('這首已經在佇列裡了', '', { timeOut: 1500 });
}

// ---------- 播放列 ----------
const nowSub = computed(() => {
  if (!track.value) return '搜一首歌開始';
  if (music.error) return music.error;
  if (music.loading) return '載入中…';
  return track.value.artist;
});
const lyricLine = computed(() => {
  if (music.lyricState === 'loading') return '歌詞載入中…';
  if (music.lyricState === 'none') return '這首沒有歌詞';
  return currentLyric.value || '♪';
});

// 拖進度條時先只動畫面，放開才真的跳
const dragTime = ref<number | null>(null);
const shownTime = computed(() => dragTime.value ?? music.currentTime);
const progressPct = computed(() => (music.duration ? Math.min(100, (shownTime.value / music.duration) * 100) : 0));
function onSeekInput(e: Event) {
  dragTime.value = Number((e.target as HTMLInputElement).value);
}
function onSeekCommit(e: Event) {
  seek(Number((e.target as HTMLInputElement).value));
  dragTime.value = null;
}

// ---------- 位置與大小 ----------
const vp = useParentViewport();
const size = computed(() => ({ w: Math.min(380, vp.w - 16), h: Math.min(600, vp.h - 24) }));
const rawPos = computed(
  () => windowUi.pos ?? { x: (vp.w - size.value.w) / 2, y: Math.max(8, (vp.h - size.value.h) / 2) },
);
const pos = computed(() => clampPos(rawPos.value.x, rawPos.value.y, size.value.w, size.value.h, vp.w, vp.h));
const boxStyle = computed(() => ({
  left: `${pos.value.x}px`,
  top: `${pos.value.y}px`,
  width: `${size.value.w}px`,
  height: `${size.value.h}px`,
}));
const drag = useDrag({
  getPos: () => pos.value,
  setPos: (x, y) => (windowUi.pos = { x, y }),
  onDragEnd: () => (windowUi.pos = { ...pos.value }),
});
</script>

<style scoped>
.mw {
  --mw-accent: var(--SmartThemeQuoteColor, #e18a24);
  --mw-heart: #e0525f;
  --mw-surface: rgba(127, 127, 127, 0.08);
  --mw-surface-2: rgba(127, 127, 127, 0.16);
  --mw-line: rgba(127, 127, 127, 0.24);
  position: fixed;
  z-index: 9995;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid var(--SmartThemeBorderColor);
  border-radius: 14px;
  background: var(--SmartThemeBlurTintColor);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
  color: var(--SmartThemeBodyColor);
  font-size: var(--mainFontSize, 15px);
  line-height: 1.45;
  -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
  backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
  container-type: inline-size;
}

/* ---------- 標題列（可拖動） ---------- */
.mw-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
  padding: 8px 8px 8px 14px;
  cursor: move;
  touch-action: none;
  user-select: none;
}
.mw-head-icon {
  color: var(--mw-accent);
}
.mw-head-title {
  flex: 1;
  font-weight: 700;
}

.mw-icon-btn {
  position: relative;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 34px;
  height: 34px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.mw-icon-btn:hover:not(:disabled) {
  background: var(--mw-surface-2);
}
.mw-icon-btn:disabled,
.mw-play:disabled {
  cursor: default;
  opacity: 0.35;
}
.mw-icon-btn:focus-visible,
.mw-play:focus-visible,
.mw-tab:focus-visible,
.mw-seg-opt:focus-visible,
.mw-pl-del:focus-visible {
  outline: 2px solid var(--mw-accent);
  outline-offset: 1px;
}

/* ---------- 分頁 ---------- */
.mw-tabs {
  display: grid;
  flex-shrink: 0;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  margin: 0 10px;
  padding: 4px;
  border: 1px solid var(--mw-line);
  border-radius: 10px;
  background: var(--mw-surface);
}
.mw-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 6px 2px;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 7px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.92em;
  cursor: pointer;
}
.mw-tab > i {
  font-size: 0.85em;
  opacity: 0.7;
}
.mw-tab:hover:not(.active) {
  background: var(--mw-surface-2);
}
.mw-tab.active {
  border-color: var(--mw-accent);
  background: rgba(127, 127, 127, 0.16);
  background: color-mix(in srgb, var(--mw-accent) 14%, transparent);
  font-weight: 600;
}
.mw-tab.active > i {
  color: var(--mw-accent);
  opacity: 1;
}
.mw-tab-count {
  min-width: 1.5em;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--mw-surface-2);
  font-size: 0.78em;
  text-align: center;
}
/* 手機上四個分頁擠不下圖示 */
@container (max-width: 360px) {
  .mw-tab > i {
    display: none;
  }
}

/* ---------- 內容 ---------- */
.mw-body {
  flex: 1;
  min-height: 0;
  padding: 10px 6px 6px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.mw-search {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 4px 8px;
}
.mw-seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}
.mw-seg-opt {
  margin: 0;
  padding: 5px 8px;
  border: 1px solid var(--mw-line);
  border-radius: 999px;
  background: var(--mw-surface);
  color: inherit;
  font: inherit;
  font-size: 0.88em;
  cursor: pointer;
}
.mw-seg-opt.active {
  border-color: var(--mw-accent);
  background: rgba(127, 127, 127, 0.16);
  background: color-mix(in srgb, var(--mw-accent) 14%, transparent);
  font-weight: 600;
}
.mw-search-row {
  display: flex;
  gap: 6px;
  margin: 0;
}
.mw-input.text_pole {
  flex: 1;
  min-width: 0;
  margin: 0;
  border-radius: 999px;
  padding-inline: 14px;
}
.mw-go {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 38px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--mw-accent);
  border-radius: 50%;
  background: rgba(127, 127, 127, 0.16);
  background: color-mix(in srgb, var(--mw-accent) 22%, transparent);
  color: inherit;
  cursor: pointer;
}
.mw-go:disabled {
  cursor: default;
  opacity: 0.45;
}
.mw-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mw-list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 8px;
  font-size: 0.85em;
  color: var(--SmartThemeEmColor);
}
.mw-pill,
.mw-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 4px 12px;
  border: 1px solid var(--mw-line);
  border-radius: 999px;
  background: var(--mw-surface);
  color: var(--SmartThemeBodyColor);
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}
.mw-pill:hover,
.mw-more:hover {
  background: var(--mw-surface-2);
}
.mw-more {
  display: flex;
  width: calc(100% - 16px);
  margin: 8px auto 0;
  padding: 6px 12px;
}
.mw-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 24px 16px;
  font-size: 0.88em;
  text-align: center;
  color: var(--SmartThemeEmColor);
}
.mw-state.warn {
  flex-direction: row;
  justify-content: center;
  color: #e8a33d;
}
.mw-state-icon {
  font-size: 1.8em;
  opacity: 0.4;
}
.mw-hint {
  padding: 0 10px;
  font-size: 0.82em;
}
.mw-hint.warn,
.mw-warn-text {
  color: #e8a33d;
}

/* ---------- 歌單 ---------- */
.mw-pl {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
}
.mw-pl:hover {
  background: var(--mw-surface-2);
}
.mw-pl:focus-visible {
  outline: 2px solid var(--mw-accent);
  outline-offset: -2px;
}
.mw-pl-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 6px;
  background: var(--mw-surface-2);
  color: var(--SmartThemeEmColor);
}
.mw-pl-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mw-pl-del {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 30px;
  height: 30px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--SmartThemeEmColor);
  font: inherit;
  cursor: pointer;
}
.mw-pl-del:hover {
  background: var(--mw-surface-2);
  color: var(--SmartThemeBodyColor);
}
.mw-pl-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px 8px;
}
.mw-pl-head-text {
  flex: 1;
  min-width: 0;
}
.mw-pl-head-name,
.mw-pl-head-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mw-pl-head-name {
  font-weight: 600;
}
.mw-pl-head-sub {
  font-size: 0.8em;
  color: var(--SmartThemeEmColor);
}

.mw-credit {
  padding: 12px 8px 4px;
  font-size: 0.72em;
  text-align: center;
  color: var(--SmartThemeEmColor);
  opacity: 0.7;
}

/* ---------- 播放列 ---------- */
.mw-player {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px 12px;
  border-top: 1px solid var(--mw-line);
  background: var(--mw-surface);
}
.mw-lyric {
  padding: 2px 4px 4px;
  text-align: center;
}
.mw-lyric-cur,
.mw-lyric-next {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mw-lyric-cur {
  min-height: 1.45em;
  font-weight: 600;
  color: var(--mw-accent);
}
.mw-lyric-next {
  min-height: 1.45em;
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.mw-now {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mw-now-cover {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 46px;
  height: 46px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--mw-surface-2);
  color: var(--SmartThemeEmColor);
  transition: box-shadow 0.3s;
}
.mw-now-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.is-playing .mw-now-cover {
  box-shadow: 0 0 0 2px var(--mw-accent);
}
.mw-now-text {
  flex: 1;
  min-width: 0;
}
.mw-now-title,
.mw-now-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mw-now-title {
  font-weight: 600;
}
.mw-now-sub {
  font-size: 0.82em;
  color: var(--SmartThemeEmColor);
}
.mw-now-sub.warn {
  color: #e8a33d;
}
.mw-heart {
  color: var(--SmartThemeEmColor);
}
.mw-heart i {
  opacity: 0.4;
}
.mw-heart.on {
  color: var(--mw-heart);
}
.mw-heart.on i {
  opacity: 1;
}

.mw-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}
.mw-time {
  flex-shrink: 0;
  min-width: 2.6em;
  font-size: 0.75em;
  text-align: center;
  color: var(--SmartThemeEmColor);
  font-variant-numeric: tabular-nums;
}
/* 酒館有自己的 range 樣式，這裡整個蓋掉 */
.mw-range {
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  width: auto;
  min-width: 0;
  height: 4px;
  margin: 8px 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  outline: none;
  background: linear-gradient(to right, var(--mw-accent) var(--p, 0%), var(--mw-surface-2) var(--p, 0%));
  box-shadow: none;
  filter: none;
  transition: none;
  cursor: pointer;
}
.mw-range:hover {
  filter: none;
}
.mw-range:disabled {
  cursor: default;
  opacity: 0.5;
}
.mw-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border: 0;
  border-radius: 50%;
  background: var(--SmartThemeBodyColor);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
}
.mw-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: 0;
  border-radius: 50%;
  background: var(--SmartThemeBodyColor);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
}
.mw-range:focus-visible {
  outline: 2px solid var(--mw-accent);
  outline-offset: 4px;
}

.mw-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px;
}
.mw-toggle {
  color: var(--SmartThemeEmColor);
}
.mw-toggle.on {
  color: var(--mw-accent);
}
.mw-badge {
  position: absolute;
  right: 3px;
  bottom: 3px;
  min-width: 13px;
  height: 13px;
  border-radius: 999px;
  background: var(--mw-accent);
  color: #fff;
  font-size: 9px;
  font-weight: 700;
  line-height: 13px;
  text-align: center;
}
.mw-lrc-btn {
  font-weight: 700;
}
.mw-play {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--mw-accent);
  color: #fff;
  font: inherit;
  font-size: 1.1em;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.3);
  cursor: pointer;
}
.mw-play .fa-play {
  margin-left: 3px;
}
</style>
