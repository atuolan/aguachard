/* eslint-disable import-x/no-nodejs-modules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createPipStatusSource } from '../../src/保活/pip-status.ts';

function makeWindow() {
  const labels: string[] = [];
  const video = {
    kind: 'video',
    stopped: false,
    stop() {
      this.stopped = true;
    },
  };
  const canvas = {
    getContext: () => ({
      fillRect() {},
      fillText(text: string) {
        labels.push(text);
      },
    }),
    captureStream: () => ({ getTracks: () => [video] }),
  };
  const win = { document: { createElement: () => canvas } } as unknown as Window;
  return { win, labels, video };
}

test('鴻蒙子母畫面不需要 Web Audio，仍能更新生成狀態並釋放影像軌', () => {
  const { win, labels, video } = makeWindow();
  const pip = createPipStatusSource(win, false);
  assert.ok(pip);
  try {
    pip.resumeAudio();
    pip.setStatus('generating', '測試');
    assert.deepEqual(labels.slice(-2), ['正在生成中…', '測試']);
    assert.deepEqual(
      pip.stream.getTracks().map(track => track.kind),
      ['video'],
    );
  } finally {
    pip.dispose();
  }
  assert.ok(video.stopped);
});

test('有 AudioContext 也不建立靜音振盪器，其他平台仍保留原本的音軌需求', () => {
  const { win } = makeWindow();
  assert.equal(createPipStatusSource(win), null);
  let created = 0;
  Object.assign(win, {
    AudioContext: class {
      constructor() {
        created++;
      }
    },
  });
  const pip = createPipStatusSource(win, false);
  pip?.dispose();
  assert.ok(pip);
  assert.equal(created, 0);
});
