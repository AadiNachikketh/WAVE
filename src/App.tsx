import React from 'react';
import {Menu, Moon, Sun, X} from 'lucide-react';
import {StudioProvider, useStudio} from './context/StudioContext';
import {NAV_ITEMS, Sidebar} from './components/Sidebar';
import {MiniPlayer} from './components/MiniPlayer';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {DashboardPage} from './pages/DashboardPage';
import {WaveGeneratorPage} from './pages/WaveGeneratorPage';
import {AmbientMixerPage} from './pages/AmbientMixerPage';
import {FocusStudioPage} from './pages/FocusStudioPage';
import {PresetsPage} from './pages/PresetsPage';
import {SessionHistoryPage} from './pages/SessionHistoryPage';
import {AnalyticsPage} from './pages/AnalyticsPage';
import {AudioExportPage} from './pages/AudioExportPage';
import {LearnPage} from './pages/LearnPage';
import {SettingsPage} from './pages/SettingsPage';

const StudioShell: React.FC = () => {
  const {
    route,
    setMobileNavOpen,
    preferences,
    toggleTheme,
    toasts,
    dismissToast,
  } = useStudio();

  const currentNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0];

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage />;
      case 'generator':
        return <WaveGeneratorPage />;
      case 'ambient':
        return <AmbientMixerPage />;
      case 'focus':
        return <FocusStudioPage />;
      case 'presets':
        return <PresetsPage />;
      case 'history':
        return <SessionHistoryPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'export':
        return <AudioExportPage />;
      case 'learn':
        return <LearnPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <div className="relative flex min-h-screen bg-[#F4F6FB] dark:bg-[#060913] text-slate-900 dark:text-slate-100">
      {/* Lightweight ambient luminance in dark mode (zero heavy CSS blur filters) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-0 dark:opacity-100 transition-opacity duration-300 bg-[radial-gradient(ellipse_60%_45%_at_30%_0%,rgba(139,92,246,0.11),transparent_70%),radial-gradient(ellipse_50%_40%_at_85%_100%,rgba(6,182,212,0.09),transparent_70%)]"
      />

      {/* Collapsible Sidebar Navigation */}
      <Sidebar />

      {/* Right Workspace Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col min-h-screen">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-[#060913]/85 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.07]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                NEUROWAVE
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="truncate font-semibold text-slate-900 dark:text-white">
                {currentNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                preferences.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Page Content */}
        <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 pb-10">
          {renderPage()}
        </main>

        {/* Persistent Mini Audio Player */}
        <MiniPlayer />
      </div>

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Subtle Toast Notifications */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-24 right-4 z-40 flex flex-col gap-2 max-w-sm"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#0F172A] px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 shadow-lg"
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}
