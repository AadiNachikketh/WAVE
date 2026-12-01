import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPresetRatingComparison,
  buildTimeSeriesData,
  computeDashboardMetrics,
  sessionsToCsv,
  validateBackupPayload,
} from './analytics';
import {generateInitialSeedSessions} from './seedData';
import {BUILT_IN_PRESETS, DEFAULT_PREFERENCES} from './presets';

test('computeDashboardMetrics calculates totals, today/week/month and top presets', () => {
  const ref = new Date('2026-06-15T14:00:00.000Z');
  const sessions = generateInitialSeedSessions(ref);
  const metrics = computeDashboardMetrics(sessions, ref);

  assert.equal(metrics.totalSessions, 12);
  assert.equal(metrics.completedFocusSessions, 12);
  assert.equal(metrics.todaySeconds, 1500);
  assert.ok(metrics.weeklySeconds >= metrics.todaySeconds);
  assert.ok(metrics.monthlySeconds >= metrics.weeklySeconds);
  assert.ok(metrics.topPresets.length > 0);
  assert.ok(
    metrics.averageConcentrationRating !== null &&
      metrics.averageConcentrationRating >= 1 &&
      metrics.averageConcentrationRating <= 5
  );
});

test('buildTimeSeriesData returns expected bucket counts for daily, weekly, and monthly views', () => {
  const ref = new Date('2026-06-15T14:00:00.000Z');
  const sessions = generateInitialSeedSessions(ref);

  assert.equal(buildTimeSeriesData(sessions, 'daily', ref).length, 7);
  assert.equal(buildTimeSeriesData(sessions, 'weekly', ref).length, 6);
  assert.equal(buildTimeSeriesData(sessions, 'monthly', ref).length, 6);
});

test('buildPresetRatingComparison averages self-reported ratings accurately', () => {
  const ref = new Date('2026-06-15T14:00:00.000Z');
  const sessions = generateInitialSeedSessions(ref);
  const comparison = buildPresetRatingComparison(sessions);

  assert.ok(comparison.length >= 4);
  const deepFocus = comparison.find((c) => c.presetName === 'Deep Focus');
  assert.ok(deepFocus);
  assert.equal(deepFocus.averageRating, 5);
  assert.equal(deepFocus.ratedSessions, 2);
});

test('sessionsToCsv serializes headers and escapes commas safely', () => {
  const ref = new Date('2026-06-15T14:00:00.000Z');
  const sessions = generateInitialSeedSessions(ref).slice(0, 1);
  sessions[0].taskName = 'Notes, Review & Summary';
  const csv = sessionsToCsv(sessions);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes('Beat Frequency (Hz)'));
  assert.ok(lines[1].includes('"Notes, Review & Summary"'));
});

test('validateBackupPayload accepts valid NEUROWAVE backup and rejects malformed payloads', () => {
  const validPayload = {
    version: 1,
    exportedAt: '2026-06-15T14:00:00.000Z',
    app: 'NEUROWAVE',
    presets: BUILT_IN_PRESETS,
    sessions: generateInitialSeedSessions(new Date('2026-06-15T14:00:00.000Z')),
    preferences: DEFAULT_PREFERENCES,
  };

  assert.equal(validateBackupPayload(validPayload).valid, true);
  assert.equal(validateBackupPayload({app: 'OTHER', version: 1}).valid, false);
  assert.equal(validateBackupPayload(null).valid, false);
});
