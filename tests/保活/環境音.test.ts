/* eslint-disable import-x/no-nodejs-modules */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAmbientRetry, watchAmbientProgress } from '../../src/保活/ambient-retry.ts';

function createAudio() {
  return Object.assign(new EventTarget(), { currentTime: 3.9, paused: false }) as HTMLAudioElement;
}

test('環境音未暫停但進度確實停住才重載，正常循環和短暫緩衝不誤觸', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const audio = createAudio();
  const stalled = t.mock.fn();
  const monitor = watchAmbientProgress(audio, stalled);
  audio.dispatchEvent(new Event('waiting'));
  audio.currentTime = 0.1;
  audio.dispatchEvent(new Event('timeupdate'));
  t.mock.timers.tick(3000);
  assert.equal(stalled.mock.callCount(), 0);
  audio.dispatchEvent(new Event('waiting'));
  audio.currentTime = 0.3;
  audio.dispatchEvent(new Event('stalled'));
  audio.dispatchEvent(new Event('timeupdate'));
  t.mock.timers.tick(1999);
  assert.equal(stalled.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(stalled.mock.callCount(), 1);
  monitor.dispose();
});

test('背景沒收到播放事件時由心跳複查，進度有變、已暫停或已清理都不重載', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const audio = createAudio();
  const stalled = t.mock.fn();
  const monitor = watchAmbientProgress(audio, stalled);
  t.mock.timers.tick(15000);
  monitor.poll();
  audio.currentTime = 1;
  t.mock.timers.tick(2000);
  assert.equal(stalled.mock.callCount(), 0);
  t.mock.timers.tick(15000);
  monitor.poll();
  t.mock.timers.tick(2000);
  assert.equal(stalled.mock.callCount(), 1);
  audio.dispatchEvent(new Event('waiting'));
  Object.assign(audio, { paused: true });
  t.mock.timers.tick(2000);
  Object.assign(audio, { paused: false });
  audio.dispatchEvent(new Event('waiting'));
  monitor.dispose();
  audio.dispatchEvent(new Event('waiting'));
  t.mock.timers.tick(2000);
  assert.equal(stalled.mock.callCount(), 1);
});

test('連續被打斷時延長間隔，重複事件只排一次，穩定後恢復短等待', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const retry = t.mock.fn();
  const ambient = createAmbientRetry(retry);
  for (const delay of [1000, 5000, 15000, 15000]) {
    const before = retry.mock.callCount();
    ambient.schedule();
    ambient.schedule();
    assert.equal(ambient.pending, true);
    t.mock.timers.tick(delay - 1);
    assert.equal(retry.mock.callCount(), before);
    t.mock.timers.tick(1);
    assert.equal(retry.mock.callCount(), before + 1);
    assert.equal(ambient.pending, false);
  }
  t.mock.timers.tick(60000);
  ambient.schedule();
  t.mock.timers.tick(1000);
  assert.equal(retry.mock.callCount(), 5);
});

test('停止、換模式或內建播放器接手時取消重試，新一輪不沿用延長的等待', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const retry = t.mock.fn();
  const ambient = createAmbientRetry(retry);
  ambient.schedule();
  t.mock.timers.tick(1000);
  ambient.schedule();
  ambient.reset();
  t.mock.timers.tick(15000);
  assert.equal(ambient.pending, false);
  assert.equal(retry.mock.callCount(), 1);
  ambient.schedule();
  t.mock.timers.tick(1000);
  assert.equal(retry.mock.callCount(), 2);
});
