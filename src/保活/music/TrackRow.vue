<template>
  <div
    class="tr"
    :class="{ active }"
    role="button"
    tabindex="0"
    :title="`播放 ${track.title}`"
    @click="emit('play')"
    @keydown.enter.prevent="emit('play')"
  >
    <div class="tr-cover">
      <img v-if="track.cover" :src="track.cover" alt="" loading="lazy" referrerpolicy="no-referrer" />
      <i v-else class="fa-solid fa-music"></i>
      <span v-if="active" class="tr-now"><i class="fa-solid fa-volume-high"></i></span>
    </div>
    <div class="tr-text">
      <div class="tr-title">{{ track.title }}</div>
      <div class="tr-sub">{{ sub }}</div>
    </div>
    <span v-if="track.duration" class="tr-time">{{ formatTime(track.duration) }}</span>
    <button class="tr-btn tr-fav" :class="{ on: fav }" :title="fav ? '取消收藏' : '收藏'" @click.stop="emit('fav')">
      <i class="fa-solid fa-heart"></i>
    </button>
    <button v-if="removable" class="tr-btn" title="移出佇列" @click.stop="emit('remove')">
      <i class="fa-solid fa-xmark"></i>
    </button>
    <button v-else class="tr-btn" title="加到佇列最後" @click.stop="emit('add')">
      <i class="fa-solid fa-plus"></i>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Track } from '../settings';
import { formatTime } from './lrc';

const props = defineProps<{ track: Track; active?: boolean; fav?: boolean; removable?: boolean }>();
const emit = defineEmits<{ play: []; fav: []; add: []; remove: [] }>();

const sub = computed(() => [props.track.artist, props.track.album].filter(Boolean).join(' · '));
</script>

<style scoped>
.tr {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
}
.tr:hover {
  background: var(--mw-surface-2);
}
.tr:focus-visible {
  outline: 2px solid var(--mw-accent);
  outline-offset: -2px;
}
.tr.active {
  background: rgba(127, 127, 127, 0.14);
  background: color-mix(in srgb, var(--mw-accent) 14%, transparent);
}
.tr-cover {
  position: relative;
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--mw-surface-2);
  color: var(--SmartThemeEmColor);
}
.tr-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.tr-now {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 0.85em;
}
.tr-text {
  flex: 1;
  min-width: 0;
}
.tr-title,
.tr-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tr.active .tr-title {
  color: var(--mw-accent);
  font-weight: 600;
}
.tr-sub {
  font-size: 0.8em;
  color: var(--SmartThemeEmColor);
}
.tr-time {
  flex-shrink: 0;
  font-size: 0.78em;
  color: var(--SmartThemeEmColor);
  font-variant-numeric: tabular-nums;
}
.tr-btn {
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
.tr-btn:hover {
  background: var(--mw-surface-2);
  color: var(--SmartThemeBodyColor);
}
.tr-fav i {
  opacity: 0.35;
}
.tr-fav.on {
  color: var(--mw-heart);
}
.tr-fav.on i {
  opacity: 1;
}
</style>
