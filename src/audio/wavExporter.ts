import type {AmbientSoundId, ExportConfig, ExportProgress} from '../types';
import {
  clampStereoBalance,
  clampVolume,
  computeEarFrequencies,
  computeStereoGains,
  encodeStereoPcmToWav,
  validateExportConfig,
} from '../core/audioMath';
import {createAmbientSoundGraph} from './ambientSynth';

export async function renderAudioExportToWav(
  config: ExportConfig,
  onProgress?: (progress: ExportProgress) => void
): Promise<Blob> {
  const validation = validateExportConfig(config);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  onProgress?.({
    stage: 'rendering',
    percent: 12,
    message: 'Initializing OfflineAudioContext graph…',
  });

  const totalFrames = Math.ceil(config.durationSeconds * config.sampleRate);
  const offlineCtx = new OfflineAudioContext(2, totalFrames, config.sampleRate);

  // Master output bus with smooth fade-in / fade-out and anti-clipping compressor
  const masterGain = offlineCtx.createGain();
  const targetVol = clampVolume(config.volume);

  if (config.fadeInSeconds > 0) {
    masterGain.gain.setValueAtTime(0.0001, 0);
    masterGain.gain.linearRampToValueAtTime(targetVol, config.fadeInSeconds);
  } else {
    masterGain.gain.setValueAtTime(targetVol, 0);
  }

  if (config.fadeOutSeconds > 0) {
    const fadeOutStart = Math.max(config.fadeInSeconds, config.durationSeconds - config.fadeOutSeconds);
    masterGain.gain.setValueAtTime(targetVol, fadeOutStart);
    masterGain.gain.linearRampToValueAtTime(0.0001, config.durationSeconds);
  }

  const limiter = offlineCtx.createDynamicsCompressor();
  limiter.threshold.setValueAtTime(-3, 0);
  limiter.ratio.setValueAtTime(12, 0);
  limiter.attack.setValueAtTime(0.003, 0);
  limiter.release.setValueAtTime(0.15, 0);

  const toneBus = offlineCtx.createGain();
  toneBus.gain.setValueAtTime(0.65, 0);

  const ambientBus = offlineCtx.createGain();
  ambientBus.gain.setValueAtTime(0.85, 0);

  toneBus.connect(masterGain);
  ambientBus.connect(masterGain);
  masterGain.connect(limiter);
  limiter.connect(offlineCtx.destination);

  // Build selected tone topology
  const {leftHz, rightHz, beatHz, carrierHz} = computeEarFrequencies(
    config.carrierFrequency,
    config.beatFrequency,
    config.mode
  );
  const {left: leftBal, right: rightBal} = computeStereoGains(config.stereoBalance);

  if (config.mode === 'binaural') {
    const leftOsc = offlineCtx.createOscillator();
    leftOsc.type = 'sine';
    leftOsc.frequency.setValueAtTime(leftHz, 0);

    const rightOsc = offlineCtx.createOscillator();
    rightOsc.type = 'sine';
    rightOsc.frequency.setValueAtTime(rightHz, 0);

    const leftGain = offlineCtx.createGain();
    leftGain.gain.setValueAtTime(0.45 * leftBal, 0);
    const rightGain = offlineCtx.createGain();
    rightGain.gain.setValueAtTime(0.45 * rightBal, 0);

    const merger = offlineCtx.createChannelMerger(2);
    leftOsc.connect(leftGain);
    leftGain.connect(merger, 0, 0);
    rightOsc.connect(rightGain);
    rightGain.connect(merger, 0, 1);
    merger.connect(toneBus);

    leftOsc.start(0);
    rightOsc.start(0);
    leftOsc.stop(config.durationSeconds);
    rightOsc.stop(config.durationSeconds);
  } else if (config.mode === 'monaural') {
    const oscA = offlineCtx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(leftHz, 0);

    const oscB = offlineCtx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(rightHz, 0);

    const sumGain = offlineCtx.createGain();
    sumGain.gain.setValueAtTime(0.26, 0);
    const panner = offlineCtx.createStereoPanner();
    panner.pan.setValueAtTime(clampStereoBalance(config.stereoBalance), 0);

    oscA.connect(sumGain);
    oscB.connect(sumGain);
    sumGain.connect(panner);
    panner.connect(toneBus);

    oscA.start(0);
    oscB.start(0);
    oscA.stop(config.durationSeconds);
    oscB.stop(config.durationSeconds);
  } else {
    const carrier = offlineCtx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierHz, 0);

    const modGain = offlineCtx.createGain();
    modGain.gain.setValueAtTime(0.25, 0);

    const lfo = offlineCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(beatHz, 0);

    const shaper = offlineCtx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1;
      curve[i] = Math.tanh(x * 3.5) * 0.23;
    }
    shaper.curve = curve;

    const panner = offlineCtx.createStereoPanner();
    panner.pan.setValueAtTime(clampStereoBalance(config.stereoBalance), 0);

    lfo.connect(shaper);
    shaper.connect(modGain.gain);
    carrier.connect(modGain);
    modGain.connect(panner);
    panner.connect(toneBus);

    carrier.start(0);
    lfo.start(0);
    carrier.stop(config.durationSeconds);
    lfo.stop(config.durationSeconds);
  }

  // Attach any selected ambient sounds
  const ambientEntries = Object.entries(config.ambientMix) as Array<[AmbientSoundId, number]>;
  for (const [soundId, level] of ambientEntries) {
    if (level && level > 0.001) {
      createAmbientSoundGraph(offlineCtx, soundId, ambientBus, clampVolume(level) * 0.55, 0);
    }
  }

  onProgress?.({
    stage: 'rendering',
    percent: 40,
    message: `Rendering ${config.durationSeconds}s at ${(config.sampleRate / 1000).toFixed(1)} kHz…`,
  });

  // Yield briefly so UI renders progress cleanly before synchronous heavy DSP begins
  await new Promise((resolve) => setTimeout(resolve, 40));

  const renderedBuffer = await offlineCtx.startRendering();

  onProgress?.({
    stage: 'encoding',
    percent: 82,
    message: 'Encoding 16-bit stereo PCM WAV…',
  });

  await new Promise((resolve) => setTimeout(resolve, 25));

  const left = renderedBuffer.getChannelData(0);
  const right =
    renderedBuffer.numberOfChannels > 1 ? renderedBuffer.getChannelData(1) : left;

  const wavBytes = encodeStereoPcmToWav(left, right, config.sampleRate);
  const blob = new Blob([wavBytes.buffer as ArrayBuffer], {type: 'audio/wav'});

  onProgress?.({
    stage: 'done',
    percent: 100,
    message: 'WAV file ready for download.',
  });

  return blob;
}
