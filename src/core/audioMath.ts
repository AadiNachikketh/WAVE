import type {AudioMode, ExportConfig, WaveBandDefinition, WaveCategoryId} from '../types';

export const WAVE_BANDS: WaveBandDefinition[] = [
  {
    id: 'delta',
    name: 'Delta',
    minHz: 0.5,
    maxHz: 4.0,
    defaultHz: 2.0,
    summary: 'Slowest oscillation band (0.5–4 Hz)',
    typicalUse: 'Evening wind-down and quiet rest listening',
    accentHex: '#6366F1',
  },
  {
    id: 'theta',
    name: 'Theta',
    minHz: 4.0,
    maxHz: 8.0,
    defaultHz: 6.0,
    summary: 'Slow rhythmic modulation (4–8 Hz)',
    typicalUse: 'Reflective meditation and calm creative listening',
    accentHex: '#8B5CF6',
  },
  {
    id: 'alpha',
    name: 'Alpha',
    minHz: 8.0,
    maxHz: 13.0,
    defaultHz: 10.0,
    summary: 'Balanced mid-low beat rate (8–13 Hz)',
    typicalUse: 'Relaxed reading, light study, and calm work',
    accentHex: '#06B6D4',
  },
  {
    id: 'beta',
    name: 'Beta',
    minHz: 13.0,
    maxHz: 30.0,
    defaultHz: 18.0,
    summary: 'Brisk active modulation (13–30 Hz)',
    typicalUse: 'Structured study blocks and analytical work sessions',
    accentHex: '#3B82F6',
  },
  {
    id: 'gamma',
    name: 'Gamma',
    minHz: 30.0,
    maxHz: 100.0,
    defaultHz: 40.0,
    summary: 'High-frequency modulation (30–100 Hz)',
    typicalUse: 'Experimental high-rate acoustic listening',
    accentHex: '#A855F7',
  },
];

export const MIN_BEAT_HZ = 0.5;
export const MAX_BEAT_HZ = 100.0;
export const MIN_CARRIER_HZ = 60;
export const MAX_CARRIER_HZ = 1000;
export const MAX_EXPORT_DURATION_SECONDS = 900; // 15 minutes max to protect browser memory (~160MB at 48kHz stereo)
export const MAX_EXPORT_BYTES = 180 * 1024 * 1024; // 180 MB guardrail

export function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampBeatFrequency(hz: number): number {
  if (!Number.isFinite(hz)) return 10.0;
  return roundToTenth(Math.min(MAX_BEAT_HZ, Math.max(MIN_BEAT_HZ, hz)));
}

export function clampCarrierFrequency(hz: number): number {
  if (!Number.isFinite(hz)) return 200;
  return roundToTenth(Math.min(MAX_CARRIER_HZ, Math.max(MIN_CARRIER_HZ, hz)));
}

export function clampVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0.25;
  return Math.min(1, Math.max(0, Math.round(volume * 1000) / 1000));
}

export function clampStereoBalance(balance: number): number {
  if (!Number.isFinite(balance)) return 0;
  return Math.min(1, Math.max(-1, Math.round(balance * 100) / 100));
}

export function detectWaveCategory(beatHz: number): WaveCategoryId {
  if (beatHz < 4.0) return 'delta';
  if (beatHz < 8.0) return 'theta';
  if (beatHz < 13.0) return 'alpha';
  if (beatHz < 30.0) return 'beta';
  return 'gamma';
}

export function getWaveBandById(id: WaveCategoryId): WaveBandDefinition {
  return WAVE_BANDS.find((band) => band.id === id) ?? WAVE_BANDS[2];
}

export interface EarFrequencyBreakdown {
  leftHz: number;
  rightHz: number;
  beatHz: number;
  carrierHz: number;
  leftLabel: string;
  rightLabel: string;
  explanation: string;
}

/**
 * Computes exact left and right ear tone frequencies.
 * - Binaural: Left = carrier, Right = carrier + beat (e.g., 200 Hz L / 210 Hz R -> 10 Hz binaural beat)
 * - Monaural: Both ears receive the acoustic sum of carrier & carrier + beat
 * - Isochronic: Both ears receive carrier modulated in amplitude at beatHz
 */
