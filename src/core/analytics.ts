import type {AppBackupData, AudioPreset, SessionRecord} from '../types';

export interface DashboardMetrics {
  totalListeningSeconds: number;
  completedFocusSessions: number;
  totalSessions: number;
  todaySeconds: number;
  weeklySeconds: number;
  monthlySeconds: number;
  averageConcentrationRating: number | null;
  topPresets: Array<{
    presetName: string;
    count: number;
    totalSeconds: number;
    avgRating: number | null;
  }>;
}

export interface TimeSeriesPoint {
  label: string;
  minutes: number;
  sessions: number;
}

export interface PresetRatingSummary {
  presetName: string;
  averageRating: number;
  ratedSessions: number;
  totalMinutes: number;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function computeDashboardMetrics(
  sessions: SessionRecord[],
  now: Date = new Date()
): DashboardMetrics {
  const todayStart = startOfDay(now).getTime();
  const weekStart = todayStart - 6 * 24 * 60 * 60 * 1000;
  const monthStart = todayStart - 29 * 24 * 60 * 60 * 1000;

  let totalListeningSeconds = 0;
  let completedFocusSessions = 0;
  let todaySeconds = 0;
  let weeklySeconds = 0;
  let monthlySeconds = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  const presetMap = new Map<
    string,
    {count: number; totalSeconds: number; ratingSum: number; ratingCount: number}
  >();

  for (const session of sessions) {
    const dur = Math.max(0, session.durationSeconds);
    totalListeningSeconds += dur;
    if (session.completed) {
      completedFocusSessions += 1;
    }

    const ts = new Date(session.completedAt).getTime();
    if (!Number.isNaN(ts)) {
      if (ts >= todayStart) todaySeconds += dur;
      if (ts >= weekStart) weeklySeconds += dur;
      if (ts >= monthStart) monthlySeconds += dur;
    }

    if (session.concentrationRating !== null && session.concentrationRating >= 1) {
      ratingSum += session.concentrationRating;
      ratingCount += 1;
    }

    const key = session.presetName || 'Custom Session';
    const existing = presetMap.get(key) ?? {
      count: 0,
      totalSeconds: 0,
      ratingSum: 0,
      ratingCount: 0,
    };
    existing.count += 1;
    existing.totalSeconds += dur;
    if (session.concentrationRating !== null && session.concentrationRating >= 1) {
      existing.ratingSum += session.concentrationRating;
      existing.ratingCount += 1;
    }
    presetMap.set(key, existing);
  }

  const topPresets = Array.from(presetMap.entries())
    .map(([presetName, stat]) => ({
      presetName,
      count: stat.count,
      totalSeconds: stat.totalSeconds,
      avgRating:
        stat.ratingCount > 0 ? Math.round((stat.ratingSum / stat.ratingCount) * 10) / 10 : null,
    }))
    .sort((a, b) => b.count - a.count || b.totalSeconds - a.totalSeconds)
    .slice(0, 6);

  return {
    totalListeningSeconds,
    completedFocusSessions,
    totalSessions: sessions.length,
    todaySeconds,
    weeklySeconds,
    monthlySeconds,
    averageConcentrationRating:
      ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
    topPresets,
  };
}

export function buildTimeSeriesData(
  sessions: SessionRecord[],
  range: 'daily' | 'weekly' | 'monthly',
  now: Date = new Date()
): TimeSeriesPoint[] {
  const today = startOfDay(now);

  if (range === 'daily') {
    // Last 7 days
    const points: TimeSeriesPoint[] = [];
    for (let i = 6; i >= 0; i--) {
      const dayDate = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
      const nextDay = new Date(dayDate.getTime() + 24 * 60 * 60 * 1000);
      const label = dayDate.toLocaleDateString('en-US', {weekday: 'short', day: 'numeric'});
      let secs = 0;
      let count = 0;
      for (const s of sessions) {
        const ts = new Date(s.completedAt).getTime();
        if (ts >= dayDate.getTime() && ts < nextDay.getTime()) {
          secs += s.durationSeconds;
          count += 1;
        }
      }
      points.push({label, minutes: Math.round(secs / 60), sessions: count});
    }
    return points;
  }

  if (range === 'weekly') {
    // Last 6 weeks
    const points: TimeSeriesPoint[] = [];
    for (let w = 5; w >= 0; w--) {
      const weekEnd = new Date(today.getTime() + 24 * 60 * 60 * 1000 - w * 7 * 24 * 60 * 60 * 1000);
      const weekStart = new Date(weekEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
      const label = `Wk ${weekStart.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}`;
      let secs = 0;
      let count = 0;
      for (const s of sessions) {
        const ts = new Date(s.completedAt).getTime();
        if (ts >= weekStart.getTime() && ts < weekEnd.getTime()) {
          secs += s.durationSeconds;
          count += 1;
        }
      }
      points.push({label, minutes: Math.round(secs / 60), sessions: count});
    }
    return points;
  }

  // Monthly: last 6 calendar months
  const points: TimeSeriesPoint[] = [];
  for (let m = 5; m >= 0; m--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
    const label = monthStart.toLocaleDateString('en-US', {month: 'short', year: '2-digit'});
    let secs = 0;
    let count = 0;
    for (const s of sessions) {
      const ts = new Date(s.completedAt).getTime();
      if (ts >= monthStart.getTime() && ts < monthEnd.getTime()) {
        secs += s.durationSeconds;
        count += 1;
      }
    }
    points.push({label, minutes: Math.round(secs / 60), sessions: count});
  }
  return points;
}

export function buildPresetRatingComparison(sessions: SessionRecord[]): PresetRatingSummary[] {
  const map = new Map<string, {sum: number; count: number; totalSec: number}>();
  for (const s of sessions) {
    if (s.concentrationRating === null || s.concentrationRating < 1) continue;
    const key = s.presetName || 'Custom Session';
    const entry = map.get(key) ?? {sum: 0, count: 0, totalSec: 0};
    entry.sum += s.concentrationRating;
    entry.count += 1;
    entry.totalSec += s.durationSeconds;
    map.set(key, entry);
  }
  return Array.from(map.entries())
    .map(([presetName, data]) => ({
      presetName,
      averageRating: Math.round((data.sum / data.count) * 100) / 100,
      ratedSessions: data.count,
      totalMinutes: Math.round(data.totalSec / 60),
    }))
    .sort((a, b) => b.averageRating - a.averageRating);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sessionsToCsv(sessions: SessionRecord[]): string {
  const headers = [
    'ID',
    'Started At',
    'Completed At',
    'Duration (min)',
    'Completed',
    'Task Name',
    'Preset',
    'Mode',
    'Beat Frequency (Hz)',
    'Carrier Frequency (Hz)',
    'Ambient Sounds',
    'Self-Reported Rating (1-5)',
  ];

  const rows = sessions.map((s) =>
    [
      s.id,
      s.startedAt,
      s.completedAt,
      (s.durationSeconds / 60).toFixed(1),
      s.completed ? 'Yes' : 'Partial',
      s.taskName,
      s.presetName,
      s.mode,
      s.beatFrequency.toFixed(1),
      s.carrierFrequency.toFixed(1),
      s.ambientSoundsUsed.join('; '),
      s.concentrationRating ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function validateBackupPayload(
  raw: unknown
): {valid: true; data: AppBackupData} | {valid: false; error: string} {
  if (!raw || typeof raw !== 'object') {
    return {valid: false, error: 'Backup file must be a valid JSON object.'};
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'NEUROWAVE' || obj.version !== 1) {
    return {valid: false, error: 'Unrecognized backup format or unsupported schema version.'};
  }
  if (!Array.isArray(obj.presets) || !Array.isArray(obj.sessions)) {
    return {valid: false, error: 'Backup is missing presets or sessions arrays.'};
  }
  if (!obj.preferences || typeof obj.preferences !== 'object') {
    return {valid: false, error: 'Backup is missing user preferences.'};
  }

  for (const preset of obj.presets as AudioPreset[]) {
    if (
      typeof preset?.id !== 'string' ||
      typeof preset?.name !== 'string' ||
      typeof preset?.beatFrequency !== 'number' ||
      typeof preset?.carrierFrequency !== 'number'
    ) {
      return {valid: false, error: 'One or more preset records in backup are malformed.'};
    }
  }

  for (const session of obj.sessions as SessionRecord[]) {
    if (
      typeof session?.id !== 'string' ||
      typeof session?.durationSeconds !== 'number' ||
      typeof session?.completedAt !== 'string'
    ) {
      return {valid: false, error: 'One or more session records in backup are malformed.'};
    }
  }

  return {valid: true, data: raw as AppBackupData};
}
