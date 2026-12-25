// 有些播放器卡住時仍回報 paused=false。等兩秒再比對，排除短暫緩衝、循環換頭和漏發事件。
export function watchAmbientProgress(audio: HTMLAudioElement, onStall: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let position = audio.currentTime;
  let movedAt = Date.now();

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }
  function recordProgress() {
    if (position === audio.currentTime) return;
    position = audio.currentTime;
    movedAt = Date.now();
    cancel();
  }
  function check() {
    // 兩次 waiting 之間可能已前進，卻還沒有 timeupdate。以最新停住的位置重新計時。
    recordProgress();
    if (timer !== undefined || audio.paused) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!audio.paused && position === audio.currentTime) onStall();
    }, 2000);
  }

  audio.addEventListener('timeupdate', recordProgress);
  audio.addEventListener('waiting', check);
  audio.addEventListener('stalled', check);
  audio.addEventListener('pause', cancel);
  return {
    // 連等待事件都沒送出時，由既有心跳檢查。播放進度正常時不另開計時器。
    poll() {
      if (Date.now() - movedAt >= 8000) check();
    },
    dispose() {
      cancel();
      audio.removeEventListener('timeupdate', recordProgress);
      audio.removeEventListener('waiting', check);
      audio.removeEventListener('stalled', check);
      audio.removeEventListener('pause', cancel);
    },
  };
}

// 鴻蒙連續打斷時，避免每半秒重搶一次音訊焦點。穩定一分鐘後再從短等待開始。
export function createAmbientRetry(retry: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastAttempt = -Infinity;
  let delay = 0;

  return {
    get pending() {
      return timer !== undefined;
    },
    schedule() {
      if (timer !== undefined) return;
      if (Date.now() - lastAttempt >= 60_000) delay = 0;
      delay = delay === 0 ? 1000 : Math.min(delay * 5, 15_000);
      timer = setTimeout(() => {
        timer = undefined;
        lastAttempt = Date.now();
        retry();
      }, delay);
    },
    reset() {
      clearTimeout(timer);
      timer = undefined;
      delay = 0;
    },
  };
}
