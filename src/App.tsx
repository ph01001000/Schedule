import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { TrackerView } from './components/TrackerView';
import { TodoListView } from './components/TodoListView';
import { HierarchicalMetricsView } from './components/HierarchicalMetricsView';
import { TaskTimeAuditView } from './components/TaskTimeAuditView';
import { HabitTrackerView } from './components/HabitTrackerView';
import { BackupManagerModal } from './components/BackupManagerModal';
import { SystemWalkthroughModal } from './components/SystemWalkthroughModal';
import { RoutineTemplatesModal } from './components/RoutineTemplatesModal';
import { SyncChoiceModal } from './components/SyncChoiceModal';
import { BulkIngestModal } from './components/BulkIngestModal';
import { SettingsModal } from './components/SettingsModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { RoutineTemplate } from './data/scheduleTemplates';
import { getDayKeyFromDate } from './utils/ascii';
import {
  loadSchedules,
  saveSchedules,
  loadHierarchyHistory,
  saveHierarchyHistory,
  purgeAllDataAndStartClean,
} from './data/historyStore';
import {
  checkAndRunNightlyAutoBackup,
  createSnapshot,
  saveSnapshotToList,
  parseAndValidateBackupJson,
  restoreAllCompletedMap,
  SystemSnapshot,
} from './data/backupStore';
import {
  getVaultScriptUrl,
  saveToDriveVault,
  loadFromDriveVault,
  getOrCreateSyncCode,
  setStoredSyncCode,
  getLocalLastModified,
  setLocalLastModified,
  setVaultLastSync,
  getVaultLastSync,
} from './services/driveVaultService';
import { getCustomShortcuts, isMatchingKey } from './data/shortcutStore';
import {
  AppTheme,
  THEME_META,
  getNextTheme,
  loadTheme,
  saveTheme,
  applyThemeToDocument,
} from './data/themeStore';
import {
  loadUserName,
  saveUserName,
  getDisplayUserName,
} from './data/userProfileStore';
import { ActiveTab, DaySchedule, MonthLogRecord } from './types';

