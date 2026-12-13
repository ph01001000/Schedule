import React, { useState } from 'react';
import { DayKey, DaySchedule, TaskItem } from '../types';
import {
  getAllUniqueRoutines,
  applyDeschedule,
  applySchedule,
  applyDelete,
  removeAllTasksFromAllDays,
  RecurringRoutineSummary,
} from '../utils/taskRecurrence';
import { cleanZeroHourTasksFromHistory } from '../data/historyStore';

interface RecurringRoutinesManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: Record<string, DaySchedule>;
  onUpdateSchedules: (newSchedules: Record<string, DaySchedule>) => void;
  onRefreshHistory: () => void;
  currentDayKey: DayKey;
}

export function RecurringRoutinesManagerModal({
  isOpen,
  onClose,
  schedules,
  onUpdateSchedules,
  onRefreshHistory,
  currentDayKey,
}: RecurringRoutinesManagerModalProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'parked'>('all');
  const [confirmDeleteTitle, setConfirmDeleteTitle] = useState<string | null>(null);
  const [showConfirmRemoveAll, setShowConfirmRemoveAll] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
          target.blur();
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Filter to list ONLY repetitive/recurring routines, excluding one-time tasks
  const allRoutines = getAllUniqueRoutines(schedules).filter(
    (r) => r.sampleTask.isRepetitive !== false || r.days.length > 1
  );

  const filtered = allRoutines.filter((r) => {
    if (filter === 'active') return !r.isAllDescheduled;
    if (filter === 'parked') return r.isAllDescheduled;
    return true;
  });

  const handleGlobalToggle = (routine: RecurringRoutineSummary) => {
    let updated: Record<string, DaySchedule>;
    if (routine.isAllDescheduled) {
      // Re-activate on all days
      updated = applySchedule(schedules, routine.sampleTask, 'all', currentDayKey);
    } else {
      // Park / Deschedule on all days
      updated = applyDeschedule(schedules, routine.sampleTask, 'all', currentDayKey);
    }
    onUpdateSchedules(updated);
    onRefreshHistory();
  };

  const handleToggleDay = (routine: RecurringRoutineSummary, dayKey: DayKey, currentSched: boolean) => {
    let updated: Record<string, DaySchedule>;
    if (currentSched) {
      updated = applyDeschedule(schedules, routine.sampleTask, 'today', dayKey);
    } else {
      updated = applySchedule(schedules, routine.sampleTask, 'today', dayKey);
    }
    onUpdateSchedules(updated);
    onRefreshHistory();
  };

  const handleDeleteForever = (routine: RecurringRoutineSummary) => {
    const updated = applyDelete(schedules, routine.sampleTask, 'all', currentDayKey);
    onUpdateSchedules(updated);
    cleanZeroHourTasksFromHistory(updated);
    onRefreshHistory();
    setConfirmDeleteTitle(null);
  };

  const handleRemoveAllTasksAcrossAllDays = () => {
    const empty = removeAllTasksFromAllDays(schedules);
    onUpdateSchedules(empty);
    cleanZeroHourTasksFromHistory(empty);
    onRefreshHistory();
    setShowConfirmRemoveAll(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rt-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Terminal Header */}
        <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between font-bold text-xs uppercase shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rt-sec-dot" />
            <span>_RECURRING_ROUTINES_MANAGER</span>
            <span className="text-[10px] rt-sec-head-sub font-normal">
              [{allRoutines.length} UNIQUE ROUTINES IN CYCLE]
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-subtle px-2 py-0.5 text-xs font-bold cursor-pointer uppercase"
          >
            [X]
          </button>
        </div>

        {/* Action bar / filters */}
        <div className="p-4 border-b border-[var(--rt-border)] bg-[var(--rt-recess)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs rt-prose max-w-md">
            Deschedule or delete recurring tasks globally so you don&apos;t have to manually remove them everyday.
          </p>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[10px] rt-muted uppercase mr-1">VIEW:</span>
            {(['all', 'active', 'parked'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`px-2 py-0.5 text-xs font-bold uppercase cursor-pointer ${
                  filter === mode ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                {mode}
              </button>
            ))}
            {allRoutines.length > 0 && (
              <button
                type="button"
                onClick={() => setShowConfirmRemoveAll(true)}
                className="ml-1 rt-btn-accent px-2 py-0.5 text-[10px] uppercase font-bold cursor-pointer"
                title="Completely remove all tasks across all 7 days"
              >
                [REMOVE ALL (ALL DAYS)]
              </button>
            )}
          </div>
        </div>

        {/* Confirmation banner for Complete Removal */}
        {showConfirmRemoveAll && (
          <div className="p-4 border-b border-[var(--rt-accent)] bg-[var(--rt-accent-dim)] space-y-3 shrink-0">
            <div className="flex items-center gap-2 rt-text-accent font-bold text-xs">
              <span className="w-2 h-2 bg-[var(--rt-accent)] animate-pulse" />
              <span>CONFIRM COMPLETE REMOVAL ACROSS ALL 7 DAYS:</span>
            </div>
            <p className="text-xs text-[var(--rt-text)]">
              Permanently erase all {allRoutines.length} routine(s) across all days. Tasks with 0 hours logged will be removed from schedules, metrics, and audit. Tasks with logged work will retain their tracked hours in history.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRemoveAllTasksAcrossAllDays}
                className="rt-btn-primary px-3 py-1 text-xs font-bold uppercase cursor-pointer"
              >
                CONFIRM REMOVE ALL
              </button>
              <button
                type="button"
                onClick={() => setShowConfirmRemoveAll(false)}
                className="rt-btn-subtle px-3 py-1 text-xs cursor-pointer font-bold uppercase"
              >
                CANCEL
              </button>
            </div>
          </div>
        )}

        {/* Scrollable routine list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="p-8 border border-dashed border-[var(--rt-border)] text-center text-xs rt-muted">
              NO ROUTINES MATCH THE SELECTED FILTER.
            </div>
          ) : (
            filtered.map((routine) => {
              const isDeleting = confirmDeleteTitle === routine.title;
              return (
                <div
                  key={routine.title}
                  className={`p-3.5 space-y-3 ${
                    routine.isAllDescheduled
                      ? 'rt-recess rt-rail-warn opacity-75 hover:opacity-100'
                      : 'rt-card rt-rail-active'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rt-title text-sm">
                          {routine.title}
                        </span>
                        <span className="text-[10px] uppercase rt-tag px-1 py-0">
                          {routine.category}
                        </span>
                        <span className="text-xs font-mono rt-muted">
                          [{routine.timeSlot}]
                        </span>
                        <span className="text-[10px] rt-muted">
                          {routine.durationMinutes}m planned
                        </span>
                      </div>

                      {/* Status indicator */}
                      <div className="mt-1 flex items-center gap-2 text-[11px]">
                        {routine.isAllScheduled && (
                          <span className="rt-btn-active font-bold px-1.5 py-0 text-[10px]">
                            ACTIVE EVERYWHERE
                          </span>
                        )}
                        {routine.isAllDescheduled && (
                          <span className="rt-btn-warn px-1.5 py-0 text-[10px] font-bold">
                            PARKED GLOBALLY
                          </span>
                        )}
                        {routine.isPartiallyScheduled && (
                          <span className="rt-btn-accent font-bold px-1.5 py-0 text-[10px]">
                            PARTIALLY SCHEDULED
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Global action buttons */}
                    <div className="flex items-center gap-2 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleGlobalToggle(routine)}
                        className={`px-2.5 py-1 text-xs font-bold cursor-pointer uppercase ${
                          routine.isAllDescheduled ? 'rt-btn-active' : 'rt-btn-subtle'
                        }`}
                        title={
                          routine.isAllDescheduled
                            ? 'Activate this routine on all recurring days'
                            : 'Park / Deschedule this routine on all recurring days'
                        }
                      >
                        {routine.isAllDescheduled ? '[ACTIVATE ALL]' : '[DESCHEDULE ALL]'}
                      </button>

                      {!isDeleting ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTitle(routine.title)}
                          className="rt-btn-accent px-2 py-1 text-xs font-bold cursor-pointer uppercase"
                          title="Delete permanently from all days"
                        >
                          [DELETE ALL]
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteForever(routine)}
                            className="rt-btn-primary px-2 py-1 text-xs font-bold cursor-pointer uppercase"
                          >
                            [CONFIRM DELETE]
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTitle(null)}
                            className="rt-btn-subtle px-1.5 py-1 text-xs cursor-pointer"
                          >
                            [NO]
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Day-by-Day Matrix Chips */}
                  <div className="pt-2 border-t border-[var(--rt-border)] flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[10px] rt-muted uppercase mr-1">
                      DAYS SCHEDULED:
                    </span>
                    {(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as DayKey[]).map((dKey) => {
                      const dayRec = routine.days.find((d) => d.dayKey === dKey);
                      if (!dayRec) {
                        return (
                          <span
                            key={dKey}
                            className="px-1.5 py-0.5 border border-[var(--rt-border)] text-[10px] rt-muted opacity-35 uppercase font-mono"
                          >
                            {dKey}
                          </span>
                        );
                      }

                      return (
                        <button
                          key={dKey}
                          type="button"
                          onClick={() => handleToggleDay(routine, dKey, dayRec.isScheduled)}
                          className={`px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer font-mono ${
                            dayRec.isScheduled
                              ? 'rt-badge-active'
                              : 'rt-btn-subtle line-through opacity-70 hover:opacity-100'
                          }`}
                          title={`Click to toggle ${dKey.toUpperCase()} scheduling`}
                        >
                          {dKey.toUpperCase()} {dayRec.isScheduled ? '✓' : '✗'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[var(--rt-border)] bg-[var(--rt-recess)] flex items-center justify-between text-xs shrink-0">
          <div className="text-[11px] rt-muted">
            Changes save automatically to your persistent schedule.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-primary px-4 py-1 font-bold uppercase cursor-pointer"
          >
            [DONE]
          </button>
        </div>
      </div>
    </div>
  );
}
