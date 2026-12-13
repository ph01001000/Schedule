import React, { useState, useEffect } from 'react';
import { TaskItem, TaskCategory, DayKey, DaySchedule, TaskType } from '../types';
import { findRoutineMatches, TaskDayMatch } from '../utils/taskRecurrence';
import { getDateForDayKey } from '../utils/ascii';
import { TaskTimeBlockPicker } from './TaskTimeBlockPicker';
import { NoticeTimePicker } from './NoticeTimePicker';
import { CategorySelect } from './CategorySelect';
import { parseSingleNoticeTime } from '../utils/timePickerUtils';

interface EditTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: TaskItem | null;
  currentDayKey: DayKey;
  currentDayName: string;
  schedules: Record<string, DaySchedule>;
  onSave: (
    updatedFields: Partial<TaskItem>,
    scope: 'today' | 'all',
    selectedRepeatDays?: DayKey[]
  ) => void;
}

export function EditTaskModal({
  isOpen,
  onClose,
  task,
  currentDayKey,
  currentDayName,
  schedules,
  onSave,
}: EditTaskModalProps) {
  const [taskType, setTaskType] = useState<TaskType>('timed_routine');
  const [title, setTitle] = useState('');
  const [category, setNewCategory] = useState<TaskCategory>('custom');
  const [timeSlot, setTimeSlot] = useState('');
  const [duration, setDuration] = useState<number>(45);
  const [details, setDetails] = useState('');
  const [isRepetitive, setIsRepetitive] = useState(true);
  const [repeatDays, setRepeatDays] = useState<DayKey[]>([currentDayKey]);
  const [isScheduled, setIsScheduled] = useState(true);
  const [scope, setScope] = useState<'today' | 'all'>('all');
  const [matchingDays, setMatchingDays] = useState<TaskDayMatch[]>([]);

  useEffect(() => {
    if (!task || !isOpen) return;

    const initialType: TaskType = task.taskType
      ? task.taskType
      : task.isUntimed
      ? (task.isCheckable === false ? 'untimed_note' : 'untimed_checklist')
      : (task.isCheckable === false ? 'timed_note' : 'timed_routine');
    setTaskType(initialType);

    setTitle(task.title || '');
    setNewCategory(task.category || 'custom');
    const initTime = initialType === 'timed_note'
      ? parseSingleNoticeTime(task.time).formatted
      : (task.time || '');
    setTimeSlot(initTime);
    setDuration(task.durationMinutes || (initialType === 'timed_note' ? 0 : 45));
    setDetails(task.details || '');
    setIsRepetitive(task.isRepetitive !== false);
    setIsScheduled(task.isScheduled !== false);

    const matches = findRoutineMatches(task, schedules);
    setMatchingDays(matches);

    const existingDays = matches.map((m) => m.dayKey);
    setRepeatDays(existingDays.length > 0 ? existingDays : [currentDayKey]);

    // If it recurs on multiple days, default scope to 'all' or 'today'
    setScope(matches.length > 1 ? 'all' : 'today');
  }, [task, isOpen, currentDayKey, schedules]);

  if (!isOpen || !task) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const isUntimed = taskType === 'untimed_checklist' || taskType === 'untimed_note';
    const isCheckable = taskType === 'timed_routine' || taskType === 'untimed_checklist';
    const singleStartTime = parseSingleNoticeTime(timeSlot).formatted;
    const computedTime = isUntimed
      ? 'ANYTIME'
      : taskType === 'timed_note'
      ? singleStartTime
      : timeSlot.trim() || task.time;

    const updatedFields: Partial<TaskItem> = {
      title: title.trim(),
      category,
      time: computedTime,
      durationMinutes: isUntimed || taskType === 'timed_note' ? 0 : (duration > 0 ? duration : 45),
      details: details.trim(),
      isRepetitive,
      isScheduled,
      oneTimeDate: isRepetitive ? undefined : (task.oneTimeDate || getDateForDayKey(currentDayKey)),
      taskType,
      isCheckable,
      isUntimed,
    };

    onSave(updatedFields, scope, isRepetitive ? repeatDays : [currentDayKey]);
    onClose();
  };

  const dayAbbrevs = matchingDays.map((m) => m.dayKey.toUpperCase()).join(', ');
  const hasMultipleDays = matchingDays.length > 1;

  const allWeekDays: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rt-modal max-h-[92vh] overflow-y-auto space-y-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="rt-sec-head px-4 py-2.5 font-bold flex items-center justify-between text-xs tracking-wider">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-block w-2.5 h-2.5 rt-sec-dot shrink-0" />
            <span className="truncate">_EDIT_TASK_SPECIFICATION // {task.title.toUpperCase()}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold cursor-pointer shrink-0 uppercase"
          >
            [ESC / CLOSE]
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 md:p-6 space-y-4 text-xs">
          {/* Task Type / Behavior Selection */}
          <div className="space-y-1.5 rt-recess p-2.5">
            <span className="text-[10px] rt-muted uppercase font-bold block">
              TASK TYPE &amp; TRACKING MODE:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setTaskType('timed_routine')}
                className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                  taskType === 'timed_routine' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                [ROUTINE (TIMED)]
              </button>
              <button
                type="button"
                onClick={() => {
                  setTaskType('timed_note');
                  setTimeSlot(parseSingleNoticeTime(timeSlot).formatted);
                  setDuration(0);
                }}
                className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                  taskType === 'timed_note' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                [TIMED NOTICE]
              </button>
              <button
                type="button"
                onClick={() => setTaskType('untimed_checklist')}
                className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                  taskType === 'untimed_checklist' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                [CHECKLIST ITEM]
              </button>
              <button
                type="button"
                onClick={() => setTaskType('untimed_note')}
                className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                  taskType === 'untimed_note' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                [DAILY NOTE]
              </button>
            </div>
            <p className="text-[10px] rt-prose">
              {taskType === 'timed_routine' && 'Timed schedule routine with full stopwatch, Pomodoro, and progress tracking.'}
              {taskType === 'timed_note' && 'Milestone notice at a specific time in the schedule. Displays as a dividing line.'}
              {taskType === 'untimed_checklist' && 'All-day to-do in the daily scratchpad. Checkable [ ] / [X], does not affect routine progress.'}
              {taskType === 'untimed_note' && 'All-day pure text reference note in the scratchpad (no checkbox, no timers).'}
            </p>
          </div>

          {/* Title & Category */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] rt-muted uppercase font-bold block">
                TASK TITLE *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rt-input px-3 py-1.5 text-xs"
              />
            </div>

            <CategorySelect
              value={category}
              onChange={(cat) => setNewCategory(cat as TaskCategory)}
            />
          </div>

          {/* Time Assignment based on Mode */}
          {taskType === 'timed_note' ? (
            <NoticeTimePicker
              time={timeSlot}
              onChange={(newTime) => {
                setTimeSlot(newTime);
                setDuration(0);
              }}
            />
          ) : taskType === 'timed_routine' ? (
            <div className="space-y-1">
              <TaskTimeBlockPicker
                timeSlot={timeSlot}
                durationMinutes={duration}
                onChange={(newSlot, newDur) => {
                  setTimeSlot(newSlot);
                  setDuration(newDur);
                }}
              />
            </div>
          ) : (
            <div className="rt-recess p-2.5 flex items-center justify-between text-xs">
              <span className="rt-muted uppercase font-bold text-[10px]">TIME ASSIGNMENT:</span>
              <span className="font-mono text-[var(--rt-text)] font-bold">[ANYTIME // ALL-DAY SCRATCHPAD]</span>
            </div>
          )}

          {/* Details / Notes */}
          <div className="space-y-1">
            <label className="text-[11px] rt-muted uppercase font-bold block">
              DETAILS &amp; NOTES
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Instructions, study goals, or resources..."
              rows={2}
              className="w-full rt-input px-3 py-1.5 text-xs"
            />
          </div>

          {/* Recurrence & Repeat Days */}
          <div className="rt-recess p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] rt-muted uppercase font-bold">
                RECURRENCE TYPE:
              </span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={isRepetitive}
                    onChange={() => setIsRepetitive(true)}
                    className="accent-[var(--rt-accent)]"
                  />
                  <span>REPETITIVE</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={!isRepetitive}
                    onChange={() => setIsRepetitive(false)}
                    className="accent-[var(--rt-accent)]"
                  />
                  <span>ONE-TIME</span>
                </label>
              </div>
            </div>

            {isRepetitive && (
              <div className="space-y-2 pt-2 border-t border-[var(--rt-border)]">
                <div className="flex items-center justify-between text-[10px] rt-muted uppercase">
                  <span>ACTIVE ON DAYS:</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setRepeatDays(['mon', 'wed', 'fri'])}
                      className="rt-btn-subtle px-1.5 py-0.5 cursor-pointer"
                    >
                      M/W/F
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepeatDays(['tue', 'thu'])}
                      className="rt-btn-subtle px-1.5 py-0.5 cursor-pointer"
                    >
                      TUE/THU
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepeatDays(allWeekDays)}
                      className="rt-btn-subtle px-1.5 py-0.5 cursor-pointer"
                    >
                      ALL 7 DAYS
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {allWeekDays.map((d) => {
                    const isChecked = repeatDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            if (repeatDays.length > 1) {
                              setRepeatDays(repeatDays.filter((k) => k !== d));
                            }
                          } else {
                            setRepeatDays([...repeatDays, d]);
                          }
                        }}
                        className={`px-2 py-1 text-[10px] font-bold cursor-pointer ${
                          isChecked ? 'rt-nav-tab-active' : 'rt-nav-tab'
                        }`}
                      >
                        {d.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scope Selector if recurring on multiple days */}
          {hasMultipleDays && (
            <div className="rt-pane rt-rail-accent p-3 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider block text-[var(--rt-text)]">
                UPDATE SCOPE (THIS ROUTINE RECURS ON {dayAbbrevs})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setScope('today')}
                  className={`p-2 text-left cursor-pointer ${
                    scope === 'today' ? 'rt-nav-tab-active font-bold' : 'rt-nav-tab'
                  }`}
                >
                  <div className="font-bold uppercase">[THIS DAY ONLY]</div>
                  <div className="text-[10px] opacity-80">
                    Apply updates to {currentDayName.toUpperCase()} only.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`p-2 text-left cursor-pointer ${
                    scope === 'all' ? 'rt-nav-tab-active font-bold' : 'rt-nav-tab'
                  }`}
                >
                  <div className="font-bold uppercase">[ALL RECURRING DAYS]</div>
                  <div className="text-[10px] opacity-80">
                    Update all {matchingDays.length} days ({dayAbbrevs}).
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Scheduled vs Parked checkbox */}
          <div className="flex items-center justify-between pt-3 border-t border-[var(--rt-border)]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isScheduled}
                onChange={(e) => setIsScheduled(e.target.checked)}
                className="accent-[var(--rt-accent)]"
              />
              <span className="font-bold text-[var(--rt-text)]">ACTIVE SCHEDULE STATUS</span>
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rt-btn-subtle px-3 py-1 text-xs font-bold uppercase cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="rt-btn-primary px-4 py-1 text-xs font-bold uppercase cursor-pointer"
              >
                SAVE CHANGES
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
