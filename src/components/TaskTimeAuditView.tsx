import React, { useState, useMemo } from 'react';
import { TaskTimeAuditItem, DaySchedule, MonthLogRecord, TaskCategory } from '../types';
import {
  computeTaskTimeAudit,
  formatMinutes,
  adjustTaskAuditTime,
  removeTaskFromAudit,
} from '../data/historyStore';
import { generateAsciiProgressBar } from '../utils/ascii';
import { CategorySelect } from './CategorySelect';
import { CategoryManagerModal } from './CategoryManagerModal';
import { getCategories, getCategoryLabel } from '../data/categoryStore';

interface TaskTimeAuditViewProps {
  schedules: Record<string, DaySchedule>;
  history: MonthLogRecord[];
  onRefresh?: () => void;
  onUpdateSchedules?: (newSchedules: Record<string, DaySchedule>) => void;
}

export function TaskTimeAuditView({
  schedules,
  history,
  onRefresh,
  onUpdateSchedules,
}: TaskTimeAuditViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'time' | 'sessions' | 'alpha'>('time');
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState<number>(0);

  // Direct Time Logging / Editing Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [modalTaskTitle, setModalTaskTitle] = useState<string>('');
  const [modalCategory, setModalCategory] = useState<TaskCategory>('work');
  const [modalTargetMinutes, setModalTargetMinutes] = useState<number>(30);
  const [modalOriginalMinutes, setModalOriginalMinutes] = useState<number>(0);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Task Removal / Purge Modal State
  const [taskPendingRemoval, setTaskPendingRemoval] = useState<TaskTimeAuditItem | null>(null);
  const [removeRecurringSchedule, setRemoveRecurringSchedule] = useState<boolean>(true);

  // Compute all audit records across custom tasks and historical sessions + direct audit adjustments
  const allAuditItems: TaskTimeAuditItem[] = useMemo(() => {
    return computeTaskTimeAudit(schedules, history);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedules, history, localVersion]);

  // Total time across all tasks
  const grandTotalMinutes = useMemo(() => {
    return allAuditItems.reduce((acc, item) => acc + item.totalTimeMinutes, 0);
  }, [allAuditItems]);

  const maxTaskMinutes = useMemo(() => {
    return Math.max(...allAuditItems.map((item) => item.totalTimeMinutes), 1);
  }, [allAuditItems]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const c of getCategories()) {
      set.add(c.id);
    }
    for (const item of allAuditItems) {
      set.add(item.category);
    }
    return ['all', ...Array.from(set)];
  }, [allAuditItems, localVersion]);

  // Filtered and sorted items
  const filteredItems = useMemo(() => {
    return allAuditItems
      .filter((item) => {
        const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
        const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesCategory && matchesSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'time') return b.totalTimeMinutes - a.totalTimeMinutes;
        if (sortBy === 'sessions') return b.totalSessionsCount - a.totalSessionsCount;
        if (sortBy === 'alpha') return a.title.localeCompare(b.title);
        return 0;
      });
  }, [allAuditItems, selectedCategory, searchQuery, sortBy]);

  const handleQuickDirectAdjust = (title: string, category: TaskCategory, deltaMinutes: number) => {
    adjustTaskAuditTime(title, deltaMinutes, category);
    setLocalVersion((v) => v + 1);
    onRefresh?.();
    setToastMessage(`[TIME ADJUSTED] ${deltaMinutes > 0 ? `+${deltaMinutes}m` : `${deltaMinutes}m`} applied to "${title}"`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleOpenAddModal = (initialTitle: string = '', initialCategory: TaskCategory = 'work') => {
    setModalTaskTitle(initialTitle);
    setModalCategory(initialCategory);
    const existing = allAuditItems.find(
      (it) => it.title.trim().toLowerCase() === initialTitle.trim().toLowerCase()
    );
    const existingMinutes = existing?.totalTimeMinutes || 0;
    setModalOriginalMinutes(existingMinutes);
    setModalTargetMinutes(existingMinutes > 0 ? existingMinutes : 30);
    setIsModalOpen(true);
  };

  const handleCommitDirectTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTaskTitle.trim()) return;

    const targetMins = Math.max(0, modalTargetMinutes);
    const delta = targetMins - modalOriginalMinutes;

    if (delta !== 0) {
      adjustTaskAuditTime(modalTaskTitle.trim(), delta, modalCategory);
      setLocalVersion((v) => v + 1);
      onRefresh?.();
      const diffStr = delta > 0 ? `+${delta}m` : `${delta}m`;
      setToastMessage(
        `[TIME COMMITTED] Set to ${formatMinutes(targetMins)} (${diffStr}) for "${modalTaskTitle.trim()}"`
      );
      setTimeout(() => setToastMessage(null), 3500);
    }
    setIsModalOpen(false);
  };

  const handleOpenRemoveModal = (task: TaskTimeAuditItem) => {
    setTaskPendingRemoval(task);
    setRemoveRecurringSchedule(true);
  };

  const handleConfirmRemoveTask = () => {
    if (!taskPendingRemoval) return;

    const { updatedSchedules, totalRemovedMinutes } = removeTaskFromAudit(
      taskPendingRemoval.title,
      schedules,
      { removeRecurring: removeRecurringSchedule }
    );

    if (removeRecurringSchedule && updatedSchedules) {
      onUpdateSchedules?.(updatedSchedules);
    }
    setLocalVersion((v) => v + 1);
    onRefresh?.();

    const hoursRemoved = (totalRemovedMinutes / 60).toFixed(1);
    setToastMessage(
      `[TASK PURGED] "${taskPendingRemoval.title}" wiped completely (-${hoursRemoved}h). Metrics & Audit rebalanced.`
    );
    setTimeout(() => setToastMessage(null), 4500);
    setTaskPendingRemoval(null);
  };

  const handleCopyReport = () => {
    const lines = [
      `=== TASK TIME AUDIT REPORT // PER-TASK ACCUMULATION ===`,
      `TOTAL SYSTEM TIME AUDITED: ${(grandTotalMinutes / 60).toFixed(1)} HOURS`,
      `TOTAL CREATED TASKS: ${allAuditItems.length}`,
      ``,
      ...filteredItems.map((item, idx) => {
        const hours = (item.totalTimeMinutes / 60).toFixed(1);
        const percent = grandTotalMinutes > 0 ? Math.round((item.totalTimeMinutes / grandTotalMinutes) * 100) : 0;
        return `[${idx + 1}] ${item.title.padEnd(35, ' ')} | ${hours.padStart(5, ' ')} hrs (${percent}%) | ${item.completedSessionsCount}/${item.totalSessionsCount} sessions`;
      }),
      `=== END REPORT ===`
    ];

    navigator.clipboard.writeText(lines.join('\n'));
    setCopyStatus('ASCII AUDIT REPORT COPIED TO CLIPBOARD!');
    setTimeout(() => setCopyStatus(null), 3000);
  };

  return (
    <div className="space-y-6 font-mono text-[var(--rt-text)]">
      {/* Header Banner */}
      <div className="rt-pane">
        <div className="rt-sec-head text-xs px-4 py-2 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>_TASK_TIME_AUDIT_METRIC</span>
          </div>
          <span className="text-[10px] uppercase tracking-widest rt-sec-head-sub">
            TOTAL TIME GIVEN TO EACH CREATED TASK
          </span>
        </div>

        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--rt-border)] pb-4">
            <div>
              <div className="text-[10px] tracking-widest rt-muted uppercase">
                PER-TASK DISTRIBUTION AUDIT
              </div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tighter text-[var(--rt-text)] mt-1">
                {(grandTotalMinutes / 60).toFixed(1)} HOURS TOTAL TIME LOGGED
              </h2>
              <p className="text-xs rt-prose mt-0.5">
                Exact time allocated to all {allAuditItems.length} tasks across daily schedules, historical sessions, and direct audit entries.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleOpenAddModal('', 'work')}
                className="rt-btn-primary px-4 py-1.5 text-xs cursor-pointer font-bold uppercase tracking-wider"
              >
                [+ ADD TIME TO TASK]
              </button>
              <button
                onClick={handleCopyReport}
                className="rt-btn-accent px-4 py-1.5 text-xs cursor-pointer font-bold uppercase tracking-wider"
              >
                [EXPORT ASCII AUDIT]
              </button>
            </div>
          </div>

          {copyStatus && (
            <div className="rt-toast text-xs font-bold py-1.5 px-3 text-center">
              {copyStatus}
            </div>
          )}

          {/* Search, Filter & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter tasks by name..."
                className="rt-input px-3 py-1 text-xs"
              />

              <div className="flex items-center gap-1">
                <span className="rt-muted text-[11px]">CATEGORY:</span>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="rt-input px-2 py-1 text-xs uppercase"
                >
                  {categories.map((c) => (
                    <option key={c} value={c} className="bg-black text-white">
                      {c === 'all' ? 'ALL CATEGORIES' : getCategoryLabel(c).toUpperCase()}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setIsCategoryManagerOpen(true)}
                  className="rt-btn-subtle px-2 py-1 text-[10px] uppercase font-bold cursor-pointer ml-1"
                  title="Manage categories"
                >
                  [MANAGE]
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="rt-muted text-[11px]">SORT BY:</span>
              <button
                onClick={() => setSortBy('time')}
                className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                  sortBy === 'time' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                TIME GIVEN
              </button>
              <button
                onClick={() => setSortBy('sessions')}
                className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                  sortBy === 'sessions' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                SESSIONS
              </button>
              <button
                onClick={() => setSortBy('alpha')}
                className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                  sortBy === 'alpha' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                A-Z
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Task List Table */}
      <div className="rt-pane divide-y divide-[var(--rt-border)]">
        <div className="rt-sec-head text-xs px-4 py-2 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>_TASK_NAME_&amp;_SPECIFICATION</span>
          </div>
          <div className="flex items-center gap-6 rt-sec-head-sub">
            <span className="hidden sm:inline">RELATIVE VOLUME</span>
            <span>TOTAL TIME GIVEN &amp; ACTIONS</span>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs rt-muted">
            NO TASKS FOUND MATCHING YOUR FILTER CRITERIA.
          </div>
        ) : (
          filteredItems.map((task, idx) => {
            const hours = (task.totalTimeMinutes / 60).toFixed(1);
            const percentOfGrandTotal = grandTotalMinutes > 0
              ? Math.round((task.totalTimeMinutes / grandTotalMinutes) * 100)
              : 0;
            const asciiBar = generateAsciiProgressBar(task.totalTimeMinutes, maxTaskMinutes, 14, 'blocks');
            const avgMinutes = task.totalSessionsCount > 0
              ? Math.round(task.totalTimeMinutes / task.totalSessionsCount)
              : 0;

            return (
              <div
                key={task.taskId + '-' + idx}
                className={`group p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--rt-recess)] transition-colors ${
                  idx === 0 && task.totalTimeMinutes > 0
                    ? 'rt-rail-accent'
                    : task.totalTimeMinutes > 0
                    ? 'rt-rail-active'
                    : 'rt-rail-muted'
                }`}
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rt-text-accent text-xs font-bold">
                      [{String(idx + 1).padStart(2, '0')}]
                    </span>
                    <span className="rt-title text-[15px] sm:text-base">
                      {task.title}
                    </span>
                    <span className="text-[10px] uppercase rt-tag px-1 py-0">
                      {getCategoryLabel(task.category)}
                    </span>
                    <span className="text-[10px] uppercase rt-muted">
                      {task.isRepetitive ? '[REPETITIVE]' : '[ONE-TIME]'}
                    </span>
                    {task.isCustom && (
                      <span className="rt-btn-accent text-[10px] font-bold px-1.5 py-0">
                        CUSTOM_CREATED
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs rt-muted">
                    <span>Sessions: {task.completedSessionsCount} of {task.totalSessionsCount} completed</span>
                    <span>•</span>
                    <span>Avg Duration: {avgMinutes}m per session</span>
                    {task.firstTrackedDate && (
                      <>
                        <span>•</span>
                        <span>First: {task.firstTrackedDate}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:gap-5 shrink-0">
                  <div className="hidden sm:block rt-recess p-2 text-xs">
                    <div className="text-[10px] rt-muted uppercase mb-0.5">METER:</div>
                    <div className="font-mono text-xs font-bold rt-text-active">{asciiBar}</div>
                  </div>

                  <div className="text-left sm:text-right border sm:border-0 border-[var(--rt-border)] p-2 sm:p-0 bg-[var(--rt-recess)] sm:bg-transparent">
                    <div className="text-base md:text-lg font-bold text-[var(--rt-text)] font-mono">
                      {hours}h <span className="text-xs font-normal rt-muted">({formatMinutes(task.totalTimeMinutes)})</span>
                    </div>
                    <div className="text-[11px] rt-muted">
                      {percentOfGrandTotal}% of total system time
                    </div>
                  </div>

                  {/* Direct Add / Edit Time Actions */}
                  <div className="flex items-center gap-1">
                    <div className="rt-actions-quiet flex items-center gap-1">
                      <button
                        onClick={() => handleQuickDirectAdjust(task.title, task.category, -15)}
                        className="rt-btn-ghost px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                        title="Quick decrease 15 minutes from this task"
                      >
                        -15m
                      </button>
                      <button
                        onClick={() => handleQuickDirectAdjust(task.title, task.category, 15)}
                        className="rt-btn-ghost px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                        title="Quick add 15 minutes to this task"
                      >
                        +15m
                      </button>
                    </div>
                    <button
                      onClick={() => handleOpenAddModal(task.title, task.category)}
                      className="rt-btn-accent px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                      title="Directly edit or adjust total audited time for this task"
                    >
                      [ADJUST TIME]
                    </button>
                    <button
                      onClick={() => handleOpenRemoveModal(task)}
                      className="rt-actions-quiet rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ml-0.5"
                      title="Purge this task completely from Audit and Hierarchy Metrics"
                    >
                      [REMOVE]
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Direct Add / Edit Time Modal */}
      {isModalOpen && (() => {
        const diff = modalTargetMinutes - modalOriginalMinutes;
        const hoursDecimal = (modalTargetMinutes / 60).toFixed(1);

        return (
          <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
            <div className="rt-modal max-w-md w-full">
              <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rt-sec-dot inline-block" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    _EDIT_TASK_TIME // AUDIT_TOTAL
                  </span>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold font-mono cursor-pointer"
                >
                  [X CLOSE]
                </button>
              </div>

              <form onSubmit={handleCommitDirectTime} className="p-5 space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] rt-muted uppercase font-bold block">
                    TASK TITLE / SPECIFICATION:
                  </label>
                  <input
                    type="text"
                    required
                    value={modalTaskTitle}
                    onChange={(e) => {
                      const newTitle = e.target.value;
                      setModalTaskTitle(newTitle);
                      const existing = allAuditItems.find(
                        (it) => it.title.trim().toLowerCase() === newTitle.trim().toLowerCase()
                      );
                      if (existing) {
                        setModalOriginalMinutes(existing.totalTimeMinutes);
                        setModalCategory(existing.category);
                      }
                    }}
                    list="known-tasks-datalist"
                    className="w-full rt-input px-3 py-1.5 text-sm font-mono"
                    placeholder="e.g. Deep Research, Math Practice..."
                  />
                  <datalist id="known-tasks-datalist">
                    {allAuditItems.map((item) => (
                      <option key={item.taskId} value={item.title} />
                    ))}
                  </datalist>
                </div>

                <div className="flex items-center justify-between rt-recess p-2 text-xs">
                  <span className="rt-muted">CURRENT TIME LOGGED:</span>
                  <span className="font-bold rt-text-active font-mono">
                    {formatMinutes(modalOriginalMinutes)} ({(modalOriginalMinutes / 60).toFixed(1)} hrs)
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] rt-muted uppercase font-bold block">
                    CATEGORY:
                  </label>
                  <CategorySelect
                    value={modalCategory}
                    onChange={(cat) => setModalCategory(cat as TaskCategory)}
                  />
                </div>

                {/* Direct Number Input */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] rt-muted uppercase font-bold">
                      NEW TARGET TOTAL (MINUTES):
                    </label>
                    <span className="text-xs font-mono font-bold text-[var(--rt-text)]">
                      = {formatMinutes(modalTargetMinutes)} ({hoursDecimal} hrs)
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={modalTargetMinutes}
                    onChange={(e) => setModalTargetMinutes(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full rt-input px-3 py-2 text-base font-mono font-bold"
                    placeholder="e.g. 180"
                  />
                  <div className="flex items-center justify-between text-[11px] pt-0.5">
                    <span className="rt-muted">Difference vs Current:</span>
                    <span className={`font-mono font-bold ${
                      diff > 0 ? 'rt-text-active' : diff < 0 ? 'rt-text-warn' : 'rt-muted'
                    }`}>
                      {diff > 0 ? `+${diff}m (+${(diff / 60).toFixed(1)}h)` : diff < 0 ? `${diff}m (${(diff / 60).toFixed(1)}h)` : '0m (no change)'}
                    </span>
                  </div>
                </div>

                {/* Quick Nudge Adjustment Buttons */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-[10px] rt-muted uppercase font-bold block">
                    QUICK ADJUST (+ / -):
                  </label>
                  <div className="grid grid-cols-6 gap-1">
                    {[-60, -30, -15, 15, 30, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setModalTargetMinutes((prev) => Math.max(0, prev + mins))}
                        className="py-1 text-xs rt-btn-subtle font-mono font-bold cursor-pointer"
                      >
                        {mins > 0 ? `+${mins}m` : `${mins}m`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--rt-border)]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer font-bold uppercase"
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    className="rt-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer uppercase font-mono"
                  >
                    COMMIT TIME ({formatMinutes(modalTargetMinutes)})
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Purge / Remove Task Confirmation Modal */}
      {taskPendingRemoval && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="rt-modal border-[var(--rt-accent)] max-w-lg w-full">
            <div className="rt-sec-head px-5 py-2.5 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                <span className="rt-btn-primary px-1.5 py-0.5 text-[10px] font-bold">CRITICAL_ACTION</span>
                _PURGE_TASK_FROM_AUDIT_&amp;_METRICS
              </span>
              <button
                onClick={() => setTaskPendingRemoval(null)}
                className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold font-mono cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="rt-recess border border-[var(--rt-accent)] p-3 space-y-1">
                <div className="text-[10px] rt-muted uppercase font-bold">TARGET TASK:</div>
                <div className="rt-title text-base">
                  {taskPendingRemoval.title}
                </div>
                <div className="text-xs rt-muted">
                  Total Tracked: <span className="font-bold rt-text-accent">{(taskPendingRemoval.totalTimeMinutes / 60).toFixed(1)} hrs</span> ({taskPendingRemoval.totalTimeMinutes} minutes) across {taskPendingRemoval.completedSessionsCount} completed sessions.
                </div>
              </div>

              <div className="space-y-2 rt-recess p-3 text-[11px] leading-relaxed">
                <div className="font-bold uppercase tracking-wider text-[10px] rt-text-accent">
                  ⚡ EXECUTION BREAKDOWN (WHAT WILL HAPPEN):
                </div>
                <ul className="list-disc list-inside space-y-1 rt-prose">
                  <li>
                    <strong className="text-[var(--rt-text)]">Hierarchy Metrics:</strong> Completely erased from every historical day, week, and month. All day/week totals will automatically decrease by this task's time.
                  </li>
                  <li>
                    <strong className="text-[var(--rt-text)]">Task Time Audit:</strong> Deleted from the audit table. Grand total reduced by <strong className="text-[var(--rt-text)]">{(taskPendingRemoval.totalTimeMinutes / 60).toFixed(1)} hours</strong>.
                  </li>
                  <li>
                    <strong className="text-[var(--rt-text)]">Direct Audit Adjustments:</strong> Any direct hours stored without a calendar day will be wiped.
                  </li>
                </ul>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 rt-recess cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={removeRecurringSchedule}
                  onChange={(e) => setRemoveRecurringSchedule(e.target.checked)}
                  className="w-4 h-4 accent-[var(--rt-accent)] cursor-pointer"
                />
                <span className="text-xs text-[var(--rt-text)]">
                  <strong>Also remove from recurring weekly schedule</strong> (recommended, so it completely disappears from both Audit table and routine planner)
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--rt-border)]">
                <button
                  type="button"
                  onClick={() => setTaskPendingRemoval(null)}
                  className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer font-mono font-bold uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRemoveTask}
                  className="rt-btn-primary px-4 py-1.5 text-xs font-bold font-mono cursor-pointer uppercase tracking-wider"
                >
                  [CONFIRM PURGE TASK]
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 rt-toast font-bold text-xs px-4 py-2 z-50 font-mono">
          {toastMessage}
        </div>
      )}

      {/* Category Manager Modal */}
      <CategoryManagerModal
        isOpen={isCategoryManagerOpen}
        onClose={() => {
          setIsCategoryManagerOpen(false);
          setLocalVersion((v) => v + 1);
        }}
      />
    </div>
  );
}
