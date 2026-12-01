import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import type {
  AmbientMix,
  AmbientSoundId,
  AppBackupData,
  AppRoute,
  AudioMode,
  AudioPreset,
  PlaybackStatus,
  SessionRecord,
  ThemeMode,
  TimerSettings,
  UserPreferences,
} from '../types';
import {
  clampBeatFrequency,
  clampCarrierFrequency,
  clampStereoBalance,
  clampVolume,
  detectWaveCategory,
} from '../core/audioMath';
import {BUILT_IN_PRESETS, createEmptyAmbientMix, DEFAULT_PREFERENCES} from '../core/presets';
import {sessionsToCsv, validateBackupPayload} from '../core/analytics';
import {audioEngine} from '../audio/audioEngine';
import {
  importBackupToDb,
  loadStudioData,
  putPreset,
  putSession,
  removePreset,
  removeSession,
  resetAllStudioData,
  savePreferences,
} from '../storage/db';

export type TimerPhase = 'focus' | 'break';

export interface FocusTimerState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  phase: TimerPhase;
  taskName: string;
  plannedSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  startedAt: string | null;
  pendingSessionId: string | null;
  lastCompletedSession: SessionRecord | null;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning';
}

interface StudioContextValue {
  isHydrated: boolean;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;

  // Audio playback state
  playbackStatus: PlaybackStatus;
  playbackElapsedSeconds: number;
  mode: AudioMode;
  beatFrequency: number;
  carrierFrequency: number;
  stereoBalance: number;
  masterVolume: number;
  fadeEnabled: boolean;
  activePresetId: string | null;
  ambientMix: AmbientMix;

  setMode: (mode: AudioMode) => void;
  setBeatFrequency: (hz: number) => void;
  setCarrierFrequency: (hz: number) => void;
  setStereoBalance: (balance: number) => void;
  setMasterVolume: (vol: number) => void;
  setFadeEnabled: (enabled: boolean) => void;
  setAmbientLevel: (soundId: AmbientSoundId, level: number) => void;
  clearAllAmbient: () => void;

  playAudio: () => Promise<void>;
  pauseAudio: () => void;
  resumeAudio: () => Promise<void>;
  stopAudio: () => void;

  // Presets
  presets: AudioPreset[];
  activePreset: AudioPreset | null;
  applyPreset: (preset: AudioPreset, autoPlay?: boolean) => Promise<void>;
  createPreset: (
    data: Omit<AudioPreset, 'id' | 'isBuiltIn' | 'createdAt' | 'updatedAt' | 'waveCategory'>
  ) => Promise<AudioPreset>;
  updatePreset: (preset: AudioPreset) => Promise<void>;
  duplicatePreset: (preset: AudioPreset) => Promise<AudioPreset>;
  deletePreset: (presetId: string) => Promise<void>;

  // Focus timer
  timer: FocusTimerState;
  setTaskName: (name: string) => void;
  setFocusDurationMinutes: (minutes: number) => void;
  startFocusTimer: (withAudio?: boolean) => Promise<void>;
  pauseFocusTimer: () => void;
  resumeFocusTimer: () => void;
  resetFocusTimer: () => void;
  finishFocusEarlyAndLog: () => Promise<SessionRecord | null>;
  startBreakTimer: () => void;
  dismissCompletedSessionModal: () => void;
  rateSession: (sessionId: string, rating: number | null) => Promise<void>;

  // Sessions & Preferences
  sessions: SessionRecord[];
  deleteSession: (sessionId: string) => Promise<void>;
  preferences: UserPreferences;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  toggleFavoriteSound: (soundId: AmbientSoundId) => void;
  updateTimerSettings: (patch: Partial<TimerSettings>) => void;
  updateAudioSafetySettings: (patch: {
    defaultVolume?: number;
    fadeInSeconds?: number;
    fadeOutSeconds?: number;
  }) => void;

