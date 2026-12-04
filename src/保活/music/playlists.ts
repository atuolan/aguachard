import { reactive } from 'vue';
import { settings, type PlaylistRef, type Track } from '../settings';
import { fetchPlaylist, resolvePlaylistId } from './api';

// 關掉面板再打開，停在原本看的歌單（只在這次開著酒館期間記得）
export const playlistView = reactive({
  input: '',
  importing: false,
  importError: '',
  /** 正在看的歌單；空字串＝歌單列表 */
  openId: '',
  name: '',
  cover: '',
  total: 0,
  tracks: [] as Track[],
  loading: false,
  error: '',
});

let loadToken = 0;

/** 存起來；已經存過就只更新名稱（歌單可能改過名） */
function remember(ref: PlaylistRef, addIfMissing = true) {
  const list = settings.value.music.playlists;
  const found = list.find(p => p.id === ref.id);
  if (found) {
    if (ref.name && found.name !== ref.name) found.name = ref.name;
  } else if (addIfMissing) {
    list.unshift(ref);
  }
}

async function load(id: string) {
  const token = ++loadToken;
  playlistView.loading = true;
  playlistView.error = '';
  try {
    const detail = await fetchPlaylist(id);
    if (token !== loadToken) return;
    playlistView.name = detail.name || playlistView.name;
    playlistView.cover = detail.cover;
    playlistView.total = detail.total;
    playlistView.tracks = detail.tracks;
    remember({ id, name: detail.name }, false);
  } catch (e) {
    if (token === loadToken) playlistView.error = (e as Error)?.message || '歌單載入失敗';
  } finally {
    if (token === loadToken) playlistView.loading = false;
  }
}

/** 打開存著的歌單；每次都重新抓，歌單內容會變 */
export function openPlaylist(ref: PlaylistRef) {
  playlistView.openId = ref.id;
  playlistView.name = ref.name;
  playlistView.cover = '';
  playlistView.total = 0;
  playlistView.tracks = [];
  void load(ref.id);
}

export function reloadPlaylist() {
  if (playlistView.openId) void load(playlistView.openId);
}

export function closePlaylist() {
  loadToken++;
  playlistView.openId = '';
  playlistView.loading = false;
  playlistView.error = '';
  playlistView.tracks = [];
}

export async function importPlaylist() {
  const input = playlistView.input.trim();
  if (!input || playlistView.importing) return;
  playlistView.importing = true;
  playlistView.importError = '';
  try {
    const id = await resolvePlaylistId(input);
    const detail = await fetchPlaylist(id);
    remember({ id, name: detail.name });
    playlistView.input = '';
    loadToken++;
    Object.assign(playlistView, {
      openId: id,
      name: detail.name,
      cover: detail.cover,
      total: detail.total,
      tracks: detail.tracks,
      loading: false,
      error: '',
    });
  } catch (e) {
    playlistView.importError = (e as Error)?.message || '導入失敗';
  } finally {
    playlistView.importing = false;
  }
}

export function removePlaylist(id: string) {
  const list = settings.value.music.playlists;
  const i = list.findIndex(p => p.id === id);
  if (i >= 0) list.splice(i, 1);
}
