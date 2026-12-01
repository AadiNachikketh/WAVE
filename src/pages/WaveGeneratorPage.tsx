import React, {useState} from 'react';
import {
  Headphones,
  Minus,
  Pause,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {
  computeEarFrequencies,
  detectWaveCategory,
  MAX_BEAT_HZ,
  MAX_CARRIER_HZ,
  MIN_BEAT_HZ,
  MIN_CARRIER_HZ,
  roundToTenth,
  WAVE_BANDS,
} from '../core/audioMath';
import type {AudioMode} from '../types';
import {AudioVisualizerPanel} from '../components/AudioVisualizerPanel';

const AUDIO_MODES: Array<{id: AudioMode; label: string; summary: string}> = [
  {
    id: 'binaural',
    label: 'Binaural Beats',
    summary: 'Two discrete stereo sine waves (headphones required)',
  },
  {
    id: 'monaural',
    label: 'Monaural Beats',
    summary: 'Pre-mixed acoustic beat playable on speakers or headphones',
  },
  {
    id: 'isochronic',
    label: 'Isochronic Tones',
    summary: 'Rhythmic amplitude-pulsed carrier tone at beat rate',
  },
];

export const WaveGeneratorPage: React.FC = () => {
  const {
    playbackStatus,
    mode,
    beatFrequency,
    carrierFrequency,
    stereoBalance,
    masterVolume,
    fadeEnabled,
    ambientMix,
    setMode,
    setBeatFrequency,
    setCarrierFrequency,
    setStereoBalance,
    setMasterVolume,
    setFadeEnabled,
    playAudio,
    pauseAudio,
    resumeAudio,
    stopAudio,
    createPreset,
    setRoute,
  } = useStudio();

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');
  const [saveError, setSaveError] = useState('');

  const activeCategory = detectWaveCategory(beatFrequency);
  const earInfo = computeEarFrequencies(carrierFrequency, beatFrequency, mode);

  const handleSaveCurrentPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) {
      setSaveError('Please enter a name for your preset.');
      return;
    }
    await createPreset({
      name: trimmed,
      description:
        newPresetDesc.trim() ||
        `Custom ${beatFrequency.toFixed(1)} Hz ${mode} preset (${carrierFrequency.toFixed(0)} Hz carrier).`,
      beatFrequency,
      carrierFrequency,
      mode,
      stereoBalance,
      ambientMix: {...ambientMix},
    });
    setSaveDialogOpen(false);
    setNewPresetName('');
    setNewPresetDesc('');
    setSaveError('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Wave Generator
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Synthesize precision binaural beats, monaural beats, and isochronic tones in real time using native Web Audio oscillators.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSaveDialogOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5 text-violet-600 dark:text-cyan-400" />
            Save Preset
          </button>
          <button
            type="button"
            onClick={() => setRoute('ambient')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            Ambient Mixer
          </button>
        </div>
      </div>

      {/* Wave Band Selector Strip */}
      <section aria-label="Brainwave frequency bands" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {WAVE_BANDS.map((band) => {
          const isSelected = activeCategory === band.id;
          return (
            <button
              key={band.id}
              type="button"
              onClick={() => setBeatFrequency(band.defaultHz)}
              aria-pressed={isSelected}
              className={`rounded-xl p-3.5 text-left transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                isSelected
                  ? 'border-violet-500/70 bg-violet-600/10 dark:bg-violet-500/15'
                  : 'studio-panel hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {band.name}
                </span>
                <span className="text-xs font-mono-tabular text-violet-600 dark:text-cyan-400 font-semibold whitespace-nowrap shrink-0">
                  {band.defaultHz} Hz
                </span>
              </div>
              <p className="mt-0.5 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {band.minHz}–{band.maxHz} Hz
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400 line-clamp-2">
                {band.typicalUse}
              </p>
            </button>
          );
        })}
      </section>

      {/* Main Generator Deck + Transport */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Core Frequency & Mode Synthesis Controls */}
        <section className="studio-panel rounded-xl p-5 xl:col-span-7 space-y-5">
          {/* Audio Generation Mode Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Audio Generation Mode
              </label>
              {mode === 'binaural' && (
                <span className="inline-flex items-center gap-1.5 text-xs text-cyan-700 dark:text-cyan-400">
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  Stereo headphones recommended
                </span>
              )}
            </div>
            <div
              role="radiogroup"
              aria-label="Audio generation mode"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              {AUDIO_MODES.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(item.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                      active
                        ? 'border-violet-500 bg-violet-600/10 dark:bg-violet-500/18 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <p className="text-sm font-semibold">{item.label}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Distinct Separation: Beat Frequency vs Audible Carrier Frequency */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 pt-3 border-t border-slate-200/80 dark:border-white/[0.07]">
            {/* Beat Frequency Control (0.1 Hz increments) */}
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor="beat-frequency-input"
                    className="block text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Beat Frequency
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Difference / modulation (0.1 Hz)
                  </p>
                </div>
                <div className="text-right font-mono-tabular whitespace-nowrap shrink-0">
                  <span
                    data-testid="beat-frequency-readout"
                    className="text-base font-bold text-violet-600 dark:text-violet-400 whitespace-nowrap"
                  >
                    {beatFrequency.toFixed(1)} Hz
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={MIN_BEAT_HZ}
                max={MAX_BEAT_HZ}
                step={0.1}
                value={beatFrequency}
                onChange={(e) => setBeatFrequency(parseFloat(e.target.value))}
                aria-label="Beat frequency slider"
                className="studio-slider w-full"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBeatFrequency(roundToTenth(beatFrequency - 0.1))}
                  aria-label="Decrease beat frequency by 0.1 Hz"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <div className="relative flex-1">
                  <input
                    id="beat-frequency-input"
                    type="number"
                    min={MIN_BEAT_HZ}
                    max={MAX_BEAT_HZ}
                    step={0.1}
                    value={beatFrequency}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val)) setBeatFrequency(val);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080D1B] px-3 py-1.5 pr-9 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    Hz
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setBeatFrequency(roundToTenth(beatFrequency + 0.1))}
                  aria-label="Increase beat frequency by 0.1 Hz"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Audible Carrier Frequency Control */}
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <label
                    htmlFor="carrier-frequency-input"
                    className="block text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    Audible Carrier Pitch
                  </label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Base audible sine wave pitch
                  </p>
                </div>
                <div className="text-right font-mono-tabular whitespace-nowrap shrink-0">
                  <span
                    data-testid="carrier-frequency-readout"
                    className="text-base font-bold text-cyan-600 dark:text-cyan-400 whitespace-nowrap"
                  >
                    {carrierFrequency.toFixed(1)} Hz
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={MIN_CARRIER_HZ}
                max={MAX_CARRIER_HZ}
                step={1}
                value={carrierFrequency}
                onChange={(e) => setCarrierFrequency(parseFloat(e.target.value))}
                aria-label="Carrier frequency slider"
                className="studio-slider slider-cyan w-full"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCarrierFrequency(carrierFrequency - 5)}
                  aria-label="Decrease carrier frequency by 5 Hz"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <div className="relative flex-1">
                  <input
                    id="carrier-frequency-input"
                    type="number"
                    min={MIN_CARRIER_HZ}
                    max={MAX_CARRIER_HZ}
                    step={0.5}
                    value={carrierFrequency}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val)) setCarrierFrequency(val);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080D1B] px-3 py-1.5 pr-9 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    Hz
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCarrierFrequency(carrierFrequency + 5)}
                  aria-label="Increase carrier frequency by 5 Hz"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Left & Right Ear Frequency Separation Breakdown */}
          <div className="rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-[#070B18]/80 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Left Ear Channel</p>
                <p
                  data-testid="left-ear-frequency"
                  className="mt-1 text-base font-bold font-mono-tabular text-violet-700 dark:text-violet-300"
                >
                  {earInfo.leftLabel}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Right Ear Channel</p>
                <p
                  data-testid="right-ear-frequency"
                  className="mt-1 text-base font-bold font-mono-tabular text-cyan-700 dark:text-cyan-300"
                >
                  {earInfo.rightLabel}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Resulting Beat</p>
                <p className="mt-1 text-base font-bold font-mono-tabular text-slate-900 dark:text-white">
                  {earInfo.beatHz.toFixed(1)} Hz ({activeCategory.charAt(0).toUpperCase() + activeCategory.slice(1)})
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {earInfo.explanation}
            </p>
          </div>
        </section>

        {/* Right: Transport, Stereo Balance, Master Volume & Listening Safety */}
        <section className="studio-panel rounded-xl p-5 xl:col-span-5 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Playback &amp; Output Control
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Audio starts only after you press Play. Soft brickwall limiting prevents digital clipping.
              </p>
            </div>

            {/* Primary Transport Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {playbackStatus === 'playing' ? (
                <button
                  type="button"
                  onClick={pauseAudio}
                  className="inline-flex flex-1 min-w-[130px] items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <Pause className="h-4 w-4" />
                  Pause Audio
                </button>
              ) : playbackStatus === 'paused' ? (
                <button
                  type="button"
                  onClick={() => void resumeAudio()}
                  className="inline-flex flex-1 min-w-[130px] items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <Play className="h-4 w-4" />
                  Resume Audio
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void playAudio()}
                  className="inline-flex flex-1 min-w-[130px] items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 transition-colors"
                >
                  <Play className="h-4 w-4" />
                  Play Audio
                </button>
              )}

              <button
                type="button"
                onClick={stopAudio}
                disabled={playbackStatus === 'stopped'}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-white/15 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            </div>

            {/* Master Volume */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="gen-master-volume"
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Volume2 className="h-3.5 w-3.5 text-violet-500" />
                  Master Volume
                </label>
                <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                  {Math.round(masterVolume * 100)}%
                </span>
              </div>
              <input
                id="gen-master-volume"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterVolume}
                onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
                className="studio-slider w-full"
              />
              {masterVolume > 0.7 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  High output level — comfortable low-to-moderate volumes are recommended for extended listening.
                </p>
              )}
            </div>

            {/* Stereo Balance */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="stereo-balance-slider"
                  className="font-semibold text-slate-700 dark:text-slate-200"
                >
                  Stereo Balance
                </label>
                <div className="flex items-center gap-2 font-mono-tabular">
                  <span className="text-slate-600 dark:text-slate-300">
                    {stereoBalance === 0
                      ? 'Center (0%)'
                      : stereoBalance < 0
                        ? `Left ${Math.round(Math.abs(stereoBalance) * 100)}%`
                        : `Right ${Math.round(stereoBalance * 100)}%`}
                  </span>
                  {stereoBalance !== 0 && (
                    <button
                      type="button"
                      onClick={() => setStereoBalance(0)}
                      className="text-violet-600 dark:text-cyan-400 hover:underline"
                    >
                      Center
                    </button>
                  )}
                </div>
              </div>
              <input
                id="stereo-balance-slider"
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={stereoBalance}
                onChange={(e) => setStereoBalance(parseFloat(e.target.value))}
                className="studio-slider slider-cyan w-full"
              />
              <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                <span>100% L</span>
                <span>Center</span>
                <span>100% R</span>
              </div>
            </div>

            {/* Smooth Fade-in & Fade-out Toggle */}
            <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200/80 dark:border-white/[0.08] px-3.5 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Smooth Fade-In &amp; Fade-Out
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gradual amplitude ramps prevent abrupt starts or stops
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={fadeEnabled}
                aria-label="Toggle smooth fade-in and fade-out"
                onClick={() => setFadeEnabled(!fadeEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  fadeEnabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                    fadeEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Listening Safety Notice */}
          <div className="rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-3.5 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Keep volume at a comfortable level and stop immediately if you feel discomfort, headaches, or dizziness. NEUROWAVE is an audio listening tool, not a medical treatment.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Live Canvas Audio Visualization Panel */}
      <AudioVisualizerPanel />

      {/* Save Current Configuration as Preset Dialog */}
      {saveDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save current configuration as preset"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSaveCurrentPreset(e)}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0D1326] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Save Current Soundscape as Preset
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {beatFrequency.toFixed(1)} Hz beat · {carrierFrequency.toFixed(0)} Hz carrier · {mode}
              </p>
            </div>

            <div>
              <label
                htmlFor="quick-preset-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Preset Name
              </label>
              <input
                id="quick-preset-name"
                type="text"
                value={newPresetName}
                onChange={(e) => {
                  setNewPresetName(e.target.value);
                  setSaveError('');
                }}
                placeholder="e.g. Morning Deep Code"
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
              {saveError && <p className="mt-1 text-xs text-rose-500">{saveError}</p>}
            </div>

            <div>
              <label
                htmlFor="quick-preset-desc"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Description (optional)
              </label>
              <textarea
                id="quick-preset-desc"
                rows={2}
                value={newPresetDesc}
                onChange={(e) => setNewPresetDesc(e.target.value)}
                placeholder="Notes about when you like to use this preset"
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSaveDialogOpen(false);
                  setSaveError('');
                }}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                Save Preset
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
