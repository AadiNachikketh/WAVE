import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampBeatFrequency,
  clampCarrierFrequency,
  computeEarFrequencies,
  computeStereoGains,
  detectWaveCategory,
  encodeStereoPcmToWav,
  estimateWavSizeBytes,
  formatDuration,
  validateExportConfig,
} from './audioMath';

test('computeEarFrequencies separates binaural left and right ears accurately', () => {
  const res = computeEarFrequencies(200, 10, 'binaural');
  assert.equal(res.leftHz, 200);
  assert.equal(res.rightHz, 210);
  assert.equal(res.beatHz, 10);
  assert.equal(res.leftLabel, '200.0 Hz');
  assert.equal(res.rightLabel, '210.0 Hz');
});

test('computeEarFrequencies preserves 0.1 Hz beat increments', () => {
  const res = computeEarFrequencies(215.5, 10.4, 'binaural');
  assert.equal(res.leftHz, 215.5);
  assert.equal(res.rightHz, 225.9);
  assert.equal(res.beatHz, 10.4);
});

test('detectWaveCategory maps all five brainwave bands accurately', () => {
  assert.equal(detectWaveCategory(2.0), 'delta');
  assert.equal(detectWaveCategory(6.0), 'theta');
  assert.equal(detectWaveCategory(10.0), 'alpha');
  assert.equal(detectWaveCategory(18.0), 'beta');
  assert.equal(detectWaveCategory(40.0), 'gamma');
});

test('clamp functions enforce safe frequency bounds', () => {
  assert.equal(clampBeatFrequency(0.1), 0.5);
  assert.equal(clampBeatFrequency(150), 100);
  assert.equal(clampCarrierFrequency(20), 60);
  assert.equal(clampCarrierFrequency(2500), 1000);
});

test('computeStereoGains balances left, center, and right accurately', () => {
  assert.deepEqual(computeStereoGains(0), {left: 1, right: 1});
  assert.deepEqual(computeStereoGains(-1), {left: 1, right: 0});
  assert.deepEqual(computeStereoGains(1), {left: 0, right: 1});
  assert.deepEqual(computeStereoGains(-0.5), {left: 1, right: 0.5});
});

test('encodeStereoPcmToWav produces valid RIFF WAVE header and exact PCM byte size', () => {
  const sampleRate = 44100;
  const frames = 100;
  const left = new Float32Array(frames).fill(0.5);
  const right = new Float32Array(frames).fill(-0.5);
  const wav = encodeStereoPcmToWav(left, right, sampleRate);

  assert.equal(wav.byteLength, 44 + frames * 4);
  const header = String.fromCharCode(...wav.slice(0, 4));
  const waveTag = String.fromCharCode(...wav.slice(8, 12));
  const dataTag = String.fromCharCode(...wav.slice(36, 40));
  assert.equal(header, 'RIFF');
  assert.equal(waveTag, 'WAVE');
  assert.equal(dataTag, 'data');

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint16(20, true), 1); // PCM format
  assert.equal(view.getUint16(22, true), 2); // Stereo
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint16(34, true), 16); // 16-bit
});

test('validateExportConfig rejects oversized durations and invalid fades', () => {
  const valid = validateExportConfig({
    beatFrequency: 10,
    carrierFrequency: 200,
    mode: 'binaural',
    durationSeconds: 60,
    volume: 0.5,
    stereoBalance: 0,
    ambientMix: {},
    fadeInSeconds: 2,
    fadeOutSeconds: 2,
    sampleRate: 44100,
  });
  assert.equal(valid.valid, true);

  const tooLong = validateExportConfig({
    beatFrequency: 10,
    carrierFrequency: 200,
    mode: 'binaural',
    durationSeconds: 3600,
    volume: 0.5,
    stereoBalance: 0,
    ambientMix: {},
    fadeInSeconds: 2,
    fadeOutSeconds: 2,
    sampleRate: 48000,
  });
  assert.equal(tooLong.valid, false);

  const badFade = validateExportConfig({
    beatFrequency: 10,
    carrierFrequency: 200,
    mode: 'binaural',
    durationSeconds: 5,
    volume: 0.5,
    stereoBalance: 0,
    ambientMix: {},
    fadeInSeconds: 4,
    fadeOutSeconds: 4,
    sampleRate: 44100,
  });
  assert.equal(badFade.valid, false);
});

test('estimateWavSizeBytes and formatDuration calculate accurately', () => {
  assert.equal(estimateWavSizeBytes(1, 44100, 2, 16), 44 + 44100 * 4);
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatDuration(3665), '1:01:05');
});
