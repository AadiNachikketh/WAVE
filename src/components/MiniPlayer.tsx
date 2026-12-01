import React from 'react';
import {Pause, Play, SlidersHorizontal, Square, Volume2, VolumeX} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {detectWaveCategory, formatDuration, getWaveBandById} from '../core/audioMath';

export const MiniPlayer: React.FC = () => {
  const {
    playbackStatus,
    playbackElapsedSeconds,
    mode,
    beatFrequency,
    carrierFrequency,
    masterVolume,
    setMasterVolume,
    playAudio,
    pauseAudio,
    resumeAudio,
    stopAudio,
    activePreset,
    ambientMix,
    timer,
    setRoute,
  } = useStudio();

  const waveBand = getWaveBandById(detectWaveCategory(beatFrequency));
  const activeAmbientCount = Object.values(ambientMix).filter((v) => v > 0.01).length;

  const handleTogglePlay = () => {
    if (playbackStatus === 'playing') {
      pauseAudio();
    } else if (playbackStatus === 'paused') {
      void resumeAudio();
    } else {
      void playAudio();
    }
  };

  return (
    <footer
      aria-label="Persistent audio player"
      data-testid="mini-player"
      data-playback-status={playbackStatus}
      className="sticky bottom-0 z-30 border-t border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#080D1B]/95 backdrop-blur-lg"
    >
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Active stream identity */}
        <button
          type="button"
          onClick={() => setRoute('generator')}
          className="flex min-w-0 items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg py-1 pr-2"
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#111933]"
            aria-hidden="true"
          >
            <SlidersHorizontal className="h-4 w-4 text-violet-600 dark:text-cyan-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-cyan-300 transition-colors">
                {activePreset ? activePreset.name : `${waveBand.name} Custom Wave`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
              <span className="capitalize">{mode}</span>
              <span aria-hidden="true">·</span>
              <span>{beatFrequency.toFixed(1)} Hz beat</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline">{carrierFrequency.toFixed(0)} Hz carrier</span>
              {activeAmbientCount > 0 && (
                <>
                  <span className="hidden md:inline" aria-hidden="true">·</span>
                  <span className="hidden md:inline">
                    {activeAmbientCount} ambient {activeAmbientCount === 1 ? 'layer' : 'layers'}
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Center: Primary Transport Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playbackStatus === 'playing' ? 'Pause audio' : 'Play audio'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-violet-600 text-white hover:bg-violet-500 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            {playbackStatus === 'playing' ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={stopAudio}
            disabled={playbackStatus === 'stopped'}
            aria-label="Stop audio completely"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>

          <div className="hidden sm:flex items-center gap-2 pl-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
            <span>
              {playbackStatus === 'playing'
                ? 'Playing'
                : playbackStatus === 'paused'
                  ? 'Paused'
                  : 'Ready'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatDuration(playbackElapsedSeconds)}</span>
            {timer.status === 'running' && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setRoute('focus')}
                  className="text-cyan-600 dark:text-cyan-400 hover:underline"
                >
                  {timer.phase === 'focus' ? 'Focus' : 'Break'} {formatDuration(timer.remainingSeconds)}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Right: Master Volume */}
        <div className="hidden md:flex items-center gap-2.5 w-44 shrink-0">
          <button
            type="button"
            onClick={() => setMasterVolume(masterVolume > 0 ? 0 : 0.28)}
            aria-label={masterVolume === 0 ? 'Unmute master volume' : 'Mute master volume'}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {masterVolume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={masterVolume}
            onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
            aria-label="Master volume"
            className="studio-slider flex-1"
          />
          <span className="w-9 text-right text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {Math.round(masterVolume * 100)}%
          </span>
        </div>
      </div>
    </footer>
  );
};
