import React, {useState} from 'react';
import {
  CheckCircle2,
  Coffee,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Star,
  Volume2,
} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatDuration} from '../core/audioMath';

const TIMER_PRESETS = [10, 15, 25, 45, 60, 90];

export const FocusStudioPage: React.FC = () => {
  const {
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
    preferences,
    updateTimerSettings,
    presets,
    activePreset,
    applyPreset,
    playbackStatus,
    playAudio,
    pauseAudio,
    stopAudio,
    beatFrequency,
    mode,
  } = useStudio();

  const [fullScreenMode, setFullScreenMode] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(String(preferences.timerSettings.focusMinutes));
  const [pairAudioOnStart, setPairAudioOnStart] = useState(true);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);

  const progress =
    timer.plannedSeconds > 0
      ? Math.min(1, Math.max(0, (timer.plannedSeconds - timer.remainingSeconds) / timer.plannedSeconds))
      : 0;

  const ringRadius = 114;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference * (1 - progress);

  const isLongBlock = preferences.timerSettings.focusMinutes >= 60;

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customMinutes, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 120) {
      setFocusDurationMinutes(parsed);
    }
  };

  const handlePrimaryTimerAction = () => {
    if (timer.status === 'running') {
      pauseFocusTimer();
    } else if (timer.status === 'paused') {
      resumeFocusTimer();
    } else {
      void startFocusTimer(pairAudioOnStart);
    }
  };

  const handleSaveRatingAndClose = async (startBreakAfter: boolean) => {
    if (timer.lastCompletedSession && selectedRating !== null) {
      await rateSession(timer.lastCompletedSession.id, selectedRating);
    }
    setSelectedRating(null);
    if (startBreakAfter) {
      startBreakTimer();
    } else {
      dismissCompletedSessionModal();
    }
  };

  // Distraction-Free Full-Screen Focus Overlay
  if (fullScreenMode) {
    return (
      <div
        data-testid="fullscreen-focus-overlay"
        className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#060913] text-slate-100 p-6 sm:p-10"
      >
        <div className="flex w-full max-w-3xl items-center justify-between">
          <div className="text-xs font-mono-tabular text-slate-400">
            {timer.phase === 'focus' ? 'Focus Mode' : 'Restorative Break'} ·{' '}
            {activePreset ? activePreset.name : `${beatFrequency.toFixed(1)} Hz ${mode}`}
          </div>
          <button
            type="button"
            onClick={() => setFullScreenMode(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Exit Full Screen
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          <p className="text-lg font-medium text-slate-300 mb-6">
            {timer.taskName.trim() || 'Distraction-Free Focus Session'}
          </p>

          <div className="relative flex items-center justify-center">
            <svg width="280" height="280" viewBox="0 0 260 260" className="-rotate-90">
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="8"
              />
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                stroke={timer.phase === 'focus' ? '#8B5CF6' : '#06B6D4'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-bold font-mono-tabular tracking-tight text-white">
                {formatDuration(timer.remainingSeconds)}
              </span>
              <span className="mt-2 text-xs text-slate-400 capitalize">
                {timer.phase === 'focus' ? 'Focus Block' : 'Break Time'}
              </span>
            </div>
          </div>

          <div className="mt-8 flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrimaryTimerAction}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
            >
              {timer.status === 'running' ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  {timer.status === 'paused' ? 'Resume' : 'Start Focus'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={playbackStatus === 'playing' ? pauseAudio : () => void playAudio()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors"
            >
              <Volume2 className="h-4 w-4 text-cyan-400" />
              {playbackStatus === 'playing' ? 'Pause Audio' : 'Play Audio'}
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Remember to step away and rest your ears during breaks.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Focus &amp; Study Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Structure distraction-free work intervals with optional calibrated audio, smooth auto fade-out, and balanced break reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFullScreenMode(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Maximize2 className="h-3.5 w-3.5 text-violet-600 dark:text-cyan-400" />
          Full-Screen Focus
        </button>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Progress Ring & Timer Controls */}
        <section className="studio-panel rounded-xl p-6 lg:col-span-7 flex flex-col items-center justify-between">
          {/* Task Input */}
          <div className="w-full max-w-md">
            <label
              htmlFor="focus-task-name"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Session Task Name
            </label>
            <input
              id="focus-task-name"
              type="text"
              value={timer.taskName}
              onChange={(e) => setTaskName(e.target.value)}
              placeholder="What are you studying or working on?"
              className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {/* Progress Ring */}
          <div className="relative my-8 flex items-center justify-center">
            <svg width="260" height="260" viewBox="0 0 260 260" className="-rotate-90">
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                className="stroke-slate-200 dark:stroke-white/[0.08]"
                strokeWidth="10"
              />
              <circle
                cx="130"
                cy="130"
                r={ringRadius}
                fill="none"
                stroke={timer.phase === 'focus' ? '#8B5CF6' : '#06B6D4'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                data-testid="focus-timer-display"
                className="text-4xl sm:text-5xl font-bold font-mono-tabular tracking-tight text-slate-900 dark:text-white"
              >
                {formatDuration(timer.remainingSeconds)}
              </span>
              <span className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {timer.phase === 'focus'
                  ? timer.status === 'running'
                    ? 'Focus in progress'
                    : timer.status === 'paused'
                      ? 'Paused'
                      : 'Ready to focus'
                  : 'Restorative Break'}
              </span>
              <span className="mt-1 text-[11px] font-mono-tabular text-slate-400">
                {Math.round(progress * 100)}% complete
              </span>
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handlePrimaryTimerAction}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
            >
              {timer.status === 'running' ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pause Timer
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  {timer.status === 'paused' ? 'Resume Timer' : 'Start Focus'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={resetFocusTimer}
              disabled={timer.status === 'idle'}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>

            {(timer.status === 'running' || timer.status === 'paused') &&
              timer.phase === 'focus' && (
                <button
                  type="button"
                  onClick={() => void finishFocusEarlyAndLog()}
                  className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/50 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Finish &amp; Log
                </button>
              )}

            {timer.phase === 'focus' && timer.status === 'idle' && (
              <button
                type="button"
                onClick={startBreakTimer}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                <Coffee className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                Take {preferences.timerSettings.breakMinutes}m Break
              </button>
            )}
          </div>
        </section>

        {/* Right: Session Configuration, Duration Presets & Audio Pairing */}
        <section className="studio-panel rounded-xl p-5 lg:col-span-5 space-y-6">
          {/* Duration Presets */}
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Focus Duration Presets
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {TIMER_PRESETS.map((mins) => {
                const selected =
                  timer.phase === 'focus' && Math.round(timer.plannedSeconds / 60) === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    disabled={timer.status === 'running'}
                    onClick={() => {
                      setFocusDurationMinutes(mins);
                      setCustomMinutes(String(mins));
                    }}
                    className={`rounded-lg border py-2 text-xs font-mono-tabular font-semibold transition-colors disabled:opacity-50 ${
                      selected
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-violet-400'
                    }`}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>

            {/* Custom Duration & Break Duration */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <form onSubmit={handleApplyCustomMinutes} className="space-y-1">
                <label
                  htmlFor="custom-focus-mins"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Custom Focus (min)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="custom-focus-mins"
                    type="number"
                    min={1}
                    max={120}
                    disabled={timer.status === 'running'}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={timer.status === 'running'}
                    className="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-40"
                  >
                    Set
                  </button>
                </div>
              </form>

              <div className="space-y-1">
                <label
                  htmlFor="break-duration-mins"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Break Duration (min)
                </label>
                <select
                  id="break-duration-mins"
                  value={preferences.timerSettings.breakMinutes}
                  onChange={(e) =>
                    updateTimerSettings({breakMinutes: parseInt(e.target.value, 10)})
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-2.5 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                >
                  {[5, 10, 15, 20].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isLongBlock && (
              <p className="mt-3 rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-xs text-slate-600 dark:text-slate-400">
                Healthy pacing tip: For blocks of 60 minutes or longer, plan a 10–15 minute break afterward to rest your eyes, posture, and hearing.
              </p>
            )}
          </div>

          {/* Audio Pairing */}
          <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-white/[0.07]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Focus Audio Pairing
            </h2>

            <div>
              <label
                htmlFor="focus-preset-select"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Audio Preset
              </label>
              <select
                id="focus-preset-select"
                value={activePreset?.id ?? ''}
                onChange={(e) => {
                  const chosen = presets.find((p) => p.id === e.target.value);
                  if (chosen) void applyPreset(chosen, playbackStatus === 'playing');
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="">
                  Current Generator ({beatFrequency.toFixed(1)} Hz · {mode})
                </option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.beatFrequency.toFixed(1)} Hz ({p.mode})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Start audio automatically with timer</span>
                <input
                  type="checkbox"
                  checked={pairAudioOnStart}
                  onChange={(e) => setPairAudioOnStart(e.target.checked)}
                  className="h-4 w-4 accent-violet-600 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Smoothly fade out audio when session completes</span>
                <input
                  type="checkbox"
                  checked={preferences.timerSettings.autoFadeOut}
                  onChange={(e) => updateTimerSettings({autoFadeOut: e.target.checked})}
                  className="h-4 w-4 accent-violet-600 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>Play gentle completion chime</span>
                <input
                  type="checkbox"
                  checked={preferences.timerSettings.playCompletionChime}
                  onChange={(e) => updateTimerSettings({playCompletionChime: e.target.checked})}
                  className="h-4 w-4 accent-violet-600 rounded"
                />
              </label>
            </div>

            {playbackStatus === 'playing' && (
              <div className="pt-2 flex items-center justify-between rounded-lg border border-slate-200/80 dark:border-white/[0.08] px-3 py-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300">Audio is active</span>
                <button
                  type="button"
                  onClick={stopAudio}
                  className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium hover:underline"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop Audio
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Session Completed & Optional Self-Reported Concentration Rating Modal */}
      {timer.status === 'completed' && timer.lastCompletedSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Session complete summary"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0D1326] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-cyan-500 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Focus Block Logged
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {timer.lastCompletedSession.taskName} ·{' '}
                  {Math.round(timer.lastCompletedSession.durationSeconds / 60)} min with{' '}
                  {timer.lastCompletedSession.presetName}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Optional: How focused did you feel? (1–5)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Personal check-in for your own reflection across listening presets.
              </p>
              <div className="flex items-center gap-2 pt-1">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => setSelectedRating(rating)}
                    aria-label={`Rate concentration ${rating} out of 5`}
                    aria-pressed={selectedRating === rating}
                    className={`flex-1 flex flex-col items-center gap-1 rounded-lg border py-2.5 text-xs font-mono-tabular font-semibold transition-colors ${
                      selectedRating === rating
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-violet-400'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${
                        selectedRating !== null && rating <= selectedRating
                          ? 'fill-current'
                          : ''
                      }`}
                    />
                    <span>{rating}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleSaveRatingAndClose(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
              >
                <Coffee className="h-3.5 w-3.5" />
                Save &amp; Start {preferences.timerSettings.breakMinutes}m Break
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRatingAndClose(false)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
