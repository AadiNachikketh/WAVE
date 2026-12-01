import React, {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {ArrowRight, Clock, Heart, Play, Sliders, Sparkles} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {buildTimeSeriesData, computeDashboardMetrics} from '../core/analytics';
import {formatMinutesReadable} from '../core/audioMath';
import {AMBIENT_SOUNDS} from '../core/presets';

export const DashboardPage: React.FC = () => {
  const {
    isHydrated,
    sessions,
    presets,
    preferences,
    applyPreset,
    setRoute,
    ambientMix,
    setAmbientLevel,
    playbackStatus,
    playAudio,
  } = useStudio();

  const [chartRange, setChartRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const metrics = useMemo(() => computeDashboardMetrics(sessions), [sessions]);
  const chartData = useMemo(
    () => buildTimeSeriesData(sessions, chartRange),
    [sessions, chartRange]
  );

  const favoriteSoundObjects = useMemo(
    () => AMBIENT_SOUNDS.filter((s) => preferences.favoriteSounds.includes(s.id)),
    [preferences.favoriteSounds]
  );

  const isDark = preferences.theme === 'dark';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Studio Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track your listening sessions, launch calibrated soundscapes, and review study cadence.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setRoute('generator')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <Sliders className="h-3.5 w-3.5 text-violet-600 dark:text-cyan-400" />
            Open Generator
          </button>
          <button
            type="button"
            onClick={() => setRoute('focus')}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" />
            Start Focus Session
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Listening
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {isHydrated ? formatMinutesReadable(metrics.totalListeningSeconds) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isHydrated
              ? `${metrics.totalSessions} logged ${metrics.totalSessions === 1 ? 'session' : 'sessions'}`
              : 'Loading local archive'}
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completed Focus
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {isHydrated ? metrics.completedFocusSessions : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Finished focus blocks
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Today</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-violet-600 dark:text-violet-400">
            {isHydrated ? formatMinutesReadable(metrics.todaySeconds) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Study &amp; audio time
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Last 7 Days</p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-cyan-600 dark:text-cyan-400">
            {isHydrated ? formatMinutesReadable(metrics.weeklySeconds) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Weekly listening total
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Last 30 Days
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {isHydrated ? formatMinutesReadable(metrics.monthlySeconds) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {!isHydrated
              ? 'Loading metrics'
              : metrics.averageConcentrationRating !== null
                ? `Avg self-rating ${metrics.averageConcentrationRating.toFixed(1)} / 5`
                : 'No ratings yet'}
          </p>
        </div>
      </div>

      {/* Main Content Split: Chart + Top Presets */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Interactive Study & Listening Chart */}
        <section className="studio-panel rounded-xl p-5 xl:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Listening &amp; Study Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Minutes logged across focus and audio sessions
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Chart timeframe"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] p-1 self-start sm:self-auto"
            >
              {(['daily', 'weekly', 'monthly'] as const).map((range) => (
                <button
                  key={range}
                  type="button"
                  role="tab"
                  aria-selected={chartRange === range}
                  onClick={() => setChartRange(range)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    chartRange === range
                      ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{top: 8, right: 12, left: -16, bottom: 0}}>
                <defs>
                  <linearGradient id="dashAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)'}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B'}}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B'}}
                  axisLine={false}
                  tickLine={false}
                  unit="m"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0D1326' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="minutes"
                  name="Minutes"
                  stroke="#8B5CF6"
                  strokeWidth={2.2}
                  fill="url(#dashAreaGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Most Frequently Used Presets */}
        <section className="studio-panel rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Most Used Presets
            </h2>
            <button
              type="button"
              onClick={() => setRoute('presets')}
              className="text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
            >
              All presets
            </button>
          </div>

          {metrics.topPresets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <Sparkles className="h-6 w-6 text-slate-400 mb-2" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Complete a session to track your preferred audio presets.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {metrics.topPresets.slice(0, 5).map((item) => {
                const matched = presets.find((p) => p.name === item.presetName);
                return (
                  <li
                    key={item.presetName}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {item.presetName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {item.count} {item.count === 1 ? 'session' : 'sessions'} ·{' '}
                        {formatMinutesReadable(item.totalSeconds)}
                        {item.avgRating !== null ? ` · ${item.avgRating.toFixed(1)}/5` : ''}
                      </p>
                    </div>
                    {matched && (
                      <button
                        type="button"
                        onClick={() => void applyPreset(matched, true)}
                        aria-label={`Play ${matched.name}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-cyan-400 transition-colors"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom Row: Quick-Launch Presets, Favorites & Recent History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Favorite Ambient Sounds */}
        <section className="studio-panel rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Favourite Ambient Sounds
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quick-blend your saved procedural soundscapes
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('ambient')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
            >
              <span>Mixer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {favoriteSoundObjects.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              No favourite sounds pinned yet. Star any sound in the Ambient Mixer to see it here.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {favoriteSoundObjects.map((sound) => {
                const level = ambientMix[sound.id] ?? 0;
                const active = level > 0.01;
                return (
                  <div
                    key={sound.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Heart className="h-3.5 w-3.5 text-violet-500 fill-violet-500 shrink-0" />
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {sound.name}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {active ? `Active · ${Math.round(level * 100)}%` : 'Muted'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAmbientLevel(sound.id, active ? 0 : 0.35);
                        if (!active && playbackStatus === 'stopped') {
                          void playAudio();
                        }
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-cyan-600 text-white hover:bg-cyan-500'
                          : 'border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      {active ? 'Mute' : 'Enable'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Session History */}
        <section className="studio-panel rounded-xl p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Sessions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest focus blocks and self-reported ratings
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
            >
              <span>Full history</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="mt-6 text-sm text-slate-500 dark:text-slate-400">
              No sessions recorded yet. Start a block in Focus Studio to log your first session.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {sessions.slice(0, 4).map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {s.taskName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {s.presetName} · {s.beatFrequency.toFixed(1)} Hz ·{' '}
                      {new Date(s.completedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono-tabular">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {formatMinutesReadable(s.durationSeconds)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.concentrationRating ? `Rating ${s.concentrationRating}/5` : 'Unrated'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
