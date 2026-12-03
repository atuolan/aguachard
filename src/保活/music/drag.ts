import { onMounted, onUnmounted, reactive } from 'vue';

// 腳本跑在 iframe 裡，畫面大小要看酒館主頁
export function useParentViewport() {
  const pw = window.parent;
  const vp = reactive({ w: pw.innerWidth, h: pw.innerHeight });
  const onResize = () => {
    vp.w = pw.innerWidth;
    vp.h = pw.innerHeight;
  };
  onMounted(() => pw.addEventListener('resize', onResize));
  onUnmounted(() => pw.removeEventListener('resize', onResize));
  return vp;
}

export function clampPos(x: number, y: number, w: number, h: number, vw: number, vh: number, margin = 8) {
  return {
    x: Math.round(Math.min(Math.max(margin, x), Math.max(margin, vw - w - margin))),
    y: Math.round(Math.min(Math.max(margin, y), Math.max(margin, vh - h - margin))),
  };
}

interface DragOptions {
  getPos: () => { x: number; y: number };
  setPos: (x: number, y: number) => void;
  /** 沒拖動就放開＝點擊 */
  onTap?: () => void;
  onDragEnd?: () => void;
}

// 用 pointer capture 拖動；按在按鈕、輸入框上不起拖
export function useDrag(opts: DragOptions) {
  let start: { id: number; px: number; py: number; x: number; y: number } | null = null;
  let moved = false;
  const THRESHOLD = 5;

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    if ((e.target as Element | null)?.closest?.('button, input, a, [data-no-drag]')) return;
    const { x, y } = opts.getPos();
    start = { id: e.pointerId, px: e.clientX, py: e.clientY, x, y };
    moved = false;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.px;
    const dy = e.clientY - start.py;
    if (!moved && Math.hypot(dx, dy) < THRESHOLD) return;
    moved = true;
    e.preventDefault();
    opts.setPos(start.x + dx, start.y + dy);
  }
  function onPointerUp(e: PointerEvent) {
    if (!start || e.pointerId !== start.id) return;
    start = null;
    if (moved) opts.onDragEnd?.();
    else opts.onTap?.();
  }
  function onPointerCancel() {
    if (start && moved) opts.onDragEnd?.();
    start = null;
  }
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
