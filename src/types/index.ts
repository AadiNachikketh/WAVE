export type AudioMode = 'binaural' | 'monaural' | 'isochronic';

export type WaveCategoryId = 'delta' | 'theta' | 'alpha' | 'beta' | 'gamma';

export type AmbientSoundId =
  | 'rain'
  | 'thunderstorm'
  | 'ocean-waves'
  | 'forest'
  | 'flowing-river'
  | 'fireplace'
  | 'wind'
  | 'white-noise'
  | 'pink-noise'
  | 'brown-noise'
  | 'fan'
  | 'night-ambience';

export type AppRoute =
  | 'dashboard'
  | 'generator'
  | 'ambient'
  | 'focus'
  | 'presets'
  | 'history'
  | 'analytics'
  | 'export'
  | 'learn'
  | 'settings';

export type PlaybackStatus = 'stopped' | 'playing' | 'paused';

export type ThemeMode = 'dark' | 'light';

export interface WaveBandDefinition {
  id: WaveCategoryId;
  name: string;
  minHz: number;
  maxHz: number;
  defaultHz: number;
  summary: string;
  typicalUse: string;
  accentHex: string;
}

export interface AmbientSoundDefinition {
  id: AmbientSoundId;
  name: string;
  category: 'Weather & Water' | 'Nature & Warmth' | 'Noise & Acoustics';
  description: string;
  synthesisType: string;
}

export type AmbientMix = Record<AmbientSoundId, number>;

export interface AudioPreset {
  id: string;
  name: string;
  description: string;
  waveCategory: WaveCategoryId;
  beatFrequency: number;
  carrierFrequency: number;
  mode: AudioMode;
  stereoBalance: number;
  ambientMix: Partial<AmbientMix>;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  plannedDurationSeconds: number;
  completed: boolean;
  taskName: string;
  presetId: string | null;
  presetName: string;
  mode: AudioMode;
  beatFrequency: number;
  carrierFrequency: number;
  ambientSoundsUsed: AmbientSoundId[];
  concentrationRating: number | null; // 1–5 optional self-reported rating
  notes?: string;
}

export interface TimerSettings {
  focusMinutes: number;
  breakMinutes: number;
  autoFadeOut: boolean;
  fadeOutSeconds: number;
  playCompletionChime: boolean;
}

export interface UserPreferences {
  theme: ThemeMode;
  defaultVolume: number; // 0 to 1, defaults to safe low level (0.28)
  fadeInSeconds: number;
  fadeOutSeconds: number;
  favoriteSounds: AmbientSoundId[];
  timerSettings: TimerSettings;
  lastGeneratorState: {
    mode: AudioMode;
    beatFrequency: number;
    carrierFrequency: number;
    stereoBalance: number;
    masterVolume: number;
    fadeEnabled: boolean;
    activePresetId: string | null;
    ambientMix: AmbientMix;
  };
  seeded: boolean;
}

export interface ExportConfig {
  beatFrequency: number;
  carrierFrequency: number;
  mode: AudioMode;
  durationSeconds: number;
  volume: number;
  stereoBalance: number;
  ambientMix: Partial<AmbientMix>;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  sampleRate: 44100 | 48000;
}

export interface ExportProgress {
  stage: 'idle' | 'rendering' | 'encoding' | 'done' | 'error';
  percent: number;
  message: string;
}

export interface AppBackupData {
  version: 1;
  exportedAt: string;
  app: 'NEUROWAVE';
  presets: AudioPreset[];
  sessions: SessionRecord[];
  preferences: UserPreferences;
}