export default function App() {
  const [theme, setTheme] = useState<AppTheme>(() => loadTheme());
  const [userName, setUserName] = useState<string>(() => loadUserName());
  const [activeView, setActiveView] = useState<ActiveTab>('tracker');
  const [selectedDay, setSelectedDay] = useState<string>(() => getDayKeyFromDate());
  const [isBackupOpen, setIsBackupOpen] = useState<boolean>(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState<boolean>(false);
  const [isBulkIngestOpen, setIsBulkIngestOpen] = useState<boolean>(false);
  const [isSyncChoiceOpen, setIsSyncChoiceOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('routine_tracker_tutorial_seen_v1') !== 'true';
    } catch {
      return false;
    }
  });
  const [isQuickSyncing, setIsQuickSyncing] = useState<boolean>(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [syncCode, setSyncCode] = useState<string>(() => getOrCreateSyncCode());
  const [dataRevision, setDataRevision] = useState<number>(0);

  // Persistent schedules state
  const [schedules, setSchedules] = useState<Record<string, DaySchedule>>(() => {
    return loadSchedules();
  });

  // Persistent hierarchical history state
  const [history, setHistory] = useState<MonthLogRecord[]>(() => {
    return loadHierarchyHistory();
  });

  // Sync theme attribute on document root
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const handleSetTheme = (nextTheme: AppTheme) => {
    setTheme(nextTheme);
    saveTheme(nextTheme);
  };

  const handleToggleTheme = () => {
    handleSetTheme(getNextTheme(theme));
  };

  const handleSetUserName = (nextName: string) => {
    const saved = saveUserName(nextName);
    setUserName(saved);
  };

  // Check and run automatic nightly backup when user uses app at night
  useEffect(() => {
    checkAndRunNightlyAutoBackup(schedules, history);
  }, [schedules, history]);

  const handleUpdateSchedules = (newSchedules: Record<string, DaySchedule>) => {
    setSchedules(newSchedules);
    saveSchedules(newSchedules);
    setLocalLastModified();
  };

  const handleRefreshHistory = () => {
    setHistory(loadHierarchyHistory());
  };

  const handlePurgeAndStartClean = () => {
    const { cleanSchedules, cleanHistory } = purgeAllDataAndStartClean();
    setSchedules(cleanSchedules);
    setHistory(cleanHistory);
    setLocalLastModified();
    setDataRevision((r) => r + 1);
    setSyncToast('[CLEAN SLATE]: All placeholder data purged. System reset to zero baseline.');
    setTimeout(() => setSyncToast(null), 5000);
  };

  const handleApplyTemplate = (template: RoutineTemplate) => {
    const newSchedules = template.getSchedules();
    setSchedules(newSchedules);
    saveSchedules(newSchedules);
    setLocalLastModified();
    setSyncToast(`[TEMPLATE APPLIED]: "${template.name}" active (${template.badge}).`);
    setTimeout(() => setSyncToast(null), 5000);
  };

  const handleRestoreSystem = (
    newSchedules: Record<string, DaySchedule>,
    newHistory: MonthLogRecord[],
    restoredIso?: string
  ) => {
    setSchedules(newSchedules);
    saveSchedules(newSchedules);
    setHistory(newHistory);
    saveHierarchyHistory(newHistory);
    if (restoredIso) {
      setLocalLastModified(restoredIso);
    }
    setTheme(loadTheme());
    setUserName(loadUserName());
    setDataRevision((r) => r + 1);
  };

  // Two-Option Google Drive Sync: User directly chooses Fetch (Pull) or Upload (Push)
  const handleFetchFromCloud = async () => {
    const webhookUrl = getVaultScriptUrl();
    if (!webhookUrl) {
      setIsSyncChoiceOpen(true);
      setSyncToast('[DRIVE SETUP REQUIRED] Please paste your Google Apps Script Webhook URL.');
      setTimeout(() => setSyncToast(null), 5000);
      return;
    }

    setIsQuickSyncing(true);
    setSyncToast(`[FETCHING FROM CLOUD...] Downloading Code: ${syncCode}`);
    try {
      const remoteData = await loadFromDriveVault(syncCode);
      const rawJson = typeof remoteData === 'string' ? remoteData : JSON.stringify(remoteData);
      const cloudSnapshot = parseAndValidateBackupJson(rawJson);

      // Create safety snapshot in local archive before pulling
      const safetySnap = createSnapshot(schedules, history, 'manual');
      saveSnapshotToList(safetySnap);

      // Apply cloud snapshot
      if (cloudSnapshot.completedMap) {
        restoreAllCompletedMap(cloudSnapshot.completedMap);
      }
      handleRestoreSystem(cloudSnapshot.schedules, cloudSnapshot.history || [], cloudSnapshot.createdAt);
      setStoredSyncCode(syncCode);
      setVaultLastSync(cloudSnapshot.createdAt);

      const timeStr =
        cloudSnapshot.displayDate ||
        new Date(cloudSnapshot.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSyncToast(`[✓ FETCHED FROM CLOUD]: Updated to ${timeStr} version!`);
      setTimeout(() => setSyncToast(null), 5000);
    } catch (err: unknown) {
      console.error('Fetch error:', err);
      const msg = err instanceof Error ? err.message : 'Fetch from Google Drive failed.';
      setSyncToast(`FETCH FAILED: ${msg}`);
      setTimeout(() => setSyncToast(null), 6000);
      throw err;
    } finally {
      setIsQuickSyncing(false);
    }
  };

  const handleUploadToCloud = async () => {
    const webhookUrl = getVaultScriptUrl();
    if (!webhookUrl) {
      setIsSyncChoiceOpen(true);
      setSyncToast('[DRIVE SETUP REQUIRED] Please paste your Google Apps Script Webhook URL.');
      setTimeout(() => setSyncToast(null), 5000);
      return;
    }

    setIsQuickSyncing(true);
    setSyncToast(`[UPLOADING TO CLOUD...] Saving to Code: ${syncCode}`);
    try {
      const currentSnap = createSnapshot(schedules, history, 'manual');
      const result = await saveToDriveVault(currentSnap, syncCode);
      saveSnapshotToList(currentSnap);
      setLocalLastModified(result.updatedAt || currentSnap.createdAt);
      setVaultLastSync(result.updatedAt || currentSnap.createdAt);
      setSyncCode(result.code);
      setStoredSyncCode(result.code);

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSyncToast(`[✓ UPLOADED TO CLOUD: ${timeStr}]: Saved under Code ${result.code}!`);
      setTimeout(() => setSyncToast(null), 5000);
    } catch (err: unknown) {
      console.error('Upload error:', err);
      const msg = err instanceof Error ? err.message : 'Upload to Google Drive failed.';
      setSyncToast(`UPLOAD FAILED: ${msg}`);
      setTimeout(() => setSyncToast(null), 6000);
      throw err;
    } finally {
      setIsQuickSyncing(false);
    }
  };

  const handleSetSyncCode = (newCode: string) => {
    setSyncCode(newCode);
    setStoredSyncCode(newCode);
  };

  const isAnyModalOpen =
    isSettingsOpen ||
    isSyncChoiceOpen ||
    isShortcutsOpen ||
    isBulkIngestOpen ||
    isTemplatesOpen ||
    isBackupOpen ||
    isCategoryManagerOpen ||
    isTutorialOpen;

  // Keyboard shortcut listener for terminal-style navigation and global actions
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

      const shortcuts = getCustomShortcuts();

      // Universal ESC Key Handler: Blurs input and closes any active modal
      if (e.key === 'Escape') {
        if (isInput) {
          target.blur();
        }
        e.preventDefault();

        if (isSettingsOpen) { setIsSettingsOpen(false); return; }
        if (isSyncChoiceOpen) { setIsSyncChoiceOpen(false); return; }
        if (isShortcutsOpen) { setIsShortcutsOpen(false); return; }
        if (isBulkIngestOpen) { setIsBulkIngestOpen(false); return; }
        if (isTemplatesOpen) { setIsTemplatesOpen(false); return; }
        if (isBackupOpen) { setIsBackupOpen(false); return; }
        if (isCategoryManagerOpen) { setIsCategoryManagerOpen(false); return; }
        if (isTutorialOpen) { setIsTutorialOpen(false); return; }
        return;
      }

      // Ignore other hotkeys when user is actively typing inside an input element or holding modifier keys
      if (isInput || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      // If Settings is open: open_settings key closes it
      if (isSettingsOpen) {
        if (isMatchingKey(e.key, shortcuts.open_settings)) {
          e.preventDefault();
          setIsSettingsOpen(false);
        }
        return;
      }

      // If Sync Choice is open: open_sync key closes it
      if (isSyncChoiceOpen) {
        if (isMatchingKey(e.key, shortcuts.open_sync)) {
          e.preventDefault();
          setIsSyncChoiceOpen(false);
        }
        return;
      }

      // If Cheatsheet is open: open_shortcuts key closes it
      if (isShortcutsOpen) {
        if (isMatchingKey(e.key, shortcuts.open_shortcuts) || e.key === '?') {
          e.preventDefault();
          setIsShortcutsOpen(false);
        }
        return;
      }

      // If any other modal is open: return to avoid triggering background hotkeys
      if (isBulkIngestOpen || isTemplatesOpen || isBackupOpen || isCategoryManagerOpen || isTutorialOpen) {
        return;
      }

      // --- When NO modal is open ---
      // Cheat sheet overlay toggle
      if (isMatchingKey(e.key, shortcuts.open_shortcuts) || e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen(true);
        return;
      }

      // Navigation: Tracker, Todos, Hierarchy, Audit, Habits
      if (isMatchingKey(e.key, shortcuts.nav_tracker)) setActiveView('tracker');
      if (isMatchingKey(e.key, shortcuts.nav_todos)) setActiveView('todos');
      if (isMatchingKey(e.key, shortcuts.nav_hierarchy)) setActiveView('hierarchy');
      if (isMatchingKey(e.key, shortcuts.nav_audit)) setActiveView('task_audit');
      if (isMatchingKey(e.key, shortcuts.nav_habits)) setActiveView('habits');

      // Jump to Today
      if (isMatchingKey(e.key, shortcuts.jump_today)) {
        const todayKey = getDayKeyFromDate();
        setSelectedDay(todayKey);
        setSyncToast(`[JUMP TO TODAY]: Switched to ${todayKey.toUpperCase()}`);
        setTimeout(() => setSyncToast(null), 3000);
      }

      // Previous Day
      if (isMatchingKey(e.key, shortcuts.prev_day)) {
        const DAYS_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
        const currentIdx = DAYS_ORDER.indexOf(selectedDay);
        const prevIdx = (currentIdx - 1 + 7) % 7;
        const newDay = DAYS_ORDER[prevIdx];
        setSelectedDay(newDay);
      }

      // Next Day
      if (isMatchingKey(e.key, shortcuts.next_day)) {
        const DAYS_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
        const currentIdx = DAYS_ORDER.indexOf(selectedDay);
        const nextIdx = (currentIdx + 1) % 7;
        const newDay = DAYS_ORDER[nextIdx];
        setSelectedDay(newDay);
      }

      // Open Settings Console
      if (isMatchingKey(e.key, shortcuts.open_settings)) {
        e.preventDefault();
        setIsSettingsOpen(true);
      }

      // Bulk Ingest
      if (isMatchingKey(e.key, shortcuts.bulk_ingest)) {
        e.preventDefault();
        setIsBulkIngestOpen(true);
      }

      // Open Cloud Sync Menu
      if (isMatchingKey(e.key, shortcuts.open_sync)) {
        e.preventDefault();
        setIsSyncChoiceOpen(true);
      }

      // Cycle Theme (Obsidian -> Crimson -> Mono)
      if (isMatchingKey(e.key, shortcuts.cycle_theme)) {
        e.preventDefault();
        setTheme((prev) => {
          const next = getNextTheme(prev);
          saveTheme(next);
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedDay,
    isSettingsOpen,
    isBulkIngestOpen,
    isShortcutsOpen,
    isSyncChoiceOpen,
    isTemplatesOpen,
    isBackupOpen,
    isCategoryManagerOpen,
    isTutorialOpen,
  ]);

  return (
    <div className="min-h-screen rt-shell flex flex-col p-4 md:p-8">
      <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col">
        {/* Fixed top editorial header */}
        <Header
          activeView={activeView}
          setActiveView={setActiveView}
          selectedDay={selectedDay}
          setSelectedDay={setSelectedDay}
          schedules={schedules}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onOpenBulkIngest={() => setIsBulkIngestOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          onQuickDriveSync={() => setIsSyncChoiceOpen(true)}
          isSyncing={isQuickSyncing}
          syncCode={syncCode}
        />

        {/* Global Sync Notification Banner */}
        {syncToast && (
          <div className="mb-4 rt-toast p-3 text-xs font-bold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rt-sec-dot animate-pulse" />
              <span>{syncToast}</span>
            </div>
            <button
              onClick={() => setSyncToast(null)}
              className="text-[10px] uppercase font-black px-2 py-0.5 rt-btn-subtle cursor-pointer"
            >
              [DISMISS]
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 w-full pb-8">
          <div key={dataRevision}>
            {activeView === 'tracker' && (
              <TrackerView
                selectedDay={selectedDay}
                setSelectedDay={setSelectedDay}
                schedules={schedules}
                onUpdateSchedules={handleUpdateSchedules}
                onRefreshHistory={handleRefreshHistory}
                onOpenTemplates={() => setIsTemplatesOpen(true)}
                onOpenBulkIngest={() => setIsBulkIngestOpen(true)}
                isAnyModalOpen={isAnyModalOpen}
              />
            )}

            {activeView === 'todos' && (
              <TodoListView />
            )}

            {activeView === 'hierarchy' && (
              <HierarchicalMetricsView
                history={history}
                onRefresh={handleRefreshHistory}
              />
            )}

            {activeView === 'task_audit' && (
              <TaskTimeAuditView
                schedules={schedules}
                history={history}
                onRefresh={handleRefreshHistory}
                onUpdateSchedules={handleUpdateSchedules}
              />
            )}

            {activeView === 'habits' && (
              <HabitTrackerView />
            )}
          </div>
        </main>

        {/* Bulk Ingest Modal */}
        <BulkIngestModal
          isOpen={isBulkIngestOpen}
          onClose={() => setIsBulkIngestOpen(false)}
          selectedDay={selectedDay}
          schedules={schedules}
          onUpdateSchedules={handleUpdateSchedules}
          onRefreshHistory={handleRefreshHistory}
        />

        {/* Routine Templates & Slate Manager Modal */}
        <RoutineTemplatesModal
          isOpen={isTemplatesOpen}
          onClose={() => setIsTemplatesOpen(false)}
          schedules={schedules}
          onApplyTemplate={handleApplyTemplate}
        />

        {/* Backup & Persistence Modal */}
        <BackupManagerModal
          isOpen={isBackupOpen}
          onClose={() => setIsBackupOpen(false)}
          schedules={schedules}
          history={history}
          onRestoreSystem={handleRestoreSystem}
          onPurgeAndStartClean={handlePurgeAndStartClean}
        />

        {/* First-Time User System Walkthrough & Interactive Guide Modal */}
        <SystemWalkthroughModal
          isOpen={isTutorialOpen}
          onClose={() => setIsTutorialOpen(false)}
          userName={userName}
          onChangeUserName={handleSetUserName}
          theme={theme}
          onSetTheme={handleSetTheme}
          onPurgeAndStartClean={handlePurgeAndStartClean}
        />

        {/* Two-Option Google Drive Sync Dispatch Modal */}
        <SyncChoiceModal
          isOpen={isSyncChoiceOpen}
          onClose={() => setIsSyncChoiceOpen(false)}
          syncCode={syncCode}
          onSetSyncCode={handleSetSyncCode}
          onFetchFromCloud={handleFetchFromCloud}
          onUploadToCloud={handleUploadToCloud}
          isBusy={isQuickSyncing}
          lastSyncTime={getVaultLastSync()}
        />

        {/* Centered Tabbed System Settings Console */}
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          schedules={schedules}
          history={history}
          theme={theme}
          onSetTheme={handleSetTheme}
          userName={userName}
          onSetUserName={handleSetUserName}
          onApplyTemplate={handleApplyTemplate}
          onRestoreSystem={handleRestoreSystem}
          onPurgeAndStartClean={handlePurgeAndStartClean}
          onRefreshHistory={handleRefreshHistory}
          onOpenTutorial={() => {
            setIsSettingsOpen(false);
            setIsTutorialOpen(true);
          }}
        />

        {/* Global Category Manager Modal */}
        <CategoryManagerModal
          isOpen={isCategoryManagerOpen}
          onClose={() => setIsCategoryManagerOpen(false)}
        />

        {/* Keyboard Shortcuts Cheat Sheet Overlay Modal */}
        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
        />

        {/* Editorial Aesthetic Footer */}
        <footer className="mt-8 pt-4 border-t border-[var(--rt-border)] flex flex-col md:flex-row justify-between items-start md:items-end text-[10px] tracking-widest rt-muted gap-2">
          <div>USER: {getDisplayUserName(userName)}</div>
          <button
            type="button"
            onClick={() => setIsShortcutsOpen(true)}
            className="hover:text-[var(--rt-text)] cursor-pointer text-left transition-colors"
            title="Click to view all keyboard shortcuts (Hotkey: K)"
          >
            HOTKEYS: [1] TRACKER  [2] TODOS  [3] HIERARCHY  [4] TASK_AUDIT  [5] HABITS  [K] CHEAT_SHEET
          </button>
          <div>LOC: 127.0.0.1 // THEME: {THEME_META[theme].shortLabel}</div>
          <div className="font-bold rt-text-active">_ CMD: READY</div>
        </footer>
      </div>
    </div>
  );
}