export function computeEarFrequencies(
  carrierFrequency: number,
  beatFrequency: number,
  mode: AudioMode
): EarFrequencyBreakdown {
  const carrierHz = clampCarrierFrequency(carrierFrequency);
  const beatHz = clampBeatFrequency(beatFrequency);
  const upperHz = roundToTenth(carrierHz + beatHz);

  if (mode === 'binaural') {
    return {
      leftHz: carrierHz,
      rightHz: upperHz,
      beatHz,
      carrierHz,
      leftLabel: `${carrierHz.toFixed(1)} Hz`,
      rightLabel: `${upperHz.toFixed(1)} Hz`,
      explanation: `Left ear receives a pure ${carrierHz.toFixed(1)} Hz sine tone while the right ear receives ${upperHz.toFixed(1)} Hz, creating a ${beatHz.toFixed(1)} Hz binaural frequency difference with stereo headphones.`,
    };
  }

  if (mode === 'monaural') {
    return {
      leftHz: carrierHz,
      rightHz: upperHz,
      beatHz,
      carrierHz,
      leftLabel: `${carrierHz.toFixed(1)} + ${upperHz.toFixed(1)} Hz`,
      rightLabel: `${carrierHz.toFixed(1)} + ${upperHz.toFixed(1)} Hz`,
      explanation: `Both channels sum ${carrierHz.toFixed(1)} Hz and ${upperHz.toFixed(1)} Hz prior to playback, producing an audible ${beatHz.toFixed(1)} Hz acoustic beat even on speakers.`,
    };
  }

  return {
    leftHz: carrierHz,
    rightHz: carrierHz,
    beatHz,
    carrierHz,
    leftLabel: `${carrierHz.toFixed(1)} Hz @ ${beatHz.toFixed(1)} Hz pulse`,
    rightLabel: `${carrierHz.toFixed(1)} Hz @ ${beatHz.toFixed(1)} Hz pulse`,
    explanation: `A ${carrierHz.toFixed(1)} Hz audible carrier tone is smoothly amplitude-modulated at ${beatHz.toFixed(1)} pulses per second across both channels.`,
  };
}

/**
 * Computes stereo channel gain multipliers for balance in [-1, 1].
 * Center (0) returns { left: 1, right: 1 }.
 * Panning left (-1) returns { left: 1, right: 0 }.
 * Panning right (+1) returns { left: 0, right: 1 }.
 */
export function computeStereoGains(balance: number): {left: number; right: number} {
  const b = clampStereoBalance(balance);
  const left = b <= 0 ? 1 : Math.round((1 - b) * 1000) / 1000;
  const right = b >= 0 ? 1 : Math.round((1 + b) * 1000) / 1000;
  return {left, right};
}

export function estimateWavSizeBytes(
  durationSeconds: number,
  sampleRate: number,
  channels = 2,
  bitsPerSample = 16
): number {
  const safeDuration = Math.max(0, durationSeconds);
  const bytesPerSample = bitsPerSample / 8;
  return 44 + Math.ceil(safeDuration * sampleRate) * channels * bytesPerSample;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validateExportConfig(config: ExportConfig): {valid: boolean; error?: string} {
  if (!Number.isFinite(config.durationSeconds) || config.durationSeconds < 1) {
    return {valid: false, error: 'Duration must be at least 1 second.'};
  }
  if (config.durationSeconds > MAX_EXPORT_DURATION_SECONDS) {
    return {
      valid: false,
      error: `Maximum export duration is ${MAX_EXPORT_DURATION_SECONDS / 60} minutes to prevent browser memory exhaustion.`,
    };
  }
  const estimatedBytes = estimateWavSizeBytes(config.durationSeconds, config.sampleRate);
  if (estimatedBytes > MAX_EXPORT_BYTES) {
    return {
      valid: false,
      error: `Estimated file size (${formatBytes(estimatedBytes)}) exceeds the safe browser export limit (${formatBytes(MAX_EXPORT_BYTES)}).`,
    };
  }
  if (config.fadeInSeconds < 0 || config.fadeOutSeconds < 0) {
    return {valid: false, error: 'Fade durations cannot be negative.'};
  }
  if (config.fadeInSeconds + config.fadeOutSeconds > config.durationSeconds) {
    return {valid: false, error: 'Combined fade-in and fade-out cannot exceed total duration.'};
  }
  return {valid: true};
}

/**
 * Pure 16-bit PCM Stereo RIFF/WAVE binary encoder.
 * Works identically in browser and Node.js test environments.
 */
export function encodeStereoPcmToWav(
  leftChannel: Float32Array,
  rightChannel: Float32Array,
  sampleRate: number
): Uint8Array {
  const numFrames = Math.min(leftChannel.length, rightChannel.length);
  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF chunk descriptor
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');

  // fmt sub-chunk
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM audio format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, leftChannel[i]));
    const r = Math.max(-1, Math.min(1, rightChannel[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMinutesReadable(totalSeconds: number): string {
  const totalMins = Math.round(totalSeconds / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}
