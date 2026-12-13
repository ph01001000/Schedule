import React, { useEffect, useState } from 'react';
import { formatTerminalTimestamp, getDayKeyFromDate } from '../utils/ascii';
import { DaySchedule, ActiveTab } from '../types';
import { AppTheme, THEME_META, getNextTheme } from '../data/themeStore';
import { getCustomShortcuts } from '../data/shortcutStore';

interface HeaderProps {
  activeView: ActiveTab;
  setActiveView: (view: ActiveTab) => void;
  selectedDay: string;
  setSelectedDay: (day: string) => void;
  schedules: Record<string, DaySchedule>;
  theme: AppTheme;
  onToggleTheme: () => void;
  onOpenTemplates?: () => void;
  onOpenBackup?: () => void;
  onOpenTutorial?: () => void;
  onOpenBulkIngest?: () => void;
  onOpenSettings?: () => void;
  onOpenShortcuts?: () => void;
  onQuickDriveSync?: () => void;
  isSyncing?: boolean;
  syncCode?: string;
}

export function Header({
  activeView,
  setActiveView,
  selectedDay,
  schedules,
  theme,
  onToggleTheme,
  onOpenBulkIngest,
  onOpenSettings,
  onOpenShortcuts,
  onQuickDriveSync,
  isSyncing,
  syncCode,
}: HeaderProps) {
  const [timeStr, setTimeStr] = useState<string>(formatTerminalTimestamp());
  const todayKey = getDayKeyFromDate();
  const currentSchedule = schedules[selectedDay] || schedules[todayKey];

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeStr(formatTerminalTimestamp());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const navItems: { id: ActiveTab; keyNum: string; label: string }[] = [
    { id: 'tracker', keyNum: '1', label: '_TIMELINE_TRACKER' },
    { id: 'todos', keyNum: '2', label: '_TODO_LIST' },
    { id: 'hierarchy', keyNum: '3', label: '_HIERARCHY_METRICS' },
    { id: 'task_audit', keyNum: '4', label: '_TASK_TIME_AUDIT' },
    { id: 'habits', keyNum: '5', label: '_HABIT_STREAKS' },
  ];

  return (
    <header className="rt-topbar p-4 mb-6 font-mono">
      {/* Top utility row: Brand + Sync + Day badge */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center rt-dashed-b pb-3.5 mb-3.5 gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="rt-brand text-2xl font-bold tracking-wider inline-flex items-center gap-1.5 text-[var(--rt-text)]">
              <span>ROUTINE_TRACKER</span>
              <span className="rt-brand-badge text-lg">.SH</span>
            </h1>
          </div>
          <p className="text-[11px] rt-muted">
            BUILD: 2026.09.03 // <span className="rt-text-accent font-semibold">SYSTEM_SCHEDULER</span>
          </p>
        </div>

        {/* Top Direct Cloud Sync & Status */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {onQuickDriveSync && (
            <button
              onClick={onQuickDriveSync}
              disabled={isSyncing}
              className="rt-btn-primary px-3.5 py-1.5 text-xs cursor-pointer uppercase font-black flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
              title={`Google Drive Cloud Sync: Choose Fetch from Cloud or Upload to Cloud (Code: ${syncCode || 'ACTIVE'})`}
            >
              {isSyncing ? (
                <>
                  <span className="inline-block w-2 h-2 bg-current animate-ping" />
                  <span>SYNCING...</span>
                </>
              ) : (
                <>
                  <span className="text-sm leading-none font-bold">⇅</span>
                  <span>SYNC</span>
                  {syncCode && (
                    <span className="rt-sync-code-badge px-1.5 py-0.5 text-[10px] font-mono tracking-wider">
                      {syncCode}
                    </span>
                  )}
                </>
              )}
            </button>
          )}

          <div className="text-left md:text-right flex flex-col md:items-end">
            <div className="rt-recess px-3 py-1 font-bold text-xs uppercase tracking-wide inline-flex items-center gap-2">
              <span className="rt-text-accent">
                {currentSchedule?.dayName?.toUpperCase() || 'MONDAY'}
              </span>
              <span className="rt-muted">//</span>
              <span className="text-[var(--rt-text)]">
                {currentSchedule?.code || 'DAY'} ({currentSchedule?.categoryLabel?.toUpperCase() || 'ROUTINE'})
              </span>
            </div>
            <div className="text-[10px] mt-1.5 rt-muted uppercase tracking-widest flex items-center gap-2">
              <span className="rt-text-active font-bold">READY</span>
              <span>//</span>
              <span>{timeStr}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation tabs row: [1] through [5] + Utility Controls + Quick Theme Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Views">
          {navItems.map((tab) => {
            const isActive = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`px-2.5 py-1 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isActive ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                <kbd className="rt-kbd">{tab.keyNum}</kbd>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenBulkIngest && (
            <button
              onClick={onOpenBulkIngest}
              className="rt-btn-accent px-2.5 py-1 text-xs cursor-pointer uppercase font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Bulk Multi-Line Task Ingest with 24H time blocks and recurrence tags"
            >
              <span>+ BULK INGEST</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="rt-btn-subtle px-2.5 py-1 text-xs cursor-pointer uppercase font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Open System Settings Console (Hotkey: S)"
            >
              <kbd className="rt-kbd">S</kbd>
              <span>SETTINGS</span>
            </button>
          )}

          {onOpenShortcuts && (
            <button
              onClick={onOpenShortcuts}
              className="rt-btn-subtle px-2.5 py-1 text-xs cursor-pointer uppercase font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="View all Keyboard Shortcuts (Hotkey: K)"
            >
              <kbd className="rt-kbd">K</kbd>
              <span>KEYS</span>
            </button>
          )}

          {/* Top Quick Theme Toggle */}
          {(() => {
            const themeKey = (getCustomShortcuts().cycle_theme || 'm').toUpperCase();
            return (
              <button
                type="button"
                onClick={onToggleTheme}
                className="rt-btn-subtle px-2.5 py-1 text-xs cursor-pointer uppercase font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title={`Switch theme to ${THEME_META[getNextTheme(theme)].name} (Hotkey: ${themeKey})`}
              >
                <kbd className="rt-kbd">{themeKey === ' ' ? 'SPACE' : themeKey}</kbd>
                <span
                  className="inline-block w-2 h-2 shrink-0"
                  style={{
                    backgroundColor: THEME_META[theme].swatchColor,
                  }}
                />
                <span>THEME: {THEME_META[theme].shortLabel}</span>
              </button>
            );
          })()}
        </div>
      </div>
    </header>
  );
}
