import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, CheckCircle2, Download, Loader2, RefreshCw} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {
  computeEarFrequencies,
  estimateWavSizeBytes,
  formatBytes,
  MAX_BEAT_HZ,
  MAX_CARRIER_HZ,
  MAX_EXPORT_DURATION_SECONDS,
  MIN_BEAT_HZ,
  MIN_CARRIER_HZ,
  validateExportConfig,
} from '../core/audioMath';
import {AMBIENT_SOUNDS} from '../core/presets';
import {renderAudioExportToWav} from '../audio/wavExporter';
import type {AmbientMix, AmbientSoundId, AudioMode, ExportProgress} from '../types';

export const AudioExportPage: React.FC = () => {
  const {
    mode: studioMode,
    beatFrequency: studioBeat,
    carrierFrequency: studioCarrier,
    stereoBalance: studioBalance,
    masterVolume: studioVolume,
    ambientMix: studioAmbient,
    pushToast,
  } = useStudio();

  const [mode, setMode] = useState<AudioMode>(studioMode);
  const [beatFrequency, setBeatFrequency] = useState<number>(studioBeat);
  const [carrierFrequency, setCarrierFrequency] = useState<number>(studioCarrier);
  const [durationSeconds, setDurationSeconds] = useState<number>(30);
  const [volume, setVolume] = useState<number>(Math.max(0.25, studioVolume));
  const [stereoBalance, setStereoBalance] = useState<number>(studioBalance);
  const [fadeInSeconds, setFadeInSeconds] = useState<number>(2);
  const [fadeOutSeconds, setFadeOutSeconds] = useState<number>(2);
  const [sampleRate, setSampleRate] = useState<44100 | 48000>(44100);
  const [ambientMix, setAmbientMix] = useState<Partial<AmbientMix>>({...studioAmbient});

  const [progress, setProgress] = useState<ExportProgress>({
    stage: 'idle',
    percent: 0,
    message: '',
  });
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportFilename, setExportFilename] = useState<string>('neurowave-export.wav');
  const [renderedSize, setRenderedSize] = useState<number>(0);

  useEffect(() => {
    return () => {
      if (exportUrl) URL.revokeObjectURL(exportUrl);
    };
  }, [exportUrl]);

  const config = useMemo(
    () => ({
      beatFrequency,
      carrierFrequency,
      mode,
      durationSeconds,
      volume,
      stereoBalance,
      ambientMix,
      fadeInSeconds,
      fadeOutSeconds,
      sampleRate,
    }),
    [
      beatFrequency,
      carrierFrequency,
      mode,
      durationSeconds,
      volume,
      stereoBalance,
      ambientMix,
      fadeInSeconds,
      fadeOutSeconds,
      sampleRate,
    ]
  );

  const validation = useMemo(() => validateExportConfig(config), [config]);
  const estimatedBytes = useMemo(
    () => estimateWavSizeBytes(durationSeconds, sampleRate, 2, 16),
    [durationSeconds, sampleRate]
  );
  const earInfo = useMemo(
    () => computeEarFrequencies(carrierFrequency, beatFrequency, mode),
    [carrierFrequency, beatFrequency, mode]
  );

  const syncFromLiveStudio = () => {
    setMode(studioMode);
    setBeatFrequency(studioBeat);
    setCarrierFrequency(studioCarrier);
    setStereoBalance(studioBalance);
    setVolume(Math.max(0.15, studioVolume));
    setAmbientMix({...studioAmbient});
    pushToast('Loaded current live generator settings into exporter.', 'info');
  };

  const toggleExportAmbient = (id: AmbientSoundId) => {
    setAmbientMix((prev) => {
      const current = prev[id] ?? 0;
      return {...prev, [id]: current > 0.01 ? 0 : 0.3};
    });
  };

  const handleRenderExport = async () => {
    if (!validation.valid) {
      setProgress({
        stage: 'error',
        percent: 0,
        message: validation.error ?? 'Invalid export settings.',
      });
      return;
    }

    if (exportUrl) {
      URL.revokeObjectURL(exportUrl);
      setExportUrl(null);
    }

    try {
      const blob = await renderAudioExportToWav(config, setProgress);
      const url = URL.createObjectURL(blob);
      const fname = `neurowave-${mode}-${beatFrequency.toFixed(1)}hz-${durationSeconds}s.wav`;
      setExportUrl(url);
      setExportFilename(fname);
      setRenderedSize(blob.size);
      pushToast(`Rendered ${fname} (${formatBytes(blob.size)})`, 'success');
    } catch (err) {
      setProgress({
        stage: 'error',
        percent: 0,
        message: err instanceof Error ? err.message : 'Failed to render WAV export.',
      });
    }
  };

  const isBusy = progress.stage === 'rendering' || progress.stage === 'encoding';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Offline Audio Export (WAV)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Render lossless 16-bit stereo PCM WAV files directly in your browser using OfflineAudioContext with full ambient sound layering.
          </p>
        </div>

        <button
          type="button"
          onClick={syncFromLiveStudio}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5 text-violet-600 dark:text-cyan-400" />
          Sync Live Generator
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Core Export Parameters */}
        <section className="studio-panel rounded-xl p-5 xl:col-span-7 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Audio Signal Settings
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="export-mode"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Generation Mode
              </label>
              <select
                id="export-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as AudioMode)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="binaural">Binaural Beats</option>
                <option value="monaural">Monaural Beats</option>
                <option value="isochronic">Isochronic Tones</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="export-beat-hz"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Beat Frequency (Hz)
              </label>
              <input
                id="export-beat-hz"
                type="number"
                min={MIN_BEAT_HZ}
                max={MAX_BEAT_HZ}
                step={0.1}
                value={beatFrequency}
                onChange={(e) => setBeatFrequency(parseFloat(e.target.value) || 10)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="export-carrier-hz"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Carrier Frequency (Hz)
              </label>
              <input
                id="export-carrier-hz"
                type="number"
                min={MIN_CARRIER_HZ}
                max={MAX_CARRIER_HZ}
                step={1}
                value={carrierFrequency}
                onChange={(e) => setCarrierFrequency(parseFloat(e.target.value) || 200)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.07]">
            <div>
              <label
                htmlFor="export-duration"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Duration (seconds, max {MAX_EXPORT_DURATION_SECONDS}s)
              </label>
              <input
                id="export-duration"
                type="number"
                min={1}
                max={MAX_EXPORT_DURATION_SECONDS}
                step={1}
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(parseInt(e.target.value, 10) || 10)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[5, 15, 60, 300, 600].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setDurationSeconds(sec);
                      if (fadeInSeconds + fadeOutSeconds > sec) {
                        setFadeInSeconds(Math.min(1, Math.floor(sec / 3)));
                        setFadeOutSeconds(Math.min(1, Math.floor(sec / 3)));
                      }
                    }}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-mono-tabular transition-colors ${
                      durationSeconds === sec
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-violet-400'
                    }`}
                  >
                    {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="export-sample-rate"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Sample Rate
              </label>
              <select
                id="export-sample-rate"
                value={sampleRate}
                onChange={(e) => setSampleRate(parseInt(e.target.value, 10) as 44100 | 48000)}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              >
                <option value={44100}>44,100 Hz (CD Standard)</option>
                <option value={48000}>48,000 Hz (Studio Audio)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="export-volume"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Output Volume ({Math.round(volume * 100)}%)
              </label>
              <input
                id="export-volume"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="studio-slider w-full mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="export-fade-in"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Fade-In Duration (seconds)
              </label>
              <input
                id="export-fade-in"
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={fadeInSeconds}
                onChange={(e) => setFadeInSeconds(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="export-fade-out"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Fade-Out Duration (seconds)
              </label>
              <input
                id="export-fade-out"
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={fadeOutSeconds}
                onChange={(e) => setFadeOutSeconds(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Ambient Layers to Include */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.07]">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2.5">
              Include Ambient Sound Layers (optional)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AMBIENT_SOUNDS.map((sound) => {
                const level = ambientMix[sound.id] ?? 0;
                const enabled = level > 0.01;
                return (
                  <button
                    key={sound.id}
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => toggleExportAmbient(sound.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      enabled
                        ? 'border-cyan-500 bg-cyan-500/12 text-cyan-800 dark:text-cyan-200 font-semibold'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    <span className="block truncate">{sound.name}</span>
                    <span className="text-[10px] font-mono-tabular opacity-80">
                      {enabled ? `${Math.round(level * 100)}% mix` : 'Off'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: Render Summary, Guardrails & Download */}
        <section className="studio-panel rounded-xl p-5 xl:col-span-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Export Summary
            </h2>

            <dl className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Left / Right Channels</dt>
                <dd className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                  {earInfo.leftLabel} / {earInfo.rightLabel}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Format</dt>
                <dd className="font-mono-tabular font-medium text-slate-900 dark:text-white">
                  WAV · 16-bit Stereo PCM · {(sampleRate / 1000).toFixed(1)} kHz
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Estimated Size</dt>
                <dd className="font-mono-tabular font-semibold text-cyan-600 dark:text-cyan-400">
                  {formatBytes(estimatedBytes)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Fade Envelope</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-white">
                  In {fadeInSeconds}s · Out {fadeOutSeconds}s
                </dd>
              </div>
            </dl>

            {!validation.valid && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{validation.error}</span>
              </div>
            )}

            {/* Progress Bar */}
            {progress.stage !== 'idle' && (
              <div className="space-y-2 rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {progress.message}
                  </span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                    {progress.percent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className={`h-full transition-all duration-300 ${
                      progress.stage === 'error'
                        ? 'bg-rose-500'
                        : progress.stage === 'done'
                          ? 'bg-cyan-500'
                          : 'bg-violet-500'
                    }`}
                    style={{width: `${progress.percent}%`}}
                  />
                </div>
              </div>
            )}

            {/* Rendered Audio Preview & Download Link */}
            {exportUrl && progress.stage === 'done' && (
              <div
                data-testid="wav-export-ready"
                className="space-y-3 rounded-lg border border-cyan-500/40 bg-cyan-500/[0.07] p-4"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Rendered {exportFilename} ({formatBytes(renderedSize)})
                  </span>
                </div>
                <audio controls src={exportUrl} className="w-full h-9" />
                <a
                  href={exportUrl}
                  download={exportFilename}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  Download WAV File
                </a>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy || !validation.valid}
            onClick={() => void handleRenderExport()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Rendering Audio…
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Render &amp; Export WAV
              </>
            )}
          </button>
        </section>
      </div>
    </div>
  );
};
