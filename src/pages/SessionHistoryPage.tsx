import React, {useMemo, useState} from 'react';
import {Download, Search, Star, Trash2} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {formatMinutesReadable} from '../core/audioMath';
import type {AudioMode} from '../types';

export const SessionHistoryPage: React.FC = () => {
  const {sessions, deleteSession, rateSession, exportSessionsCsv, setRoute} = useStudio();
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | AudioMode>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (modeFilter !== 'all' && s.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        s.taskName.toLowerCase().includes(q) ||
        s.presetName.toLowerCase().includes(q) ||
        s.mode.toLowerCase().includes(q)
      );
    });
  }, [sessions, search, modeFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Session History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review, rate, export, or remove individual listening and focus records stored locally in IndexedDB.
          </p>
        </div>

        <button
          type="button"
          onClick={exportSessionsCsv}
          disabled={sessions.length === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.08] disabled:opacity-40 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-violet-600 dark:text-cyan-400" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by task or preset..."
            aria-label="Filter sessions"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1326] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter sessions by audio mode"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1 self-start"
        >
          {(['all', 'binaural', 'monaural', 'isochronic'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={modeFilter === m}
              onClick={() => setModeFilter(m)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                modeFilter === m
                  ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Data Table */}
      {filtered.length === 0 ? (
        <div className="studio-panel rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {sessions.length === 0
              ? 'No sessions have been recorded yet.'
              : 'No sessions match your search or mode filter.'}
          </p>
          {sessions.length === 0 && (
            <button
              type="button"
              onClick={() => setRoute('focus')}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              Start Your First Session
            </button>
          )}
        </div>
      ) : (
        <div className="studio-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.08] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Preset &amp; Frequency</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4">Self-Rating</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-sm">
                {filtered.map((session) => (
                  <tr
                    key={session.id}
                    className="hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(session.completedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {session.taskName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {session.completed ? 'Completed' : 'Partial block'}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="text-slate-800 dark:text-slate-200 font-medium">
                        {session.presetName}
                      </p>
                      <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 capitalize">
                        {session.beatFrequency.toFixed(1)} Hz · {session.carrierFrequency.toFixed(0)} Hz ·{' '}
                        {session.mode}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatMinutesReadable(session.durationSeconds)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5" role="group" aria-label={`Concentration rating for ${session.taskName}`}>
                        {[1, 2, 3, 4, 5].map((star) => {
                          const filled =
                            session.concentrationRating !== null &&
                            star <= session.concentrationRating;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() =>
                                void rateSession(
                                  session.id,
                                  session.concentrationRating === star ? null : star
                                )
                              }
                              aria-label={`Set rating ${star} of 5 for ${session.taskName}`}
                              className="p-0.5 text-slate-300 dark:text-slate-600 hover:text-violet-500 transition-colors"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  filled
                                    ? 'text-violet-500 dark:text-cyan-400 fill-current'
                                    : ''
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteSession(session.id)}
                        aria-label={`Delete session ${session.taskName}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
