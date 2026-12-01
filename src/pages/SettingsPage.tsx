import React, {useRef, useState} from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import {PWAInstallButton} from '../components/PWAInstallButton';

export const SettingsPage: React.FC = () => {
  const {
    preferences,
    setTheme,
    updateAudioSafetySettings,
    updateTimerSettings,
    exportAllDataJson,
    exportSessionsCsv,
    importBackupJson,
    resetAllData,
    presets,
    sessions,
  } = useStudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStatus, setImportStatus] = useState<{ok: boolean; message: string} | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const result = await importBackupJson(text);
    setImportStatus(result);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Studio Settings &amp; Data Management
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize theme, safe audio defaults, timer preferences, offline installation, and local IndexedDB backups.
        </p>
      </div>

      {/* Appearance & Theme */}
      <section className="studio-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Appearance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between dark studio navy and crisp light mode. Saved locally.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.06] p-1 self-start">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-pressed={preferences.theme === 'dark'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                preferences.theme === 'dark'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-pressed={preferences.theme === 'light'}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                preferences.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light Mode
            </button>
          </div>
        </div>
      </section>

      {/* Audio Safety Defaults */}
      <section className="studio-panel rounded-xl p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Audio Comfort &amp; Fade Defaults
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Controls initial startup volume and smooth envelope ramps for safe listening.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label
                htmlFor="settings-default-vol"
                className="font-medium text-slate-700 dark:text-slate-300"
              >
                Startup Volume
              </label>
              <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                {Math.round(preferences.defaultVolume * 100)}%
              </span>
            </div>
            <input
              id="settings-default-vol"
              type="range"
              min={0.05}
              max={0.6}
              step={0.01}
              value={preferences.defaultVolume}
              onChange={(e) =>
                updateAudioSafetySettings({defaultVolume: parseFloat(e.target.value)})
              }
              className="studio-slider w-full"
            />
          </div>

          <div>
            <label
              htmlFor="settings-fade-in"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Fade-In (seconds)
            </label>
            <input
              id="settings-fade-in"
              type="number"
              min={0}
              max={10}
              step={0.5}
              value={preferences.fadeInSeconds}
              onChange={(e) =>
                updateAudioSafetySettings({fadeInSeconds: parseFloat(e.target.value) || 0})
              }
              className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="settings-fade-out"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Fade-Out (seconds)
            </label>
            <input
              id="settings-fade-out"
              type="number"
              min={0}
              max={10}
              step={0.5}
              value={preferences.fadeOutSeconds}
              onChange={(e) =>
                updateAudioSafetySettings({fadeOutSeconds: parseFloat(e.target.value) || 0})
              }
              className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Default Focus Timer Settings */}
      <section className="studio-panel rounded-xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Focus Timer Defaults
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-focus-min"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Default Focus Duration (minutes)
            </label>
            <input
              id="settings-focus-min"
              type="number"
              min={5}
              max={90}
              value={preferences.timerSettings.focusMinutes}
              onChange={(e) =>
                updateTimerSettings({
                  focusMinutes: Math.max(5, Math.min(90, parseInt(e.target.value, 10) || 25)),
                })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="settings-break-min"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Default Break Duration (minutes)
            </label>
            <input
              id="settings-break-min"
              type="number"
              min={1}
              max={30}
              value={preferences.timerSettings.breakMinutes}
              onChange={(e) =>
                updateTimerSettings({
                  breakMinutes: Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 5)),
                })
              }
              className="w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#080D1B] px-3 py-1.5 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Offline PWA & Local Data Backup */}
      <section className="studio-panel rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Local Storage &amp; Backups (IndexedDB)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
              {presets.length} saved presets · {sessions.length} logged sessions · No account required
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportAllDataJson}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export Full Backup (JSON)
          </button>

          <button
            type="button"
            onClick={exportSessionsCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
            Export History (CSV)
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap">
            <Upload className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
            <span>Import Backup (JSON)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileImport(e)}
              className="sr-only"
            />
          </label>
        </div>

        {importStatus && (
          <p
            role="status"
            className={`text-xs font-medium ${
              importStatus.ok
                ? 'text-cyan-700 dark:text-cyan-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {importStatus.message}
          </p>
        )}

        {/* Danger Zone: Reset All Data */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Reset All Application Data
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Clears all custom presets, session history, ratings, and preferences from IndexedDB.
              </p>
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset All Data
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await resetAllData();
                  setConfirmReset(false);
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