  // Backup & Data management
  exportAllDataJson: () => void;
  exportSessionsCsv: () => void;
  importBackupJson: (jsonText: string) => Promise<{ok: boolean; message: string}>;
  resetAllData: () => Promise<void>;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const StudioProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [presets, setPresets] = useState<AudioPreset[]>(BUILT_IN_PRESETS);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);

  // Audio generator state
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('stopped');
  const [playbackElapsedSeconds, setPlaybackElapsedSeconds] = useState(0);
  const [mode, setModeState] = useState<AudioMode>('binaural');
  const [beatFrequency, setBeatFrequencyState] = useState(10.0);
  const [carrierFrequency, setCarrierFrequencyState] = useState(200.0);
  const [stereoBalance, setStereoBalanceState] = useState(0);
  const [masterVolume, setMasterVolumeState] = useState(DEFAULT_PREFERENCES.defaultVolume);
  const [fadeEnabled, setFadeEnabledState] = useState(true);
  const [activePresetId, setActivePresetId] = useState<string | null>('preset-calm-reading');
  const [ambientMix, setAmbientMix] = useState<AmbientMix>(createEmptyAmbientMix());

  // Focus timer state
  const [timer, setTimer] = useState<FocusTimerState>({
    status: 'idle',
    phase: 'focus',
    taskName: '',
    plannedSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    elapsedSeconds: 0,
    startedAt: null,
    pendingSessionId: null,
    lastCompletedSession: null,
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), {id, text, tone}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate from IndexedDB on initial load
  useEffect(() => {
    let mounted = true;
    loadStudioData()
      .then((data) => {
        if (!mounted) return;
        setPresets(data.presets);
        setSessions(data.sessions);
        setPreferences(data.preferences);

        const last = data.preferences.lastGeneratorState;
        setModeState(last.mode);
        setBeatFrequencyState(last.beatFrequency);
        setCarrierFrequencyState(last.carrierFrequency);
        setStereoBalanceState(last.stereoBalance);
        // Always start at safe comfortable default volume on fresh page load
        setMasterVolumeState(Math.min(0.4, data.preferences.defaultVolume));
        setFadeEnabledState(last.fadeEnabled);
        setActivePresetId(last.activePresetId);
        setAmbientMix(last.ambientMix);

        setTimer((prev) => ({
          ...prev,
          plannedSeconds: data.preferences.timerSettings.focusMinutes * 60,
          remainingSeconds: data.preferences.timerSettings.focusMinutes * 60,
        }));
        setIsHydrated(true);
      })
      .catch(() => {
        if (!mounted) return;
        setIsHydrated(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', preferences.theme === 'dark' ? '#060913' : '#F4F6FB');
    }
  }, [preferences.theme]);

  // Persist preference changes cleanly (debounced)
  const persistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistPrefs = useCallback(
    (nextPrefs: UserPreferences) => {
      if (!isHydrated) return;
      if (persistTimeoutRef.current) clearTimeout(persistTimeoutRef.current);
      persistTimeoutRef.current = setTimeout(() => {
        void savePreferences(nextPrefs);
      }, 220);
    },
    [isHydrated]
  );

  // Sync generator state into preferences whenever audio settings change
  useEffect(() => {
    if (!isHydrated) return;
    setPreferences((prev) => {
      const next: UserPreferences = {
        ...prev,
        lastGeneratorState: {
          mode,
          beatFrequency,
          carrierFrequency,
          stereoBalance,
          masterVolume,
          fadeEnabled,
          activePresetId,
          ambientMix,
        },
      };
      persistPrefs(next);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, beatFrequency, carrierFrequency, stereoBalance, masterVolume, fadeEnabled, activePresetId, ambientMix]);

  // Live audio parameter sync to Web Audio Engine
  useEffect(() => {
    if (playbackStatus === 'stopped') return;
    audioEngine.updateParameters({
      mode,
      beatFrequency,
      carrierFrequency,
      stereoBalance,
      masterVolume,
      fadeEnabled,
      fadeInSeconds: preferences.fadeInSeconds,
      fadeOutSeconds: preferences.fadeOutSeconds,
      ambientMix,
    });
  }, [
    playbackStatus,
    mode,
    beatFrequency,
    carrierFrequency,
    stereoBalance,
    masterVolume,
    fadeEnabled,
    preferences.fadeInSeconds,
    preferences.fadeOutSeconds,
    ambientMix,
  ]);

  // Playback elapsed clock
  useEffect(() => {
    if (playbackStatus !== 'playing') return;
    const interval = setInterval(() => {
      setPlaybackElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [playbackStatus]);

  // Refs for timer completion callback so interval always sees fresh audio/preset state
  const latestAudioRef = useRef({
    mode,
    beatFrequency,
    carrierFrequency,
    ambientMix,
    activePresetId,
    presets,
    preferences,
    playbackStatus,
  });
  latestAudioRef.current = {
    mode,
    beatFrequency,
    carrierFrequency,
    ambientMix,
    activePresetId,
    presets,
    preferences,
    playbackStatus,
  };

  const logSessionRecord = useCallback(
    async (
      durationSeconds: number,
      plannedSeconds: number,
      completed: boolean,
      taskName: string,
      startedAtIso: string | null
    ): Promise<SessionRecord> => {
      const snap = latestAudioRef.current;
      const matchedPreset = snap.presets.find((p) => p.id === snap.activePresetId);
      const activeAmbient = (Object.entries(snap.ambientMix) as Array<[AmbientSoundId, number]>)
        .filter(([, level]) => level > 0.01)
        .map(([id]) => id);

      const nowIso = new Date().toISOString();
      const record: SessionRecord = {
        id: `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        startedAt:
          startedAtIso ?? new Date(Date.now() - Math.max(1, durationSeconds) * 1000).toISOString(),
        completedAt: nowIso,
        durationSeconds: Math.max(1, durationSeconds),
        plannedDurationSeconds: plannedSeconds,
        completed,
        taskName: taskName.trim() || 'Focus Listening Session',
        presetId: matchedPreset?.id ?? null,
        presetName: matchedPreset?.name ?? 'Custom Frequency',
        mode: snap.mode,
        beatFrequency: snap.beatFrequency,
        carrierFrequency: snap.carrierFrequency,
        ambientSoundsUsed: activeAmbient,
        concentrationRating: null,
      };

      await putSession(record);
      setSessions((prev) => [record, ...prev]);
      return record;
    },
    []
  );

  // Focus countdown timer interval
  useEffect(() => {
    if (timer.status !== 'running') return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev.status !== 'running') return prev;
        if (prev.remainingSeconds <= 1) {
          // Trigger completion side effects asynchronously
          const snap = latestAudioRef.current;
          if (prev.phase === 'focus') {
            if (snap.preferences.timerSettings.autoFadeOut && snap.playbackStatus === 'playing') {
              audioEngine.stop(true, snap.preferences.timerSettings.fadeOutSeconds);
              setPlaybackStatus('stopped');
            }
            if (snap.preferences.timerSettings.playCompletionChime) {
              audioEngine.playCompletionChime();
            }
            void logSessionRecord(
              prev.plannedSeconds,
              prev.plannedSeconds,
              true,
              prev.taskName,
              prev.startedAt
            ).then((saved) => {
              setTimer((curr) => ({
                ...curr,
                status: 'completed',
                remainingSeconds: 0,
                elapsedSeconds: prev.plannedSeconds,
                pendingSessionId: saved.id,
                lastCompletedSession: saved,
              }));
              pushToast(
                'Focus session complete. Take a short break to rest your ears and eyes.',
                'success'
              );
            });

            return {
              ...prev,
              status: 'completed',
              remainingSeconds: 0,
              elapsedSeconds: prev.plannedSeconds,
            };
          } else {
            // Break finished
            if (snap.preferences.timerSettings.playCompletionChime) {
              audioEngine.playCompletionChime();
            }
            pushToast('Break complete. Ready for your next focus block when you are.', 'info');
            const nextFocusSec = snap.preferences.timerSettings.focusMinutes * 60;
            return {
              ...prev,
              status: 'idle',
              phase: 'focus',
              plannedSeconds: nextFocusSec,
              remainingSeconds: nextFocusSec,
              elapsedSeconds: 0,
              startedAt: null,
            };
          }
        }

        return {
          ...prev,
          remainingSeconds: prev.remainingSeconds - 1,
          elapsedSeconds: prev.elapsedSeconds + 1,
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [timer.status, logSessionRecord, pushToast]);

  // Audio controls
  const playAudio = useCallback(async () => {
    await audioEngine.play({
      mode,
      beatFrequency,
      carrierFrequency,
      stereoBalance,
      masterVolume,
      fadeEnabled,
      fadeInSeconds: preferences.fadeInSeconds,
      fadeOutSeconds: preferences.fadeOutSeconds,
      ambientMix,
    });
    setPlaybackStatus('playing');
  }, [
    mode,
    beatFrequency,
    carrierFrequency,
    stereoBalance,
    masterVolume,
    fadeEnabled,
    preferences.fadeInSeconds,
    preferences.fadeOutSeconds,
    ambientMix,
  ]);

  const pauseAudio = useCallback(() => {
    audioEngine.pause(fadeEnabled, preferences.fadeOutSeconds);
    setPlaybackStatus('paused');
  }, [fadeEnabled, preferences.fadeOutSeconds]);

  const resumeAudio = useCallback(async () => {
    await playAudio();
  }, [playAudio]);

  const stopAudio = useCallback(() => {
    audioEngine.stop(fadeEnabled, preferences.fadeOutSeconds);
    setPlaybackStatus('stopped');
    setPlaybackElapsedSeconds(0);
  }, [fadeEnabled, preferences.fadeOutSeconds]);

  // Audio setters
  const setMode = useCallback((next: AudioMode) => {
    setModeState(next);
    setActivePresetId(null);
  }, []);

  const setBeatFrequency = useCallback((hz: number) => {
    setBeatFrequencyState(clampBeatFrequency(hz));
    setActivePresetId(null);
  }, []);

  const setCarrierFrequency = useCallback((hz: number) => {
    setCarrierFrequencyState(clampCarrierFrequency(hz));
    setActivePresetId(null);
  }, []);

  const setStereoBalance = useCallback((bal: number) => {
    setStereoBalanceState(clampStereoBalance(bal));
  }, []);

  const setMasterVolume = useCallback((vol: number) => {
    setMasterVolumeState(clampVolume(vol));
  }, []);

  const setFadeEnabled = useCallback((enabled: boolean) => {
    setFadeEnabledState(enabled);
  }, []);

  const setAmbientLevel = useCallback((soundId: AmbientSoundId, level: number) => {
    setAmbientMix((prev) => ({
      ...prev,
      [soundId]: clampVolume(level),
    }));
  }, []);

  const clearAllAmbient = useCallback(() => {
    setAmbientMix(createEmptyAmbientMix());
  }, []);

  // Presets CRUD
  const activePreset = useMemo(
    () => presets.find((p) => p.id === activePresetId) ?? null,
    [presets, activePresetId]
  );

  const applyPreset = useCallback(
    async (preset: AudioPreset, autoPlay = false) => {
      const nextMix = createEmptyAmbientMix();
      for (const [k, v] of Object.entries(preset.ambientMix)) {
        if (typeof v === 'number') {
          nextMix[k as AmbientSoundId] = clampVolume(v);
        }
      }
      setModeState(preset.mode);
      setBeatFrequencyState(clampBeatFrequency(preset.beatFrequency));
      setCarrierFrequencyState(clampCarrierFrequency(preset.carrierFrequency));
      setStereoBalanceState(clampStereoBalance(preset.stereoBalance));
      setAmbientMix(nextMix);
      setActivePresetId(preset.id);

      if (autoPlay) {
        await audioEngine.play({
          mode: preset.mode,
          beatFrequency: clampBeatFrequency(preset.beatFrequency),
          carrierFrequency: clampCarrierFrequency(preset.carrierFrequency),
          stereoBalance: clampStereoBalance(preset.stereoBalance),
          masterVolume,
          fadeEnabled,
          fadeInSeconds: preferences.fadeInSeconds,
          fadeOutSeconds: preferences.fadeOutSeconds,
          ambientMix: nextMix,
        });
        setPlaybackStatus('playing');
      }
      pushToast(`Loaded preset "${preset.name}" (${preset.beatFrequency.toFixed(1)} Hz)`, 'info');
    },
    [masterVolume, fadeEnabled, preferences.fadeInSeconds, preferences.fadeOutSeconds, pushToast]
  );

  const createPreset = useCallback(
    async (
      data: Omit<AudioPreset, 'id' | 'isBuiltIn' | 'createdAt' | 'updatedAt' | 'waveCategory'>
    ): Promise<AudioPreset> => {
      const nowIso = new Date().toISOString();
      const beat = clampBeatFrequency(data.beatFrequency);
      const carrier = clampCarrierFrequency(data.carrierFrequency);
      const created: AudioPreset = {
        ...data,
        id: `preset-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        beatFrequency: beat,
        carrierFrequency: carrier,
        stereoBalance: clampStereoBalance(data.stereoBalance),
        waveCategory: detectWaveCategory(beat),
        isBuiltIn: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await putPreset(created);
      setPresets((prev) => [created, ...prev]);
      pushToast(`Saved preset "${created.name}"`, 'success');
      return created;
    },
    [pushToast]
  );

  const updatePreset = useCallback(
    async (preset: AudioPreset) => {
      const beat = clampBeatFrequency(preset.beatFrequency);
      const updated: AudioPreset = {
        ...preset,
        beatFrequency: beat,
        carrierFrequency: clampCarrierFrequency(preset.carrierFrequency),
        stereoBalance: clampStereoBalance(preset.stereoBalance),
        waveCategory: detectWaveCategory(beat),
        updatedAt: new Date().toISOString(),
      };
      await putPreset(updated);
      setPresets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      pushToast(`Updated preset "${updated.name}"`, 'success');
    },
    [pushToast]
  );

  const duplicatePreset = useCallback(
    async (preset: AudioPreset): Promise<AudioPreset> => {
      const nowIso = new Date().toISOString();
      const copy: AudioPreset = {
        ...preset,
        id: `preset-copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${preset.name} (Copy)`,
        isBuiltIn: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await putPreset(copy);
      setPresets((prev) => [copy, ...prev]);
      pushToast(`Duplicated "${preset.name}"`, 'info');
      return copy;
    },
    [pushToast]
  );

  const deletePreset = useCallback(
    async (presetId: string) => {
      await removePreset(presetId);
      setPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) setActivePresetId(null);
      pushToast('Preset deleted', 'info');
    },
    [activePresetId, pushToast]
  );

  // Focus timer controls
  const setTaskName = useCallback((taskName: string) => {
    setTimer((prev) => ({...prev, taskName}));
  }, []);

  const setFocusDurationMinutes = useCallback(
    (minutes: number) => {
      const clamped = Math.max(1, Math.min(120, Math.round(minutes)));
      setTimer((prev) => ({
        ...prev,
        phase: 'focus',
        status: 'idle',
        plannedSeconds: clamped * 60,
        remainingSeconds: clamped * 60,
        elapsedSeconds: 0,
        startedAt: null,
      }));
      setPreferences((prev) => {
        const next: UserPreferences = {
          ...prev,
          timerSettings: {...prev.timerSettings, focusMinutes: clamped},
        };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const startFocusTimer = useCallback(
    async (withAudio = true) => {
      if (withAudio && playbackStatus !== 'playing') {
        await playAudio();
      }
      setTimer((prev) => ({
        ...prev,
        status: 'running',
        phase: 'focus',
        remainingSeconds: prev.status === 'idle' || prev.status === 'completed' ? prev.plannedSeconds : prev.remainingSeconds,
        elapsedSeconds: prev.status === 'idle' || prev.status === 'completed' ? 0 : prev.elapsedSeconds,
        startedAt: prev.startedAt ?? new Date().toISOString(),
        lastCompletedSession: null,
        pendingSessionId: null,
      }));
    },
    [playbackStatus, playAudio]
  );

  const pauseFocusTimer = useCallback(() => {
    setTimer((prev) => (prev.status === 'running' ? {...prev, status: 'paused'} : prev));
  }, []);

  const resumeFocusTimer = useCallback(() => {
    setTimer((prev) => (prev.status === 'paused' ? {...prev, status: 'running'} : prev));
  }, []);

  const resetFocusTimer = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      phase: 'focus',
      remainingSeconds: prev.plannedSeconds,
      elapsedSeconds: 0,
      startedAt: null,
      lastCompletedSession: null,
      pendingSessionId: null,
    }));
  }, []);

  const finishFocusEarlyAndLog = useCallback(async (): Promise<SessionRecord | null> => {
    if (timer.phase !== 'focus') return null;
    const elapsed = Math.max(60, timer.elapsedSeconds);
    const saved = await logSessionRecord(
      elapsed,
      timer.plannedSeconds,
      timer.elapsedSeconds >= timer.plannedSeconds * 0.85,
      timer.taskName,
      timer.startedAt
    );
    if (preferences.timerSettings.autoFadeOut && playbackStatus === 'playing') {
      stopAudio();
    }
    setTimer((prev) => ({
      ...prev,
      status: 'completed',
      remainingSeconds: 0,
      pendingSessionId: saved.id,
      lastCompletedSession: saved,
    }));
    pushToast('Session logged to your history.', 'success');
    return saved;
  }, [timer, logSessionRecord, preferences.timerSettings.autoFadeOut, playbackStatus, stopAudio, pushToast]);

  const startBreakTimer = useCallback(() => {
    const breakSec = Math.max(1, preferences.timerSettings.breakMinutes) * 60;
    if (playbackStatus === 'playing') {
      pauseAudio();
    }
    setTimer((prev) => ({
      ...prev,
      status: 'running',
      phase: 'break',
      plannedSeconds: breakSec,
      remainingSeconds: breakSec,
      elapsedSeconds: 0,
      startedAt: new Date().toISOString(),
      lastCompletedSession: null,
      pendingSessionId: null,
    }));
    pushToast(`Started ${preferences.timerSettings.breakMinutes}-minute restorative break.`, 'info');
  }, [preferences.timerSettings.breakMinutes, playbackStatus, pauseAudio, pushToast]);

  const dismissCompletedSessionModal = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      status: 'idle',
      remainingSeconds: preferences.timerSettings.focusMinutes * 60,
      plannedSeconds: preferences.timerSettings.focusMinutes * 60,
      elapsedSeconds: 0,
      startedAt: null,
      lastCompletedSession: null,
      pendingSessionId: null,
    }));
  }, [preferences.timerSettings.focusMinutes]);

  const rateSession = useCallback(
    async (sessionId: string, rating: number | null) => {
      const target = sessions.find((s) => s.id === sessionId);
      if (!target) return;
      const updated: SessionRecord = {...target, concentrationRating: rating};
      await putSession(updated);
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
      setTimer((prev) =>
        prev.lastCompletedSession?.id === sessionId
          ? {...prev, lastCompletedSession: updated}
          : prev
      );
      if (rating !== null) {
        pushToast(`Saved self-reported rating (${rating}/5).`, 'success');
      }
    },
    [sessions, pushToast]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      await removeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      pushToast('Session removed from history.', 'info');
    },
    [pushToast]
  );

  // Preferences mutators
  const setTheme = useCallback(
    (theme: ThemeMode) => {
      setPreferences((prev) => {
        const next = {...prev, theme};
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const toggleTheme = useCallback(() => {
    setPreferences((prev) => {
      const next: UserPreferences = {...prev, theme: prev.theme === 'dark' ? 'light' : 'dark'};
      persistPrefs(next);
      return next;
    });
  }, [persistPrefs]);

  const toggleFavoriteSound = useCallback(
    (soundId: AmbientSoundId) => {
      setPreferences((prev) => {
        const exists = prev.favoriteSounds.includes(soundId);
        const favoriteSounds = exists
          ? prev.favoriteSounds.filter((id) => id !== soundId)
          : [...prev.favoriteSounds, soundId];
        const next = {...prev, favoriteSounds};
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const updateTimerSettings = useCallback(
    (patch: Partial<TimerSettings>) => {
      setPreferences((prev) => {
        const timerSettings = {...prev.timerSettings, ...patch};
        const next = {...prev, timerSettings};
        persistPrefs(next);
        return next;
      });
      if (typeof patch.focusMinutes === 'number' && timer.status === 'idle' && timer.phase === 'focus') {
        setTimer((prev) => ({
          ...prev,
          plannedSeconds: patch.focusMinutes! * 60,
          remainingSeconds: patch.focusMinutes! * 60,
        }));
      }
    },
    [persistPrefs, timer.status, timer.phase]
  );

  const updateAudioSafetySettings = useCallback(
    (patch: {defaultVolume?: number; fadeInSeconds?: number; fadeOutSeconds?: number}) => {
      setPreferences((prev) => {
        const next: UserPreferences = {
          ...prev,
          defaultVolume:
            patch.defaultVolume !== undefined ? clampVolume(patch.defaultVolume) : prev.defaultVolume,
          fadeInSeconds:
            patch.fadeInSeconds !== undefined
              ? Math.max(0, Math.min(10, patch.fadeInSeconds))
              : prev.fadeInSeconds,
          fadeOutSeconds:
            patch.fadeOutSeconds !== undefined
              ? Math.max(0, Math.min(10, patch.fadeOutSeconds))
              : prev.fadeOutSeconds,
        };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  // Backup & Data management
  const exportAllDataJson = useCallback(() => {
    const payload: AppBackupData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'NEUROWAVE',
      presets,
      sessions,
      preferences,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    triggerDownload(blob, `neurowave-backup-${new Date().toISOString().slice(0, 10)}.json`);
    pushToast('Exported complete JSON backup.', 'success');
  }, [presets, sessions, preferences, pushToast]);

  const exportSessionsCsv = useCallback(() => {
    const csv = sessionsToCsv(sessions);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    triggerDownload(blob, `neurowave-sessions-${new Date().toISOString().slice(0, 10)}.csv`);
    pushToast('Exported session history as CSV.', 'success');
  }, [sessions, pushToast]);

  const importBackupJson = useCallback(
    async (jsonText: string): Promise<{ok: boolean; message: string}> => {
      try {
        const parsed = JSON.parse(jsonText);
        const validation = validateBackupPayload(parsed);
        if (!validation.valid) {
          return {ok: false, message: validation.error};
        }
        const hydrated = await importBackupToDb(validation.data);
        setPresets(hydrated.presets);
        setSessions(hydrated.sessions);
        setPreferences(hydrated.preferences);
        pushToast('Backup imported and restored successfully.', 'success');
        return {ok: true, message: 'Backup restored successfully.'};
      } catch {
        return {ok: false, message: 'Invalid JSON file. Could not parse backup.'};
      }
    },
    [pushToast]
  );

  const resetAllData = useCallback(async () => {
    stopAudio();
    const fresh = await resetAllStudioData();
    setPresets(fresh.presets);
    setSessions(fresh.sessions);
    setPreferences(fresh.preferences);
    setModeState(fresh.preferences.lastGeneratorState.mode);
    setBeatFrequencyState(fresh.preferences.lastGeneratorState.beatFrequency);
    setCarrierFrequencyState(fresh.preferences.lastGeneratorState.carrierFrequency);
    setStereoBalanceState(0);
    setMasterVolumeState(fresh.preferences.defaultVolume);
    setAmbientMix(createEmptyAmbientMix());
    setActivePresetId('preset-calm-reading');
    resetFocusTimer();
    pushToast('All application data has been reset to defaults.', 'warning');
  }, [stopAudio, resetFocusTimer, pushToast]);

  const value = useMemo<StudioContextValue>(
    () => ({
      isHydrated,
      route,
      setRoute,
      sidebarCollapsed,
      setSidebarCollapsed,
      mobileNavOpen,
      setMobileNavOpen,
      playbackStatus,
      playbackElapsedSeconds,
      mode,
      beatFrequency,
      carrierFrequency,
      stereoBalance,
      masterVolume,
      fadeEnabled,
      activePresetId,
      ambientMix,
      setMode,
      setBeatFrequency,
      setCarrierFrequency,
      setStereoBalance,
      setMasterVolume,
      setFadeEnabled,
      setAmbientLevel,
      clearAllAmbient,
      playAudio,
      pauseAudio,
      resumeAudio,
      stopAudio,
      presets,
      activePreset,
      applyPreset,
      createPreset,
      updatePreset,
      duplicatePreset,
      deletePreset,
      timer,
      setTaskName,
      setFocusDurationMinutes,
      startFocusTimer,
      pauseFocusTimer,
      resumeFocusTimer,
      resetFocusTimer,
      finishFocusEarlyAndLog,
      startBreakTimer,
      dismissCompletedSessionModal,
      rateSession,
      sessions,
      deleteSession,
      preferences,
      setTheme,
      toggleTheme,
      toggleFavoriteSound,
      updateTimerSettings,
      updateAudioSafetySettings,
      exportAllDataJson,
      exportSessionsCsv,
      importBackupJson,
      resetAllData,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      isHydrated,
      route,
      sidebarCollapsed,
      mobileNavOpen,
      playbackStatus,
      playbackElapsedSeconds,
      mode,
      beatFrequency,
      carrierFrequency,
      stereoBalance,
      masterVolume,
      fadeEnabled,
      activePresetId,
      ambientMix,
      setMode,
      setBeatFrequency,
      setCarrierFrequency,
      setStereoBalance,
      setMasterVolume,
      setFadeEnabled,
      setAmbientLevel,
      clearAllAmbient,
      playAudio,
      pauseAudio,
      resumeAudio,
      stopAudio,
      presets,
      activePreset,
      applyPreset,
      createPreset,
      updatePreset,
      duplicatePreset,
      deletePreset,
      timer,
      setTaskName,
      setFocusDurationMinutes,
      startFocusTimer,
      pauseFocusTimer,
      resumeFocusTimer,
      resetFocusTimer,
      finishFocusEarlyAndLog,
      startBreakTimer,
      dismissCompletedSessionModal,
      rateSession,
      sessions,
      deleteSession,
      preferences,
      setTheme,
      toggleTheme,
      toggleFavoriteSound,
      updateTimerSettings,
      updateAudioSafetySettings,
      exportAllDataJson,
      exportSessionsCsv,
      importBackupJson,
      resetAllData,
      toasts,
      pushToast,
      dismissToast,
    ]
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
