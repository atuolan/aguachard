<template>
  <div
    class="mf"
    :class="{ playing: music.playing && !music.loading, open: music.windowOpen }"
    :style="posStyle"
    role="button"
    tabindex="0"
    :title="music.windowOpen ? '收起點歌面板' : '打開點歌面板'"
    @pointerdown="drag.onPointerDown"
    @pointermove="drag.onPointerMove"
    @pointerup="drag.onPointerUp"
    @pointercancel="drag.onPointerCancel"
    @keydown.enter.prevent="toggleWindow"
    @keydown.space.prevent="toggleWindow"
  >
    <img v-if="cover" class="mf-cover" :src="cover" alt="" referrerpolicy="no-referrer" draggable="false" />
    <i v-else class="fa-solid fa-music mf-icon"></i>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { settings } from '../settings';
import { clampPos, useDrag, useParentViewport } from './drag';
import { currentTrack, music } from './player';

const SIZE = 48;

const vp = useParentViewport();
const cover = computed(() => currentTrack.value?.cover ?? '');

// 拖動中只動本地位置，放開才寫進設定，免得每一格都存一次
const dragging = ref<{ x: number; y: number } | null>(null);
const rawPos = computed(
  () => dragging.value ?? settings.value.music.fabPos ?? { x: vp.w - SIZE - 16, y: vp.h - SIZE - 150 },
);
const pos = computed(() => clampPos(rawPos.value.x, rawPos.value.y, SIZE, SIZE, vp.w, vp.h));
const posStyle = computed(() => ({ left: `${pos.value.x}px`, top: `${pos.value.y}px` }));

function toggleWindow() {
  music.windowOpen = !music.windowOpen;
}
const drag = useDrag({
  getPos: () => pos.value,
  setPos: (x, y) => (dragging.value = { x, y }),
  onTap: toggleWindow,
  onDragEnd: () => {
    settings.value.music.fabPos = { ...pos.value };
    dragging.value = null;
  },
});
</script>

<style scoped>
.mf {
  --mf-accent: var(--SmartThemeQuoteColor, #e18a24);
  position: fixed;
  z-index: 9990;
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: 48px;
  height: 48px;
  border: 1px solid var(--SmartThemeBorderColor);
  border-radius: 50%;
  background: var(--SmartThemeBlurTintColor);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
  color: var(--SmartThemeBodyColor);
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
  backdrop-filter: blur(var(--SmartThemeBlurStrength, 10px));
}
.mf:focus-visible {
  outline: 2px solid var(--mf-accent);
  outline-offset: 2px;
}
.mf.open,
.mf.playing {
  border: 2px solid var(--mf-accent);
}
.mf-icon {
  font-size: 1.2em;
}
.mf.playing .mf-icon {
  color: var(--mf-accent);
}
.mf-cover {
  width: calc(100% - 4px);
  height: calc(100% - 4px);
  border-radius: 50%;
  object-fit: cover;
  pointer-events: none;
}
</style>
