import React, {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Info} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {
  buildPresetRatingComparison,
  buildTimeSeriesData,
  computeDashboardMetrics,
} from '../core/analytics';
import {formatMinutesReadable} from '../core/audioMath';

export const AnalyticsPage: React.FC = () => {
  const {sessions, preferences} = useStudio();
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const isDark = preferences.theme === 'dark';
  const metrics = useMemo(() => computeDashboardMetrics(sessions), [sessions]);
  const timeSeries = useMemo(() => buildTimeSeriesData(sessions, range), [sessions, range]);
  const ratingComparison = useMemo(() => buildPresetRatingComparison(sessions), [sessions]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Listening &amp; Focus Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Visualize your study rhythm across daily, weekly, and monthly horizons and compare personal self-reported ratings across audio presets.
        </p>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Session Length
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
            {metrics.totalSessions > 0
              ? formatMinutesReadable(metrics.totalListeningSeconds / metrics.totalSessions)
              : '0m'}
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Completion Rate
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-cyan-600 dark:text-cyan-400">
            {metrics.totalSessions > 0
              ? `${Math.round((metrics.completedFocusSessions / metrics.totalSessions) * 100)}%`
              : '0%'}
          </p>
        </div>

        <div className="studio-panel rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Average Self-Reported Focus
          </p>
          <p className="mt-2 text-2xl font-bold font-mono-tabular text-violet-600 dark:text-violet-400">
            {metrics.averageConcentrationRating !== null
              ? `${metrics.averageConcentrationRating.toFixed(1)} / 5.0`
              : 'Not rated'}
          </p>
        </div>
      </div>

      {/* Study Time Trends */}
      <section className="studio-panel rounded-xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Study &amp; Listening Duration
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aggregated minutes by {range} interval
            </p>
          </div>
          <div
            role="tablist"
            aria-label="Analytics timeframe"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] p-1 self-start sm:self-auto"
          >
            {(['daily', 'weekly', 'monthly'] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={range === r}
                onClick={() => setRange(r)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  range === r
                    ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeSeries} margin={{top: 8, right: 12, left: -12, bottom: 0}}>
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
              <Bar dataKey="minutes" name="Listening Minutes" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Self-Reported Concentration Ratings by Preset */}
      <section className="studio-panel rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Self-Reported Concentration Ratings by Preset
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Personal averages across sessions you chose to rate (1–5 scale).
          </p>
        </div>

        {ratingComparison.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Rate completed sessions in Focus Studio or Session History to compare your personal preferences across presets.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-center">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ratingComparison}
                  layout="vertical"
                  margin={{top: 4, right: 20, left: 12, bottom: 4}}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)'}
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 5]}
                    ticks={[0, 1, 2, 3, 4, 5]}
                    tick={{fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B'}}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="presetName"
                    width={120}
                    tick={{fontSize: 11, fill: isDark ? '#CBD5E1' : '#334155'}}
                    axisLine={false}
                    tickLine={false}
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
                  <Bar
                    dataKey="averageRating"
                    name="Avg Self-Rating"
                    fill="#06B6D4"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {ratingComparison.map((row) => (
                <div
                  key={row.presetName}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{row.presetName}</p>
                    <p className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {row.ratedSessions} rated {row.ratedSessions === 1 ? 'session' : 'sessions'} ·{' '}
                      {row.totalMinutes}m total
                    </p>
                  </div>
                  <span className="font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                    {row.averageRating.toFixed(1)} / 5
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Scientific Rigor Note */}
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] p-3.5 text-xs text-slate-600 dark:text-slate-400">
          <Info className="h-4 w-4 text-violet-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Personal note: Higher self-reported ratings alongside a specific audio preset reflect your own subjective comfort, task type, time of day, and habits—correlation in your log does not prove that a frequency causes improved cognitive performance.
          </p>
        </div>
      </section>
    </div>
  );
};
