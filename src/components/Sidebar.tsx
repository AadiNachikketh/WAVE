import React from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Clock,
  Download,
  History,
  LayoutDashboard,
  ListMusic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sliders,
  X,
} from 'lucide-react';
import type {AppRoute} from '../types';
import {useStudio} from '../context/StudioContext';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{className?: string}>;
  section: 'Studio' | 'Workspace' | 'Library & Tools';
}

export const NAV_ITEMS: NavItem[] = [
  {id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Studio'},
  {id: 'generator', label: 'Wave Generator', icon: Activity, section: 'Studio'},
  {id: 'ambient', label: 'Ambient Mixer', icon: Sliders, section: 'Studio'},
  {id: 'focus', label: 'Focus Studio', icon: Clock, section: 'Workspace'},
  {id: 'presets', label: 'My Presets', icon: ListMusic, section: 'Workspace'},
  {id: 'history', label: 'Session History', icon: History, section: 'Workspace'},
  {id: 'analytics', label: 'Analytics', icon: BarChart3, section: 'Library & Tools'},
  {id: 'export', label: 'Audio Export', icon: Download, section: 'Library & Tools'},
  {id: 'learn', label: 'Learn', icon: BookOpen, section: 'Library & Tools'},
  {id: 'settings', label: 'Settings', icon: Settings, section: 'Library & Tools'},
];

const SECTIONS: Array<NavItem['section']> = ['Studio', 'Workspace', 'Library & Tools'];

export const Sidebar: React.FC = () => {
  const {
    route,
    setRoute,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
  } = useStudio();

  const handleNavigate = (target: AppRoute) => {
    setRoute(target);
    setMobileNavOpen(false);
  };

  const renderNavList = (collapsed: boolean) => (
    <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
      {SECTIONS.map((section) => {
        const items = NAV_ITEMS.filter((item) => item.section === section);
        return (
          <div key={section}>
            {!collapsed && (
              <p className="px-3 mb-2 text-[11px] font-medium tracking-wide text-slate-500 dark:text-slate-400">
                {section}
              </p>
            )}
            <ul className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                        collapsed ? 'justify-center px-2' : ''
                      } ${
                        active
                          ? 'bg-violet-600/12 text-violet-700 dark:bg-violet-500/18 dark:text-violet-200'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active
                            ? 'text-violet-600 dark:text-cyan-400'
                            : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-slate-200'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200/80 dark:border-white/[0.07] bg-white/85 dark:bg-[#080D1B]/95 backdrop-blur-md transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[250px]'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200/80 dark:border-white/[0.07] px-4 ${
            sidebarCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none"
            >
              <img
                src={`${import.meta.env.BASE_URL}icon.svg`}
                alt="NEUROWAVE emblem"
                className="h-7 w-7 rounded-md shrink-0"
              />
              <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
                NEUROWAVE
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavList(sidebarCollapsed)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white dark:bg-[#080D1B] border-r border-slate-200 dark:border-white/10 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 dark:border-white/[0.07] px-4">
              <div className="flex items-center gap-2.5">
                <img
                  src={`${import.meta.env.BASE_URL}icon.svg`}
                  alt="NEUROWAVE emblem"
                  className="h-7 w-7 rounded-md"
                />
                <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  NEUROWAVE
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(false)}
          </aside>
        </div>
      )}
    </>
  );
};
