import React, { useEffect } from 'react';
import { TaskItem, DayKey } from '../types';
import { TaskDayMatch } from '../utils/taskRecurrence';

export type TaskActionMode = 'deschedule' | 'delete' | 'schedule';

interface RecurringTaskActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: TaskItem | null;
  mode: TaskActionMode;
  currentDayKey: DayKey;
  currentDayName: string;
  matchingDays: TaskDayMatch[];
  onConfirm: (scope: 'today' | 'all') => void;
}

export function RecurringTaskActionModal({
  isOpen,
  onClose,
  task,
  mode,
  currentDayKey,
  currentDayName,
  matchingDays,
  onConfirm,
}: RecurringTaskActionModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '1') onConfirm('today');
      if (e.key === '2') onConfirm('all');
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onConfirm]);

  if (!isOpen || !task) return null;

  const dayAbbrevs = matchingDays.map((m) => m.dayKey.toUpperCase()).join(', ');
  const matchCount = matchingDays.length;

  const modeConfig = {
    deschedule: {
      title: '_DESCHEDULE_RECURRING_TASK',
      todayLabel: `[1] DESCHEDULE FOR TODAY ONLY (${currentDayName.toUpperCase()})`,
      todayDesc: `Parks this task for today only. It remains active on other recurring days (${dayAbbrevs}).`,
      allLabel: `[2] DESCHEDULE ACROSS ALL DAYS (${matchCount} DAYS)`,
      allDesc: `Parks this task across all days (${dayAbbrevs}). It will not clutter your daily active schedule.`,
      allButtonClass: 'rt-card-warn rt-rail-warn',
    },
    delete: {
      title: '_REMOVE_OR_DELETE_FOREVER',
      todayLabel: `[1] REMOVE FOR TODAY ONLY (${currentDayName.toUpperCase()})`,
      todayDesc: `Deletes the task from today's schedule only. Other days remain intact.`,
      allLabel: `[2] DELETE FOREVER FROM ALL DAYS (${matchCount} DAYS)`,
      allDesc: `Permanently erases this routine from Monday through Sunday. You will NEVER have to delete it manually everyday again.`,
      allButtonClass: 'rt-card-accent rt-rail-accent',
    },
    schedule: {
      title: '_RESTORE_RECURRING_TASK',
      todayLabel: `[1] RESTORE FOR TODAY ONLY (${currentDayName.toUpperCase()})`,
      todayDesc: `Re-activates this task only on today's schedule.`,
      allLabel: `[2] RESTORE ON ALL DAYS (${matchCount} DAYS)`,
      allDesc: `Re-activates this recurring routine on all days it recurs on (${dayAbbrevs}).`,
      allButtonClass: 'rt-card-active rt-rail-active',
    },
  }[mode];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rt-modal overflow-hidden space-y-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Terminal Title Bar */}
        <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between font-bold text-xs uppercase">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rt-sec-dot" />
            <span>{modeConfig.title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-subtle px-2 py-0.5 text-xs font-bold cursor-pointer uppercase"
          >
            [X]
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Target Task Summary */}
          <div className="rt-recess p-3 space-y-1.5">
            <div className="text-[10px] rt-muted uppercase font-bold">
              TARGET ROUTINE:
            </div>
            <div className="rt-title text-sm tracking-wide">
              {task.title}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] rt-muted pt-0.5">
              <span className="font-mono text-[var(--rt-text)]">[{task.time}]</span>
              <span className="rt-tag px-1 uppercase text-[10px]">
                {task.category}
              </span>
              <span>{task.durationMinutes}m planned</span>
            </div>
            <div className="text-[11px] text-[var(--rt-text)] pt-1 border-t border-[var(--rt-border)] mt-1">
              <span className="rt-muted">RECURS ON ({matchCount} DAYS):</span>{' '}
              <span className="font-bold underline">{dayAbbrevs}</span>
            </div>
          </div>

          <div className="text-xs rt-muted">
            Choose how you want to apply this action:
          </div>

          {/* Action Choice Buttons */}
          <div className="space-y-3">
            {/* Choice 1: Today Only */}
            <button
              type="button"
              onClick={() => onConfirm('today')}
              className="w-full text-left p-3 rt-card cursor-pointer group"
            >
              <div className="text-xs font-bold text-[var(--rt-text)] flex items-center justify-between gap-2">
                <span>{modeConfig.todayLabel}</span>
                <span className="rt-kbd shrink-0">1</span>
              </div>
              <p className="text-[11px] rt-prose mt-1 leading-relaxed">
                {modeConfig.todayDesc}
              </p>
            </button>

            {/* Choice 2: All Days */}
            <button
              type="button"
              onClick={() => onConfirm('all')}
              className={`w-full text-left p-3 cursor-pointer group ${modeConfig.allButtonClass}`}
            >
              <div className="text-xs font-bold text-[var(--rt-text)] flex items-center justify-between gap-2">
                <span>{modeConfig.allLabel}</span>
                <span className="rt-kbd shrink-0">2</span>
              </div>
              <p className="text-[11px] rt-prose mt-1 leading-relaxed">
                {modeConfig.allDesc}
              </p>
            </button>
          </div>

          {/* Cancel */}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rt-btn-subtle px-4 py-1.5 text-xs uppercase font-bold cursor-pointer"
            >
              [CANCEL / ESC]
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
