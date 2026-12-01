import React, {useMemo, useState} from 'react';
import {
  CloudLightning,
  CloudRain,
  Fan,
  Flame,
  Heart,
  Moon,
  Play,
  Radio,
  RotateCcw,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {AMBIENT_SOUNDS} from '../core/presets';
import type {AmbientSoundId} from '../types';

type FilterTab =
  | 'All'
  | 'Weather & Water'
  | 'Nature & Warmth'
  | 'Noise & Acoustics'
  | 'Favourites';

const SOUND_ICONS: Record<AmbientSoundId, React.ComponentType<{className?: string}>> = {
  rain: CloudRain,
  thunderstorm: CloudLightning,
  'ocean-waves': Waves,
  'flowing-river': Waves,
  forest: Trees,
  fireplace: Flame,
  wind: Wind,
  'night-ambience': Moon,
  'white-noise': Radio,
  'pink-noise': Radio,
  'brown-noise': Radio,
  fan: Fan,
};

export const AmbientMixerPage: React.FC = () => {
  const {
    ambientMix,
    setAmbientLevel,
    clearAllAmbient,
    preferences,
    toggleFavoriteSound,
    playbackStatus,
    playAudio,
  } = useStudio();

  const [filter, setFilter] = useState<FilterTab>('All');

  const activeSounds = useMemo(
    () => AMBIENT_SOUNDS.filter((s) => (ambientMix[s.id] ?? 0) > 0.01),
    [ambientMix]
  );

  const visibleSounds = useMemo(() => {
    if (filter === 'All') return AMBIENT_SOUNDS;
    if (filter === 'Favourites') {
      return AMBIENT_SOUNDS.filter((s) => preferences.favoriteSounds.includes(s.id));
    }
    return AMBIENT_SOUNDS.filter((s) => s.category === filter);
  }, [filter, preferences.favoriteSounds]);

  const tabs: FilterTab[] = [
    'All',
    'Weather & Water',
    'Nature & Warmth',
    'Noise & Acoustics',
    'Favourites',
  ];

  const handleToggleSound = (id: AmbientSoundId) => {
    const current = ambientMix[id] ?? 0;
    const next = current > 0.01 ? 0 : 0.35;
    setAmbientLevel(id, next);
    if (next > 0 && playbackStatus === 'stopped') {
      void playAudio();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Ambient Sound Mixer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Layer 12 procedurally synthesized Web Audio soundscapes beneath your generated beats — 100% offline with zero external audio dependencies.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {playbackStatus !== 'playing' && activeSounds.length > 0 && (
            <button
              type="button"
              onClick={() => void playAudio()}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Play Mix
            </button>
          )}
          <button
            type="button"
            onClick={clearAllAmbient}
            disabled={activeSounds.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Mute All ({activeSounds.length})
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Ambient sound categories"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
          {activeSounds.length} of {AMBIENT_SOUNDS.length} channels active
        </p>
      </div>

      {/* Sound Channels Grid */}
      {visibleSounds.length === 0 ? (
        <div className="studio-panel rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No favourite sounds selected yet. Click the heart button on any channel to pin it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleSounds.map((sound) => {
            const Icon = SOUND_ICONS[sound.id];
            const level = ambientMix[sound.id] ?? 0;
            const isActive = level > 0.01;
            const isFav = preferences.favoriteSounds.includes(sound.id);

            return (
              <div
                key={sound.id}
                data-testid={`ambient-card-${sound.id}`}
                className={`rounded-xl p-4 transition-all border ${
                  isActive
                    ? 'border-cyan-500/60 bg-cyan-500/[0.06] dark:bg-cyan-500/[0.08]'
                    : 'studio-panel'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleSound(sound.id)}
                      aria-label={`${isActive ? 'Mute' : 'Enable'} ${sound.name}`}
                      aria-pressed={isActive}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isActive
                          ? 'border-cyan-500 bg-cyan-600 text-white'
                          : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 hover:border-violet-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {sound.name}
                      </h2>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sound.category}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFavoriteSound(sound.id)}
                    aria-label={
                      isFav
                        ? `Remove ${sound.name} from favourites`
                        : `Add ${sound.name} to favourites`
                    }
                    aria-pressed={isFav}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        isFav ? 'text-violet-500 fill-violet-500' : 'text-slate-400'
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {sound.description}
                </p>

                {/* Independent Channel Volume Slider */}
                <div className="mt-4 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleSound(sound.id)}
                    aria-label={`Toggle ${sound.name} volume`}
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    {isActive ? (
                      <Volume2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={level}
                    onChange={(e) => {
                      const nextVal = parseFloat(e.target.value);
                      setAmbientLevel(sound.id, nextVal);
                      if (nextVal > 0.01 && playbackStatus === 'stopped') {
                        void playAudio();
                      }
                    }}
                    aria-label={`${sound.name} volume`}
                    className="studio-slider slider-cyan flex-1"
                  />
                  <span className="w-10 text-right text-xs font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                    {Math.round(level * 100)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
