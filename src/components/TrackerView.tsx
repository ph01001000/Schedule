import React, { useState, useEffect, useRef, useMemo } from 'react';
import { TaskItem, TaskCategory, DayKey, DaySchedule, AsciiBarStyle, TaskType } from '../types';
import { generateAsciiProgressBar, getDayKeyFromDate, getDateForDayKey, getTodayDateStr } from '../utils/ascii';
import {
  formatMinutes,
  syncDayActionToHistory,
  getCompletedTaskIdsForDate,
  saveCompletedTaskIdsForDate,
  migrateLegacyCompletedKeys,
  getDateTrackedTimeMap,
  addTimeToDateTask,
  cleanZeroHourTasksFromHistory,
  isLoggableRoutineTask,
} from '../data/historyStore';
import { PomodoroTimer, PomodoroTimerHandle } from './PomodoroTimer';
import { playCustomOrFallbackSound } from '../data/soundStore';
import { getCustomShortcuts, isMatchingKey } from '../data/shortcutStore';
import {
  findRoutineMatches,
  applyDeschedule,
  applySchedule,
  applyDelete,
  descheduleAllForDay,
  restoreAllForDay,
  removeAllTasksFromAllDays,
  applyTaskEdit,
  TaskDayMatch,
} from '../utils/taskRecurrence';
import { sortTasksByStartTime, parseTimeSlotRange, isTaskActiveForDate } from '../utils/taskSorting';
import { RecurringTaskActionModal, TaskActionMode } from './RecurringTaskActionModal';
import { RecurringRoutinesManagerModal } from './RecurringRoutinesManagerModal';
import { EditTaskModal } from './EditTaskModal';
import { TaskTimeBlockPicker } from './TaskTimeBlockPicker';
import { NoticeTimePicker } from './NoticeTimePicker';
import { CategorySelect } from './CategorySelect';
import { getCategoryLabel } from '../data/categoryStore';
import { setLocalLastModified } from '../services/driveVaultService';
import { parseSingleNoticeTime } from '../utils/timePickerUtils';

interface TrackerViewProps {
  selectedDay: string;
  setSelectedDay: (day: string) => void;
  schedules: Record<string, DaySchedule>;
  onUpdateSchedules: (newSchedules: Record<string, DaySchedule>) => void;
  onRefreshHistory: () => void;
  onOpenTemplates?: () => void;
  onOpenBulkIngest?: () => void;
  isAnyModalOpen?: boolean;
}

export function TrackerView({
  selectedDay,
  setSelectedDay,
  schedules,
  onUpdateSchedules,
  onRefreshHistory,
  onOpenTemplates,
  onOpenBulkIngest,
  isAnyModalOpen,
}: TrackerViewProps) {
  const currentSchedule = schedules[selectedDay] || schedules['mon'];
  const todayKey = getDayKeyFromDate();

  // Live ticking clock to keep directive and dates in sync with real-world time (every 10s)
  const [currentClock, setCurrentClock] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentClock(new Date());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Compute base date for the active week cycle
  const baseDate = useMemo(() => {
    return new Date(currentClock);
  }, [currentClock]);

  // Exact ISO date (YYYY-MM-DD) for the currently selected routine day
  const selectedDateStr = useMemo(() => {
    return getDateForDayKey(selectedDay, baseDate);
  }, [selectedDay, baseDate]);

  // Tasks strictly active on this specific calendar date (filters out one-time tasks from other dates)
  const activeDayTasks = useMemo(() => {
    return (currentSchedule.tasks || []).filter((t) => isTaskActiveForDate(t, selectedDateStr));
  }, [currentSchedule.tasks, selectedDateStr]);

  const weekStartStr = useMemo(() => getDateForDayKey('mon', baseDate), [baseDate]);
  const weekEndStr = useMemo(() => getDateForDayKey('sun', baseDate), [baseDate]);

  // True only when viewing today's active day
  const isToday = selectedDay === todayKey;

  // Date-scoped completion list: loads from date key or history, starts 100% clean [] on new weeks
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>(() => {
    migrateLegacyCompletedKeys();
    const initDateStr = getDateForDayKey(selectedDay, new Date());
    return getCompletedTaskIdsForDate(initDateStr);
  });

  // Date-scoped tracked time map: loads from date key or history, starts 100% clean (0m) on new weeks
  const [dateTrackedTimeMap, setDateTrackedTimeMap] = useState<Record<string, number>>(() => {
    const initDateStr = getDateForDayKey(selectedDay, new Date());
    return getDateTrackedTimeMap(initDateStr);
  });

  // Reload completed tasks and tracked time whenever selected day or calendar date changes
  useEffect(() => {
    setCompletedTaskIds(getCompletedTaskIdsForDate(selectedDateStr));
    setDateTrackedTimeMap(getDateTrackedTimeMap(selectedDateStr));
  }, [selectedDateStr]);

  // Self-repair: Ensure any timed_note tasks that were saved with 'ANYTIME' get a valid 14:00 time
  useEffect(() => {
    let hasRepairs = false;
    const repairedSchedules = { ...schedules };
    for (const [dayKey, sched] of Object.entries(repairedSchedules)) {
      if (!sched?.tasks) continue;
      let dayChanged = false;
      const newTasks = sched.tasks.map((task) => {
        if (task.taskType === 'timed_note' && (!task.time || task.time.trim().toUpperCase() === 'ANYTIME')) {
          dayChanged = true;
          hasRepairs = true;
          return { ...task, time: '14:00', durationMinutes: 0, isUntimed: false, isCheckable: false };
        }
        return task;
      });
      if (dayChanged) {
        repairedSchedules[dayKey] = {
          ...sched,
          tasks: sortTasksByStartTime(newTasks),
        };
      }
    }
    if (hasRepairs) {
      onUpdateSchedules(repairedSchedules);
    }
    // Clean any legacy scratchpad notes/to-dos from historical records
    cleanZeroHourTasksFromHistory(repairedSchedules);
    onRefreshHistory();
  }, []);

  const [asciiStyle, setAsciiStyle] = useState<AsciiBarStyle>('blocks');
  const [barWidth, setBarWidth] = useState<number>(22);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Modal / Form state for Add Task
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('work');
  const [newTimeSlot, setNewTimeSlot] = useState('19:00 – 20:00');
  const [newDuration, setNewDuration] = useState<number>(60);
  const [newDetails, setNewDetails] = useState('');
  const [newIsRepetitive, setNewIsRepetitive] = useState(false);
  const [newRepeatDays, setNewRepeatDays] = useState<DayKey[]>([selectedDay as DayKey]);
  const [newIsScheduled, setNewIsScheduled] = useState(true);
  const [newTaskType, setNewTaskType] = useState<TaskType>('timed_routine');

  // Daily Scratchpad inline fast-entry state
  const [scratchpadInput, setScratchpadInput] = useState('');
  const [scratchpadIsNote, setScratchpadIsNote] = useState(false);

  // Recurring Task Action Modal state (Deschedule / Delete choices)
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionModalTask, setActionModalTask] = useState<TaskItem | null>(null);
  const [actionModalMode, setActionModalMode] = useState<TaskActionMode>('deschedule');
  const [actionModalMatches, setActionModalMatches] = useState<TaskDayMatch[]>([]);

  // Recurring Routines Manager Modal state & toast banner
  const [isManagerOpen, setIsManagerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Remove All Tasks Confirmation Modal state
  const [isConfirmRemoveAllOpen, setIsConfirmRemoveAllOpen] = useState(false);

  // Cycle Actions dropdown menu state
  const [isCycleActionsOpen, setIsCycleActionsOpen] = useState(false);
  const cycleActionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cycleActionsRef.current && !cycleActionsRef.current.contains(e.target as Node)) {
        setIsCycleActionsOpen(false);
      }
    };
    if (isCycleActionsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isCycleActionsOpen]);

  // Edit Task Modal state
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Live Timer states: which task is currently running a live stopwatch or pomodoro session
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [activePomodoroTaskId, setActivePomodoroTaskId] = useState<string | null>(null);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Quick Filter and input refs for keyboard shortcuts
  const [filterQuery, setFilterQuery] = useState<string>('');
  const filterInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const pomodoroRef = useRef<PomodoroTimerHandle>(null);

  // Stopwatch interval handler
  useEffect(() => {
    if (activeTimerTaskId) {
      timerIntervalRef.current = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [activeTimerTaskId]);

  // Save completed tasks with strict date-scoping and auto-sync with history
  const saveCompletion = (newIds: string[]) => {
    setCompletedTaskIds(newIds);
    saveCompletedTaskIdsForDate(selectedDateStr, newIds);
    setLocalLastModified();

    // Map routine tasks with date-scoped time spent for syncing to history (notes, untimed to-dos, and milestone notices are excluded)
    const routineTasksWithTime = activeDayTasks
      .filter(isLoggableRoutineTask)
      .map((t) => ({
        ...t,
        timeSpentMinutes: dateTrackedTimeMap[t.id] || 0,
      }));

    // Sync to selected day's exact calendar date (ensuring past weeks remain preserved)
    syncDayActionToHistory(selectedDateStr, selectedDay as DayKey, routineTasksWithTime, newIds);
    onRefreshHistory();
  };

  const toggleTaskCompletion = (taskId: string) => {
    let updated: string[];
    if (completedTaskIds.includes(taskId)) {
      updated = completedTaskIds.filter((id) => id !== taskId);
    } else {
      updated = [...completedTaskIds, taskId];
    }
    saveCompletion(updated);
  };

  // Trigger Deschedule Request (shows prompt if recurring across days)
  const handleRequestDeschedule = (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const matches = findRoutineMatches(task, schedules);
    if (matches.length > 1 || task.isRepetitive) {
      setActionModalTask(task);
      setActionModalMode('deschedule');
      setActionModalMatches(matches);
      setActionModalOpen(true);
    } else {
      executeDeschedule(task, 'today');
    }
  };

  // Trigger Schedule / Restore Request (shows prompt if recurring across days)
  const handleRequestSchedule = (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const matches = findRoutineMatches(task, schedules);
    if (matches.length > 1 || task.isRepetitive) {
      setActionModalTask(task);
      setActionModalMode('schedule');
      setActionModalMatches(matches);
      setActionModalOpen(true);
    } else {
      executeSchedule(task, 'today');
    }
  };

  // Trigger Delete Request (shows prompt if recurring across days)
  const handleRequestDelete = (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const matches = findRoutineMatches(task, schedules);
    if (matches.length > 1 || task.isRepetitive) {
      setActionModalTask(task);
      setActionModalMode('delete');
      setActionModalMatches(matches);
      setActionModalOpen(true);
    } else {
      executeDelete(task, 'today');
    }
  };

  // Execute Deschedule (Today Only or All Days)
  const executeDeschedule = (task: TaskItem, scope: 'today' | 'all') => {
    const updatedSchedules = applyDeschedule(schedules, task, scope, selectedDay as DayKey);
    onUpdateSchedules(updatedSchedules);
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, updatedSchedules[selectedDay]?.tasks || [], completedTaskIds);
    onRefreshHistory();
    setActionModalOpen(false);

    const scopeText = scope === 'today' ? `for today (${currentSchedule.dayName})` : 'across ALL recurring days';
    setToastMessage(`[DESCHEDULED]: "${task.title}" parked ${scopeText}.`);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Execute Schedule / Restore (Today Only or All Days)
  const executeSchedule = (task: TaskItem, scope: 'today' | 'all') => {
    const updatedSchedules = applySchedule(schedules, task, scope, selectedDay as DayKey);
    onUpdateSchedules(updatedSchedules);
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, updatedSchedules[selectedDay]?.tasks || [], completedTaskIds);
    onRefreshHistory();
    setActionModalOpen(false);

    const scopeText = scope === 'today' ? `for today (${currentSchedule.dayName})` : 'across ALL recurring days';
    setToastMessage(`[RESTORED]: "${task.title}" activated ${scopeText}.`);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Execute Delete (Today Only or Delete Forever from All Days)
  const executeDelete = (task: TaskItem, scope: 'today' | 'all') => {
    if (activeTimerTaskId === task.id) {
      setActiveTimerTaskId(null);
      setTimerSeconds(0);
    }

    const updatedSchedules = applyDelete(schedules, task, scope, selectedDay as DayKey);
    const updatedCompleted = completedTaskIds.filter((id) => id !== task.id);
    onUpdateSchedules(updatedSchedules);
    saveCompletion(updatedCompleted);
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, updatedSchedules[selectedDay]?.tasks || [], updatedCompleted);
    cleanZeroHourTasksFromHistory(updatedSchedules);
    onRefreshHistory();
    setActionModalOpen(false);

    const scopeText = scope === 'today' ? `from today (${currentSchedule.dayName})` : 'FOREVER across ALL schedule days';
    setToastMessage(`[DELETED]: "${task.title}" erased ${scopeText}.`);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Bulk: Deschedule all tasks for today
  const handleDescheduleAllToday = () => {
    const updated = descheduleAllForDay(schedules, selectedDay as DayKey);
    onUpdateSchedules(updated);
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, updated[selectedDay].tasks, completedTaskIds);
    onRefreshHistory();
    setToastMessage(`[ALL PARKED]: All active tasks for ${currentSchedule.dayName.toUpperCase()} moved to Parked.`);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Bulk: Restore all parked tasks for today
  const handleRestoreAllToday = () => {
    const updated = restoreAllForDay(schedules, selectedDay as DayKey);
    onUpdateSchedules(updated);
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, updated[selectedDay].tasks, completedTaskIds);
    onRefreshHistory();
    setToastMessage(`[ALL RESTORED]: All parked tasks for ${currentSchedule.dayName.toUpperCase()} restored to Active.`);
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Bulk: Completely remove all tasks across all 7 days
  const handleRemoveAllTasksAcrossAllDays = () => {
    if (activeTimerTaskId) {
      setActiveTimerTaskId(null);
      setTimerSeconds(0);
    }

    const emptySchedules = removeAllTasksFromAllDays(schedules);
    setCompletedTaskIds([]);
    saveCompletedTaskIdsForDate(selectedDateStr, []);
    onUpdateSchedules(emptySchedules);

    // Purge 0-hour unworked tasks from history while strictly preserving all logged work (>0 mins or completed)
    cleanZeroHourTasksFromHistory(emptySchedules);
    onRefreshHistory();

    setIsConfirmRemoveAllOpen(false);
    setToastMessage('[ALL TASKS REMOVED]: All tasks across all 7 days removed. Metrics & logged audit hours preserved.');
    setTimeout(() => setToastMessage(null), 5000);
  };

  // Adjust tracked time manually on task for this specific calendar date
  const handleAdjustTime = (taskId: string, deltaMinutes: number, e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    const prevTime = dateTrackedTimeMap[taskId] || 0;
    const updatedMap = addTimeToDateTask(selectedDateStr, taskId, deltaMinutes);
    const newTime = updatedMap[taskId] || 0;
    setDateTrackedTimeMap({ ...updatedMap });
    setLocalLastModified();

    // Trigger audio chime if task duration estimate is reached or surpassed for the first time
    const targetTask = activeDayTasks.find((t) => t.id === taskId);
    if (targetTask && targetTask.durationMinutes > 0) {
      if (prevTime < targetTask.durationMinutes && newTime >= targetTask.durationMinutes) {
        playCustomOrFallbackSound('task_complete');
      }
    }

    // Attach updated date-scoped time spent for syncing to history (excluding non-routine notes, untimed to-dos, and notices)
    const tasksWithDateTrackedTime = activeDayTasks
      .filter(isLoggableRoutineTask)
      .map((t) => ({
        ...t,
        timeSpentMinutes: updatedMap[t.id] || 0,
      }));

    syncDayActionToHistory(selectedDateStr, selectedDay as DayKey, tasksWithDateTrackedTime, completedTaskIds);
    onRefreshHistory();
  };

  const handleOpenEditModal = (task: TaskItem, e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    setEditingTask(task);
    setIsEditModalOpen(true);
  };

  const handleSaveTaskEdit = (
    updatedFields: Partial<TaskItem>,
    scope: 'today' | 'all',
    selectedRepeatDays?: DayKey[]
  ) => {
    if (!editingTask) return;
    const updatedSchedules = applyTaskEdit(
      schedules,
      editingTask,
      updatedFields,
      scope,
      selectedDay as DayKey,
      selectedRepeatDays
    );

    onUpdateSchedules(updatedSchedules);
    const dayTasks = updatedSchedules[selectedDay]?.tasks || [];
    syncDayActionToHistory(getDateForDayKey(selectedDay), selectedDay as DayKey, dayTasks, completedTaskIds);
    onRefreshHistory();

    setToastMessage(`[TASK UPDATED]: "${updatedFields.title || editingTask.title}" updated.`);
    setTimeout(() => setToastMessage(null), 4000);
    setEditingTask(null);
    setIsEditModalOpen(false);
  };

  // Time editing modal for tasks on this active day
  const [timeEditTargetTask, setTimeEditTargetTask] = useState<TaskItem | null>(null);
  const [customExactMinutes, setCustomExactMinutes] = useState<string>('0');

  const handleOpenTimeEditModal = (task: TaskItem, e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    setTimeEditTargetTask(task);
    const currentMins = dateTrackedTimeMap[task.id] || 0;
    setCustomExactMinutes(String(currentMins));
  };

  const handleSaveTimeEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeEditTargetTask) return;
    const newMinutes = Math.max(0, parseInt(customExactMinutes) || 0);
    const currentMinutes = dateTrackedTimeMap[timeEditTargetTask.id] || 0;
    const delta = newMinutes - currentMinutes;

    handleAdjustTime(timeEditTargetTask.id, delta);
    setToastMessage(`[TIME UPDATED]: "${timeEditTargetTask.title}" time set to ${newMinutes}m for ${selectedDateStr}`);
    setTimeout(() => setToastMessage(null), 4000);
    setTimeEditTargetTask(null);
  };

  // Toggle Live Timer
  const handleToggleTimer = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeTimerTaskId !== taskId && pomodoroRef.current?.isRunning()) {
      pomodoroRef.current.togglePlayPause();
    }
    if (activeTimerTaskId === taskId) {
      // Stopping timer: commit accumulated seconds to task minutes
      const additionalMinutes = Math.round(timerSeconds / 60);
      if (additionalMinutes > 0) {
        handleAdjustTime(taskId, additionalMinutes, e);
      }
      setActiveTimerTaskId(null);
      setTimerSeconds(0);
    } else {
      // If another timer was running, flush it
      if (activeTimerTaskId && timerSeconds > 0) {
        const mins = Math.round(timerSeconds / 60);
        if (mins > 0) {
          handleAdjustTime(activeTimerTaskId, mins, e);
        }
      }
      setActiveTimerTaskId(taskId);
      setTimerSeconds(0);
    }
  };

  // Helper to start live stopwatch timer on a specific task ID (called by Pomodoro start)
  const handleStartLiveStopwatchOnTask = (taskId: string) => {
    if (!taskId) return;
    if (activeTimerTaskId !== taskId) {
      if (activeTimerTaskId && timerSeconds > 0) {
        const mins = Math.round(timerSeconds / 60);
        if (mins > 0) {
          handleAdjustTime(activeTimerTaskId, mins);
        }
      }
      setActiveTimerTaskId(taskId);
      setTimerSeconds(0);
    }
  };

  // Helper to pause live stopwatch timer (called by Pomodoro pause/reset)
  const handlePauseLiveStopwatch = () => {
    if (activeTimerTaskId) {
      const additionalMinutes = Math.round(timerSeconds / 60);
      if (additionalMinutes > 0) {
        handleAdjustTime(activeTimerTaskId, additionalMinutes);
      }
      setActiveTimerTaskId(null);
      setTimerSeconds(0);
    }
  };

  // Add Task submit
  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const isUntimed = newTaskType === 'untimed_checklist' || newTaskType === 'untimed_note';
    const isCheckable = newTaskType === 'timed_routine' || newTaskType === 'untimed_checklist';
    const singleStartTime = parseSingleNoticeTime(newTimeSlot).formatted;
    const computedTime = isUntimed
      ? 'ANYTIME'
      : newTaskType === 'timed_note'
      ? singleStartTime
      : newTimeSlot.trim() || '19:00 – 20:00';

    const newTaskId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newTask: TaskItem = {
      id: newTaskId,
      title: newTitle.trim(),
      category: newCategory,
      time: computedTime,
      durationMinutes: isUntimed || newTaskType === 'timed_note' ? 0 : (newDuration > 0 ? newDuration : 45),
      timeSpentMinutes: 0,
      details: newDetails.trim() || (isUntimed ? 'Scratchpad item.' : 'Custom created task item.'),
      isScheduled: newIsScheduled,
      isRepetitive: newIsRepetitive,
      repeatDays: newIsRepetitive ? newRepeatDays : [selectedDay as DayKey],
      isCustom: true,
      oneTimeDate: newIsRepetitive ? undefined : selectedDateStr,
      taskType: newTaskType,
      isCheckable,
      isUntimed,
    };

    const targetDays = newIsRepetitive ? newRepeatDays : [selectedDay as DayKey];
    const updatedSchedules = { ...schedules };

    for (const dKey of targetDays) {
      if (updatedSchedules[dKey]) {
        updatedSchedules[dKey] = {
          ...updatedSchedules[dKey],
          tasks: sortTasksByStartTime([...updatedSchedules[dKey].tasks, { ...newTask }]),
        };
      }
    }

    onUpdateSchedules(updatedSchedules);
    if (isLoggableRoutineTask(newTask)) {
      const dayTasks = (updatedSchedules[selectedDay]?.tasks || [])
        .filter((t) => isTaskActiveForDate(t, selectedDateStr))
        .filter(isLoggableRoutineTask);
      syncDayActionToHistory(selectedDateStr, selectedDay as DayKey, dayTasks, completedTaskIds);
      onRefreshHistory();
    }

    // Reset form
    setNewTitle('');
    setNewDetails('');
    setNewTaskType('timed_routine');
    setIsAddingTask(false);
  };

  // Quick inline add for Scratchpad To-Dos and Notes (no logging to history or audit)
  const handleQuickAddScratchpad = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scratchpadInput.trim()) return;

    const newTaskId = `task-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const taskType: TaskType = scratchpadIsNote ? 'untimed_note' : 'untimed_checklist';
    const newTask: TaskItem = {
      id: newTaskId,
      title: scratchpadInput.trim(),
      category: 'work',
      time: 'ANYTIME',
      durationMinutes: 0,
      timeSpentMinutes: 0,
      details: scratchpadIsNote ? 'Daily reference note.' : 'Untimed to-do item.',
      isScheduled: true,
      isRepetitive: false,
      repeatDays: [selectedDay as DayKey],
      isCustom: true,
      oneTimeDate: selectedDateStr,
      taskType,
      isCheckable: !scratchpadIsNote,
      isUntimed: true,
    };

    const updatedSchedules = { ...schedules };
    if (updatedSchedules[selectedDay]) {
      updatedSchedules[selectedDay] = {
        ...updatedSchedules[selectedDay],
        tasks: [...updatedSchedules[selectedDay].tasks, newTask],
      };
    }

    onUpdateSchedules(updatedSchedules);
    setScratchpadInput('');
    setToastMessage(`[SCRATCHPAD ADDED]: "${newTask.title}" added to today's scratchpad.`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Quick toggle untimed task between checkable to-do and pure note (no logging to history or audit)
  const handleToggleUntimedType = (task: TaskItem) => {
    const isCurrentlyCheckable = task.taskType !== 'untimed_note' && task.isCheckable !== false;
    const newType: TaskType = isCurrentlyCheckable ? 'untimed_note' : 'untimed_checklist';
    const updatedSchedules = { ...schedules };
    if (updatedSchedules[selectedDay]) {
      updatedSchedules[selectedDay] = {
        ...updatedSchedules[selectedDay],
        tasks: updatedSchedules[selectedDay].tasks.map((t) =>
          t.id === task.id ? { ...t, taskType: newType, isCheckable: !isCurrentlyCheckable } : t
        ),
      };
    }
    onUpdateSchedules(updatedSchedules);
  };

  // Untimed tasks (Daily Scratchpad) active on this calendar date
  const untimedTasks = useMemo(() => {
    return activeDayTasks.filter(
      (t) => t.isUntimed === true || t.taskType === 'untimed_checklist' || t.taskType === 'untimed_note'
    );
  }, [activeDayTasks]);

  // Timed timeline tasks (strictly tasks with a time slot / not untimed)
  const scheduledTasks = useMemo(() => {
    return sortTasksByStartTime(
      activeDayTasks.filter(
        (t) =>
          t.isScheduled !== false &&
          !t.isUntimed &&
          t.taskType !== 'untimed_checklist' &&
          t.taskType !== 'untimed_note'
      )
    );
  }, [activeDayTasks]);

  const descheduledTasks = useMemo(() => {
    return sortTasksByStartTime(
      activeDayTasks.filter(
        (t) =>
          t.isScheduled === false &&
          !t.isUntimed &&
          t.taskType !== 'untimed_checklist' &&
          t.taskType !== 'untimed_note'
      )
    );
  }, [activeDayTasks]);

  // Core routine tasks that require completion (excludes timed_note, which are informational notices with no checkboxes)
  const coreRoutineTasks = useMemo(() => {
    return scheduledTasks.filter(
      (t) => t.taskType !== 'timed_note' && t.isCheckable !== false
    );
  }, [scheduledTasks]);

  const completedCount = coreRoutineTasks.filter((t) => completedTaskIds.includes(t.id)).length;
  const totalTasks = coreRoutineTasks.length;
  const percentage = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  // Untimed stats
  const untimedChecklistTasks = useMemo(() => {
    return untimedTasks.filter((t) => t.taskType !== 'untimed_note' && t.isCheckable !== false);
  }, [untimedTasks]);
  const untimedCompletedCount = untimedChecklistTasks.filter((t) => completedTaskIds.includes(t.id)).length;
  const untimedTotalCount = untimedChecklistTasks.length;

  // Uncompleted scheduled routine tasks
  const pendingScheduledTasks = coreRoutineTasks.filter((t) => !completedTaskIds.includes(t.id));

  // Current real-time clock
  const currentMinutes = currentClock.getHours() * 60 + currentClock.getMinutes();
  const currentTimeDisplay = `${String(currentClock.getHours()).padStart(2, '0')}:${String(
    currentClock.getMinutes()
  ).padStart(2, '0')}`;
  const todayDayName = schedules[todayKey]?.dayName || 'Today';

  // Map pending scheduled tasks with their parsed time range
  const pendingWithSlots = pendingScheduledTasks.map((t) => ({
    task: t,
    slot: parseTimeSlotRange(t.time, t.durationMinutes),
  }));

  // 1. Check if user is currently running a live stopwatch on a task
  const runningTimerTask = activeTimerTaskId
    ? scheduledTasks.find((t) => t.id === activeTimerTaskId)
    : undefined;

  // 1b. Check if user is running a Pomodoro session on a task
  const runningPomodoroTask = activePomodoroTaskId
    ? scheduledTasks.find((t) => t.id === activePomodoroTaskId)
    : undefined;

  // 2. Check if real-time clock falls inside an uncompleted task's time slot (only when viewing today)
  const matchedSlotTask = isToday
    ? pendingWithSlots.find(
        (item) =>
          item.slot &&
          currentMinutes >= item.slot.start &&
          currentMinutes < item.slot.end
      )?.task
    : undefined;

  // 3. Find future scheduled tasks whose start time is strictly after currentMinutes
  const futurePending = isToday
    ? pendingWithSlots
        .filter((item) => item.slot && item.slot.start > currentMinutes)
        .sort((a, b) => a.slot!.start - b.slot!.start)
    : [];
  const upcomingTaskByTime = futurePending.length > 0 ? futurePending[0].task : undefined;

  // 4. Overdue / backlog tasks whose scheduled end time was earlier than currentMinutes
  const overduePending = isToday
    ? pendingWithSlots
        .filter((item) => item.slot && item.slot.end <= currentMinutes)
        .sort((a, b) => a.slot!.start - b.slot!.start)
    : [];

  // Directive Mode determination
  type DirectiveMode = 'PREVIEW' | 'IN_SESSION' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED' | 'EMPTY';
  let directiveMode: DirectiveMode = 'EMPTY';
  let currentFocusTask: TaskItem | null = null;
  let nextUpcomingTask: TaskItem | null = null;

  if (scheduledTasks.length === 0) {
    directiveMode = 'EMPTY';
  } else if (pendingScheduledTasks.length === 0) {
    directiveMode = 'COMPLETED';
  } else if (!isToday) {
    // Inspecting a different day in the schedule cycle
    directiveMode = 'PREVIEW';
    currentFocusTask = pendingScheduledTasks[0];
    nextUpcomingTask = pendingScheduledTasks.length > 1 ? pendingScheduledTasks[1] : null;
  } else if (runningTimerTask || runningPomodoroTask || matchedSlotTask) {
    // Actively in session (live stopwatch, active pomodoro session, or current time slot match)
    directiveMode = 'IN_SESSION';
    currentFocusTask = (runningTimerTask || runningPomodoroTask || matchedSlotTask)!;
    nextUpcomingTask = upcomingTaskByTime || pendingScheduledTasks.find((t) => t.id !== currentFocusTask!.id) || null;
  } else if (upcomingTaskByTime) {
    // Standby before the next upcoming routine block
    directiveMode = 'UPCOMING';
    currentFocusTask = upcomingTaskByTime;
    nextUpcomingTask = futurePending.length > 1 ? futurePending[1].task : null;
  } else if (overduePending.length > 0) {
    // All scheduled routine hours for today have ended, but past tasks remain open!
    directiveMode = 'OVERDUE';
    currentFocusTask = overduePending[0].task;
    nextUpcomingTask = overduePending.length > 1 ? overduePending[1].task : null;
  } else {
    // Fallback if no slots matched
    currentFocusTask = pendingScheduledTasks[0];
    nextUpcomingTask = pendingScheduledTasks.length > 1 ? pendingScheduledTasks[1] : null;
  }

  const isDirectlyInSession = directiveMode === 'IN_SESSION';

  // Filtered task lists based on Quick Filter query [/]
  const filteredScheduledTasks = useMemo(() => {
    if (!filterQuery.trim()) return scheduledTasks;
    const q = filterQuery.toLowerCase().trim();
    return scheduledTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.time.toLowerCase().includes(q) ||
        (t.details && t.details.toLowerCase().includes(q))
    );
  }, [scheduledTasks, filterQuery]);

  const filteredDescheduledTasks = useMemo(() => {
    if (!filterQuery.trim()) return descheduledTasks;
    const q = filterQuery.toLowerCase().trim();
    return descheduledTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.time.toLowerCase().includes(q) ||
        (t.details && t.details.toLowerCase().includes(q))
    );
  }, [descheduledTasks, filterQuery]);

  const filteredUntimedTasks = useMemo(() => {
    if (!filterQuery.trim()) return untimedTasks;
    const q = filterQuery.toLowerCase().trim();
    return untimedTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.details && t.details.toLowerCase().includes(q))
    );
  }, [untimedTasks, filterQuery]);

  // Keyboard shortcuts listener for Tracker View actions: Space (Timer), X (Done), L (+15m), R (Reset), N (New), / (Filter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

      // Universal ESC Handler for Tracker View: Blurs active input and closes any open panel, modal, dropdown menu, or filter query
      if (e.key === 'Escape') {
        if (isInput) {
          target.blur();
        }
        e.preventDefault();

        if (isAddingTask) { setIsAddingTask(false); return; }
        if (isEditModalOpen) { setIsEditModalOpen(false); return; }
        if (isConfirmRemoveAllOpen) { setIsConfirmRemoveAllOpen(false); return; }
        if (isCycleActionsOpen) { setIsCycleActionsOpen(false); return; }
        if (actionModalOpen) { setActionModalOpen(false); return; }
        if (isManagerOpen) { setIsManagerOpen(false); return; }
        if (timeEditTargetTask !== null) { setTimeEditTargetTask(null); return; }
        if (filterQuery) { setFilterQuery(''); return; }
        return;
      }

      // Do NOT process background shortcuts when user is typing inside an input element
      if (isInput) {
        return;
      }

      // Do NOT process background shortcuts when N Task Panel or any modal is open
      if (
        isAnyModalOpen ||
        isAddingTask ||
        isEditModalOpen ||
        isConfirmRemoveAllOpen ||
        isCycleActionsOpen ||
        actionModalOpen ||
        isManagerOpen ||
        timeEditTargetTask !== null
      ) {
        return;
      }

      const shortcuts = getCustomShortcuts();

      // Start / Stop Stopwatch on current focus task
      if (isMatchingKey(e.key, shortcuts.toggle_timer)) {
        e.preventDefault();
        if (activeTimerTaskId) {
          // Stop running timer and credit accumulated time
          const runningTask = scheduledTasks.find((t) => t.id === activeTimerTaskId);
          const additionalMinutes = Math.round(timerSeconds / 60);
          if (additionalMinutes > 0) {
            handleAdjustTime(activeTimerTaskId, additionalMinutes);
          }
          setActiveTimerTaskId(null);
          setTimerSeconds(0);
          setToastMessage(
            `[STOPWATCH STOPPED]: ${additionalMinutes}m credited to ${runningTask?.title || 'task'}`
          );
          setTimeout(() => setToastMessage(null), 3000);
        } else if (currentFocusTask) {
          // Start timer on current directive task
          setActiveTimerTaskId(currentFocusTask.id);
          setTimerSeconds(0);
          setToastMessage(`[STOPWATCH STARTED]: Tracking "${currentFocusTask.title}"`);
          setTimeout(() => setToastMessage(null), 3000);
        }
      }

      // Toggle Complete on current directive task
      if (isMatchingKey(e.key, shortcuts.toggle_complete)) {
        if (currentFocusTask) {
          e.preventDefault();
          toggleTaskCompletion(currentFocusTask.id);
          const isNowDone = !completedTaskIds.includes(currentFocusTask.id);
          setToastMessage(
            isNowDone
              ? `[TASK COMPLETED]: "${currentFocusTask.title}"`
              : `[TASK REOPENED]: "${currentFocusTask.title}"`
          );
          setTimeout(() => setToastMessage(null), 3000);
        }
      }

      // Quick log time (+15m) to current directive task
      if (isMatchingKey(e.key, shortcuts.log_time)) {
        if (currentFocusTask) {
          e.preventDefault();
          handleAdjustTime(currentFocusTask.id, 15);
          const totalNow = (dateTrackedTimeMap[currentFocusTask.id] || 0) + 15;
          setToastMessage(`[+15M LOGGED]: "${currentFocusTask.title}" now has ${totalNow}m tracked`);
          setTimeout(() => setToastMessage(null), 3000);
        }
      }

      // Quick reduce time (-15m) from current directive task
      if (isMatchingKey(e.key, shortcuts.reduce_time)) {
        if (currentFocusTask) {
          e.preventDefault();
          const currentLogged = dateTrackedTimeMap[currentFocusTask.id] || 0;
          if (currentLogged > 0) {
            handleAdjustTime(currentFocusTask.id, -15);
            const totalNow = Math.max(0, currentLogged - 15);
            setToastMessage(`[-15M REDUCED]: "${currentFocusTask.title}" now has ${totalNow}m tracked`);
          } else {
            setToastMessage(`[0M TRACKED]: "${currentFocusTask.title}" is already at 0m`);
          }
          setTimeout(() => setToastMessage(null), 3000);
        }
      }

      // Start / Pause Pomodoro session (operating on whichever task is currently selected in dropdown)
      if (isMatchingKey(e.key, shortcuts.pomodoro_play_pause)) {
        e.preventDefault();
        const isNowRunning = pomodoroRef.current?.togglePlayPause();
        setToastMessage(
          isNowRunning
            ? '[POMODORO STARTED]: Session running'
            : '[POMODORO PAUSED]: Elapsed time logged to task'
        );
        setTimeout(() => setToastMessage(null), 3000);
      }

      // Reset Pomodoro Timer to preset duration
      if (isMatchingKey(e.key, shortcuts.pomodoro_reset)) {
        e.preventDefault();
        pomodoroRef.current?.reset();
        setToastMessage('[POMODORO RESET]: Timer reset to preset');
        setTimeout(() => setToastMessage(null), 3000);
      }

      // Add new task
      if (isMatchingKey(e.key, shortcuts.add_task)) {
        e.preventDefault();
        setIsAddingTask(true);
        setTimeout(() => {
          titleInputRef.current?.focus();
        }, 50);
      }

      // Quick Filter Search
      if (isMatchingKey(e.key, shortcuts.quick_filter)) {
        e.preventDefault();
        filterInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isAnyModalOpen,
    isAddingTask,
    isEditModalOpen,
    isConfirmRemoveAllOpen,
    isCycleActionsOpen,
    actionModalOpen,
    isManagerOpen,
    timeEditTargetTask,
    activeTimerTaskId,
    timerSeconds,
    currentFocusTask,
    scheduledTasks,
    completedTaskIds,
    dateTrackedTimeMap,
  ]);

  const asciiBar = generateAsciiProgressBar(completedCount, totalTasks, barWidth, asciiStyle);

  const daysList = [
    { key: 'mon', label: 'MON', code: schedules.mon?.code || 'MON' },
    { key: 'tue', label: 'TUE', code: schedules.tue?.code || 'TUE' },
    { key: 'wed', label: 'WED', code: schedules.wed?.code || 'WED' },
    { key: 'thu', label: 'THU', code: schedules.thu?.code || 'THU' },
    { key: 'fri', label: 'FRI', code: schedules.fri?.code || 'FRI' },
    { key: 'sat', label: 'SAT', code: schedules.sat?.code || 'SAT' },
    { key: 'sun', label: 'SUN', code: schedules.sun?.code || 'SUN' },
  ];

  const totalTasksInCycle = useMemo(() => {
    return Object.entries(schedules).reduce((sum, [dKey, s]) => {
      const dayDate = getDateForDayKey(dKey, baseDate);
      const active = (s.tasks || []).filter((t) => isTaskActiveForDate(t, dayDate));
      return sum + active.length;
    }, 0);
  }, [schedules, baseDate]);

  const activeTasksInCycle = useMemo(() => {
    return Object.entries(schedules).reduce((sum, [dKey, s]) => {
      const dayDate = getDateForDayKey(dKey, baseDate);
      const active = (s.tasks || []).filter(
        (t) => isTaskActiveForDate(t, dayDate) && t.isScheduled !== false
      );
      return sum + active.length;
    }, 0);
  }, [schedules, baseDate]);

  const parkedTasksInCycle = totalTasksInCycle - activeTasksInCycle;

  const copyAsciiReport = () => {
    const lines = [
      `=== ROUTINE TRACKER [${currentSchedule.dayName.toUpperCase()}] ===`,
      `CODE: ${currentSchedule.code} (${currentSchedule.categoryLabel})`,
      `PROGRESS: ${asciiBar} (${percentage}%)`,
      `SCHEDULED TASKS (${completedCount}/${totalTasks}):`,
      ...scheduledTasks.map((t) => {
        const isDone = completedTaskIds.includes(t.id);
        const spent = dateTrackedTimeMap[t.id] || 0;
        const timeLog = spent ? `[${spent}m spent]` : '';
        return `[${isDone ? 'DONE' : 'PENDING'}] ${t.time} | ${t.title} ${timeLog}`;
      }),
      ...(descheduledTasks.length > 0
        ? [
            `DESCHEDULED / PARKED (${descheduledTasks.length}):`,
            ...descheduledTasks.map((t) => `[DESCHEDULED] ${t.title}`),
          ]
        : []),
      `=== END REPORT ===`,
    ].join('\n');

    navigator.clipboard.writeText(lines).then(() => {
      setCopyFeedback('REPORT COPIED TO CLIPBOARD');
      setTimeout(() => setCopyFeedback(null), 2500);
    });
  };

  return (
    <div className="space-y-6 font-mono text-[var(--rt-text)]">
      {/* Schedule Cycle Selector Banner */}
      <div className="rt-pane">
        <div className="rt-sec-head text-xs px-4 py-2 font-bold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>_SCHEDULE_CYCLE_SELECTOR</span>
            <span className="text-[10px] tracking-widest uppercase rt-sec-head-sub">
              // REUSABLE ROUTINE TEMPLATE
            </span>
          </div>

          {/* Active Routine Cycle indicator */}
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="rt-tag px-2.5 py-0.5 font-bold">
              CYCLE: {weekStartStr} → {weekEndStr}
            </span>
            {selectedDay !== todayKey && (
              <button
                onClick={() => setSelectedDay(todayKey)}
                className="rt-btn-primary px-2 py-0.5 font-bold uppercase cursor-pointer"
                title="Jump back to today's active day routine"
              >
                [TODAY ({todayKey.toUpperCase()})]
              </button>
            )}
          </div>
        </div>

        <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {daysList.map((d) => {
              const isActive = selectedDay === d.key;
              const isTodayButton = todayKey === d.key;
              return (
                <button
                  key={d.key}
                  onClick={() => setSelectedDay(d.key)}
                  className={`px-3 py-1 text-xs cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'rt-nav-tab-active font-bold'
                      : 'rt-nav-tab'
                  }`}
                >
                  <span>{d.label}</span>
                  <span className="text-[10px] opacity-75">
                    [{d.code}]
                  </span>
                  {isTodayButton && (
                    <span
                      className={`text-[9px] px-1 py-0 font-bold ${
                        isActive ? 'rt-badge-active' : 'rt-btn-active'
                      }`}
                    >
                      TODAY
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedDay(todayKey);
              }}
              className="rt-btn-subtle px-2.5 py-1 text-xs cursor-pointer font-bold uppercase"
            >
              [JUMP TO TODAY]
            </button>

            {/* Cycle Actions Dropdown */}
            <div className="relative" ref={cycleActionsRef}>
              <button
                onClick={() => setIsCycleActionsOpen((prev) => !prev)}
                className={`px-2.5 py-1 text-xs cursor-pointer font-bold uppercase flex items-center gap-1.5 ${
                  isCycleActionsOpen ? 'rt-btn-accent' : 'rt-btn-subtle'
                }`}
                title="Cycle-wide routine actions and management"
              >
                <span>[CYCLE ACTIONS {isCycleActionsOpen ? '▲' : '▼'}]</span>
              </button>

              {isCycleActionsOpen && (
                <div className="absolute right-0 mt-1 w-64 rt-modal z-40 p-1.5 space-y-1 text-xs font-mono">
                  <div className="px-2 py-1 text-[10px] rt-muted border-b border-[var(--rt-border)] uppercase tracking-wider font-bold">
                    _CYCLE_MANAGEMENT
                  </div>

                  <button
                    onClick={() => {
                      setIsCycleActionsOpen(false);
                      setIsManagerOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs rt-btn-subtle cursor-pointer flex items-center justify-between font-bold"
                  >
                    <span>↻ RECURRING ROUTINES</span>
                    <span className="text-[10px] opacity-60">MANAGER</span>
                  </button>

                  <div className="border-t border-[var(--rt-border)] my-1" />

                  <button
                    onClick={() => {
                      setIsCycleActionsOpen(false);
                      setIsConfirmRemoveAllOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs rt-btn-accent cursor-pointer flex items-center justify-between font-bold"
                    title="Remove all tasks across all 7 days with audit safeguards"
                  >
                    <span>✕ REMOVE ALL TASKS</span>
                    <span className="text-[10px] opacity-75 font-mono">(ALL DAYS)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={() => setIsAddingTask(!isAddingTask)}
              className={`px-3 py-1 text-xs font-bold cursor-pointer uppercase ${
                isAddingTask ? 'rt-btn-subtle' : 'rt-btn-primary'
              }`}
            >
              {isAddingTask ? '[CLOSE FORM]' : '[+ ADD TASK]'}
            </button>
          </div>
        </div>

        {/* Selected Day Info Sub-strip */}
        <div className="border-t border-[var(--rt-border)] px-4 py-2 rt-recess flex flex-wrap items-center justify-between text-xs gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-[var(--rt-text)] uppercase">{currentSchedule.dayName}</span>
            <span className="rt-btn-accent text-[10px] font-mono font-bold px-1.5 py-0.5">
              {selectedDateStr}
            </span>
            <span className="opacity-40">|</span>
            <span className="text-[var(--rt-text)]/85">{currentSchedule.categoryLabel}</span>
            <span className="opacity-40">|</span>
            <span className="rt-prose text-xs">{currentSchedule.focusSummary}</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] rt-muted">
            <span>{scheduledTasks.length} SCHEDULED</span>
            <span>•</span>
            <span className={descheduledTasks.length > 0 ? 'rt-text-warn font-bold' : ''}>
              {descheduledTasks.length} PARKED
            </span>
          </div>
        </div>
      </div>

      {/* Action Notification Toast Banner */}
      {toastMessage && (
        <div className="rt-toast p-3 text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-2.5 h-2.5 rt-sec-dot animate-pulse" />
            <span className="font-mono tracking-tight">{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-[10px] font-bold uppercase px-2 py-0.5 rt-btn-subtle cursor-pointer"
          >
            [DISMISS]
          </button>
        </div>
      )}

      {/* Sliding Task Specification Panel */}
      {isAddingTask && (
        <div className="rt-pane border-l-3 border-l-[var(--rt-accent)]">
          <div className="rt-sec-head px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rt-sec-dot inline-block animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider">
                _NEW_TASK_SPECIFICATION // ADD TO SCHEDULE
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] rt-sec-head-sub">TARGET DAY: {currentSchedule.dayName.toUpperCase()}</span>
              <button
                type="button"
                onClick={() => setIsAddingTask(false)}
                className="rt-btn-subtle px-2.5 py-0.5 text-[11px] font-bold uppercase cursor-pointer"
                title="Close Task Specification Panel (Hotkey: Esc)"
              >
                [X CLOSE (ESC)]
              </button>
            </div>
          </div>

          <form onSubmit={handleAddTaskSubmit} className="p-4 md:p-6 space-y-4 text-xs">
            {/* Task Type / Behavior Selection */}
            <div className="space-y-1.5 rt-recess p-2.5">
              <span className="text-[10px] rt-muted uppercase font-bold block">
                TASK TYPE &amp; TRACKING MODE:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewTaskType('timed_routine');
                    if (newTimeSlot === 'ANYTIME' || !newTimeSlot.includes('–')) {
                      setNewTimeSlot('19:00 – 20:00');
                      setNewDuration(60);
                    }
                  }}
                  className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                    newTaskType === 'timed_routine'
                      ? 'rt-nav-tab-active'
                      : 'rt-nav-tab'
                  }`}
                >
                  [ROUTINE (TIMED)]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewTaskType('timed_note');
                    setNewTimeSlot(parseSingleNoticeTime(newTimeSlot).formatted);
                    setNewDuration(0);
                  }}
                  className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                    newTaskType === 'timed_note'
                      ? 'rt-nav-tab-active'
                      : 'rt-nav-tab'
                  }`}
                >
                  [TIMED NOTICE]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewTaskType('untimed_checklist');
                    setNewTimeSlot('ANYTIME');
                    setNewDuration(0);
                  }}
                  className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                    newTaskType === 'untimed_checklist'
                      ? 'rt-nav-tab-active'
                      : 'rt-nav-tab'
                  }`}
                >
                  [CHECKLIST ITEM]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewTaskType('untimed_note');
                    setNewTimeSlot('ANYTIME');
                    setNewDuration(0);
                  }}
                  className={`px-2 py-1.5 text-[10px] font-bold text-center cursor-pointer uppercase ${
                    newTaskType === 'untimed_note'
                      ? 'rt-nav-tab-active'
                      : 'rt-nav-tab'
                  }`}
                >
                  [DAILY NOTE]
                </button>
              </div>
              <p className="text-[10px] rt-prose">
                {newTaskType === 'timed_routine' && 'Timed schedule routine with full stopwatch, Pomodoro, and progress tracking.'}
                {newTaskType === 'timed_note' && 'Milestone notice at a specific time in the schedule. No timers, no checkboxes.'}
                {newTaskType === 'untimed_checklist' && 'All-day to-do in the daily scratchpad. Checkable [ ] / [X], does not affect routine progress.'}
                {newTaskType === 'untimed_note' && 'All-day pure text reference note in the scratchpad (no checkbox, no timers).'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] rt-muted uppercase font-bold block">
                  TASK TITLE *
                </label>
                <input
                  ref={titleInputRef}
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Deep Learning Architecture Review"
                  required
                  className="w-full rt-input px-3 py-1.5 text-xs"
                />
              </div>

              <CategorySelect
                value={newCategory}
                onChange={(cat) => setNewCategory(cat as TaskCategory)}
              />
            </div>

            {/* Time Assignment based on Mode */}
            {newTaskType === 'timed_note' ? (
              <div className="space-y-1">
                <NoticeTimePicker
                  time={newTimeSlot}
                  onChange={(newT) => {
                    setNewTimeSlot(newT);
                    setNewDuration(0);
                  }}
                />
                <span className="text-[10px] rt-muted font-mono block">
                  [APPEARS AS A HORIZONTAL MILESTONE LINE AT THIS EXACT TIME]
                </span>
              </div>
            ) : newTaskType === 'timed_routine' ? (
              <div className="space-y-1">
                <TaskTimeBlockPicker
                  timeSlot={newTimeSlot}
                  durationMinutes={newDuration}
                  onChange={(newSlot, newDur) => {
                    setNewTimeSlot(newSlot);
                    setNewDuration(newDur);
                  }}
                />
              </div>
            ) : (
              <div className="rt-recess p-2.5 flex items-center justify-between text-xs">
                <span className="rt-muted uppercase font-bold text-[10px]">TIME ASSIGNMENT:</span>
                <span className="font-mono text-[var(--rt-text)] font-bold">[ANYTIME // ALL-DAY SCRATCHPAD]</span>
              </div>
            )}

            {/* Recurrence Type */}
            <div className="rt-recess p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] rt-muted uppercase font-bold">
                  RECURRENCE TYPE:
                </span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={newIsRepetitive}
                      onChange={() => setNewIsRepetitive(true)}
                      className="accent-[var(--rt-accent)]"
                    />
                    <span>REPETITIVE</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={!newIsRepetitive}
                      onChange={() => setNewIsRepetitive(false)}
                      className="accent-[var(--rt-accent)]"
                    />
                    <span>ONE-TIME</span>
                  </label>
                </div>
              </div>
            </div>

            {/* If repetitive, choose which days */}
            {newIsRepetitive && (
              <div className="space-y-1.5 rt-recess p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] rt-muted uppercase font-bold">
                    REPEAT ON DAYS:
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setNewRepeatDays(['mon', 'wed', 'fri'])}
                      className="rt-btn-subtle px-1.5 py-0.5 text-[10px] cursor-pointer"
                    >
                      A-DAYS (M/W/F)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRepeatDays(['tue', 'thu'])}
                      className="rt-btn-subtle px-1.5 py-0.5 text-[10px] cursor-pointer"
                    >
                      B-DAYS (T/TH)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRepeatDays(['sat', 'sun'])}
                      className="rt-btn-subtle px-1.5 py-0.5 text-[10px] cursor-pointer"
                    >
                      WEEKENDS
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as DayKey[]).map((d) => {
                    const isChecked = newRepeatDays.includes(d);
                    return (
                      <label
                        key={d}
                        className={`px-2 py-1 text-xs cursor-pointer font-bold uppercase ${
                          isChecked ? 'rt-nav-tab-active' : 'rt-nav-tab'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setNewRepeatDays([...newRepeatDays, d]);
                            } else {
                              setNewRepeatDays(newRepeatDays.filter((k) => k !== d));
                            }
                          }}
                          className="hidden"
                        />
                        {d.toUpperCase()}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] rt-muted uppercase font-bold block">
                DETAILS &amp; NOTES
              </label>
              <textarea
                value={newDetails}
                onChange={(e) => setNewDetails(e.target.value)}
                placeholder="Specific instructions, neuroplastic focus, or resources..."
                rows={2}
                className="w-full rt-input px-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--rt-border)]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsScheduled}
                  onChange={(e) => setNewIsScheduled(e.target.checked)}
                  className="accent-[var(--rt-accent)]"
                />
                <span className="font-bold">SCHEDULE IMMEDIATELY FOR TODAY</span>
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingTask(false)}
                  className="rt-btn-subtle px-3 py-1 text-xs cursor-pointer uppercase font-bold"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="rt-btn-primary px-4 py-1 text-xs font-bold cursor-pointer uppercase"
                >
                  SAVE &amp; COMMIT TASK
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Main Two-Column Editorial Grid */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left Column: _DAILY_SCRATCHPAD & _TIMELINE_LOG */}
        <div className="flex-1 flex flex-col gap-6">
          {/* _DAILY_SCRATCHPAD // UNTIMED TO-DOS & NOTES */}
          <section className="rt-pane">
            <div className="rt-sec-head text-xs px-4 py-2 font-bold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span className="tracking-wider">_DAILY_SCRATCHPAD // UNTIMED TO-DOS &amp; NOTES</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono font-bold rt-sec-head-sub">
                  [{untimedCompletedCount}/{untimedTotalCount} COMPLETED]
                </span>
                <span className="text-[9px] uppercase rt-sec-head-sub">
                  {currentSchedule.dayName.toUpperCase()}
                </span>
              </div>
            </div>
            {untimedTotalCount > 0 && (
              <div className="rt-hud-bar">
                <div
                  className="rt-hud-bar-fill"
                  style={{
                    width: `${Math.round((untimedCompletedCount / untimedTotalCount) * 100)}%`,
                  }}
                />
              </div>
            )}

            <div className="p-4 space-y-3 font-mono text-xs">
              {/* Fast Inline Entry Input */}
              <form onSubmit={handleQuickAddScratchpad} className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 flex items-center rt-input px-3">
                  <input
                    type="text"
                    value={scratchpadInput}
                    onChange={(e) => setScratchpadInput(e.target.value)}
                    placeholder={
                      scratchpadIsNote
                        ? 'Quick note / memo (Enter to save)...'
                        : 'Quick untimed to-do item (Enter to save)...'
                    }
                    className="w-full bg-transparent py-1.5 text-xs text-[var(--rt-text)] focus:outline-none placeholder:text-[var(--rt-muted)]/70"
                  />
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setScratchpadIsNote(!scratchpadIsNote)}
                    className={`px-2.5 py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                      scratchpadIsNote ? 'rt-btn-accent' : 'rt-btn-subtle'
                    }`}
                    title="Toggle between Checkable To-Do and Pure Reference Note"
                  >
                    {scratchpadIsNote ? '[TYPE: NOTE]' : '[TYPE: TO-DO]'}
                  </button>
                  <button
                    type="submit"
                    className="rt-btn-primary px-3 py-1.5 text-[10px] font-bold uppercase cursor-pointer"
                  >
                    [+ ADD]
                  </button>
                </div>
              </form>

              {/* List of Untimed Scratchpad Items */}
              {filteredUntimedTasks.length === 0 ? (
                <div className="p-3 border border-dashed border-[var(--rt-border)] text-center text-[11px] rt-muted">
                  NO ALL-DAY TO-DOS OR NOTES LOGGED FOR TODAY. USE QUICK-ADD ABOVE.
                </div>
              ) : (
                <div className="divide-y divide-[var(--rt-border)] rt-recess">
                  {filteredUntimedTasks.map((task) => {
                    const isCompleted = completedTaskIds.includes(task.id);
                    const isPureNote = task.taskType === 'untimed_note' || task.isCheckable === false;

                    return (
                      <div
                        key={task.id}
                        className={`group p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                          isCompleted && !isPureNote
                            ? 'rt-rail-active opacity-60 hover:opacity-95'
                            : 'rt-rail-muted hover:bg-[var(--rt-pane)]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          {isPureNote ? (
                            <span className="text-[10px] px-1.5 py-0.5 rt-tag font-mono font-bold shrink-0">
                              // NOTE
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleTaskCompletion(task.id)}
                              className={`text-[10px] px-1.5 py-0.5 font-mono font-bold shrink-0 cursor-pointer ${
                                isCompleted ? 'rt-badge-active' : 'rt-btn-subtle'
                              }`}
                              title="Click to toggle to-do completion"
                            >
                              {isCompleted ? '[X]' : '[ ]'}
                            </button>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rt-title text-[13px] sm:text-sm break-words ${
                                  isCompleted && !isPureNote ? 'line-through rt-muted' : ''
                                }`}
                              >
                                {task.title}
                              </span>
                              <span className="text-[9px] uppercase rt-tag px-1 py-0">
                                {getCategoryLabel(task.category)}
                              </span>
                              <span className="text-[9px] uppercase rt-muted font-mono">
                                [ALL-DAY]
                              </span>
                            </div>
                            {task.details &&
                              task.details !== 'Untimed to-do item.' &&
                              task.details !== 'Daily reference note.' &&
                              task.details !== 'Scratchpad item.' && (
                                <p className="text-[11px] rt-prose mt-0.5 leading-relaxed">
                                  {task.details}
                                </p>
                              )}
                          </div>
                        </div>

                        {/* Quick actions: Toggle Note/Checklist, Edit, Delete */}
                        <div className="rt-actions-quiet flex items-center gap-1.5 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleUntimedType(task)}
                            className="rt-btn-ghost px-1.5 py-0.5 text-[9px] uppercase cursor-pointer"
                            title={isPureNote ? 'Convert to checkable to-do' : 'Convert to pure note (remove checkbox)'}
                          >
                            {isPureNote ? '[MAKE TO-DO]' : '[MAKE NOTE]'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleOpenEditModal(task, e)}
                            className="rt-btn-ghost px-1.5 py-0.5 text-[9px] uppercase cursor-pointer"
                          >
                            [EDIT]
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleRequestDelete(task, e)}
                            className="rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] px-1.5 py-0.5 text-[9px] uppercase cursor-pointer"
                          >
                            [DEL]
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* _TIMELINE_LOG */}
          <section className="flex-1 flex flex-col rt-pane">
            <div className="rt-sec-head text-sm px-4 py-2 font-bold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>_TIMELINE_LOG</span>
              </div>
              <span className="text-xs rt-sec-head-sub font-mono font-normal">
                [{completedCount}/{totalTasks} COMPLETED · {percentage}%]
              </span>
            </div>
            <div className="rt-hud-bar">
              <div className="rt-hud-bar-fill" style={{ width: `${percentage}%` }} />
            </div>

          <div className="p-4 md:p-6 space-y-4 flex-1">
            {/* _CURRENT_DIRECTIVE: WHAT TO DO RIGHT NOW */}
            {currentFocusTask && !completedTaskIds.includes(currentFocusTask.id) ? (() => {
              const isWarnDirective =
                directiveMode === 'UPCOMING' || directiveMode === 'OVERDUE';
              return (
              <div
                className={`group ${
                  isWarnDirective
                    ? 'rt-card-warn rt-rail-warn'
                    : 'rt-card-active rt-rail-active'
                }`}
              >
                <div
                  className={`px-4 py-2 flex flex-wrap items-center justify-between gap-2 ${
                    isWarnDirective ? 'rt-sec-head-warn' : 'rt-sec-head-active'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block w-2.5 h-2.5 bg-current ${
                        isDirectlyInSession ? 'animate-ping' : ''
                      }`}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      {directiveMode === 'PREVIEW'
                        ? `_SCHEDULED_DIRECTIVE // PREVIEWING ${currentSchedule.dayName.toUpperCase()}`
                        : directiveMode === 'IN_SESSION'
                        ? '_CURRENT_DIRECTIVE // ACTIVE IN-PROGRESS'
                        : directiveMode === 'UPCOMING'
                        ? `_CURRENT_DIRECTIVE // STANDBY (NO TASK AT ${currentTimeDisplay})`
                        : `_CURRENT_DIRECTIVE // DAY ROUTINES CONCLUDED (${currentTimeDisplay})`}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 ${
                      isWarnDirective ? 'rt-badge-warn' : 'rt-badge-active'
                    }`}
                  >
                    {directiveMode === 'PREVIEW'
                      ? `PREVIEWING ${currentSchedule.dayName.toUpperCase()}`
                      : activePomodoroTaskId === currentFocusTask.id
                      ? 'POMODORO IN PROGRESS'
                      : activeTimerTaskId === currentFocusTask.id
                      ? 'STOPWATCH RUNNING'
                      : matchedSlotTask?.id === currentFocusTask.id
                      ? 'CURRENT TIME SLOT MATCH'
                      : directiveMode === 'UPCOMING'
                      ? 'NEXT UPCOMING TASK'
                      : `OVERDUE BACKLOG (${overduePending.length} PENDING)`}
                  </span>
                </div>

                <div className="p-4 space-y-3">
                  {/* Day Context Switcher Banner if Previewing another day or historical week */}
                  {directiveMode === 'PREVIEW' && (
                    <div className="rt-recess px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] rt-muted">
                        Viewing schedule for <strong className="text-[var(--rt-text)]">{currentSchedule.dayName}</strong> ({selectedDateStr}). Today is <strong className="text-[var(--rt-text)]">{todayDayName}</strong> ({getTodayDateStr()}).
                      </span>
                      <button
                        onClick={() => {
                          setSelectedDay(todayKey);
                        }}
                        className="text-[10px] font-bold rt-btn-primary px-2 py-0.5 uppercase cursor-pointer"
                      >
                        [SWITCH TO TODAY ({todayKey.toUpperCase()})]
                      </button>
                    </div>
                  )}

                  {/* Notice if upcoming has earlier overdue tasks */}
                  {directiveMode === 'UPCOMING' && overduePending.length > 0 && (
                    <div className="rt-recess rt-rail-warn px-3 py-1.5 text-[11px] rt-muted flex items-center justify-between">
                      <span>
                        Notice: <strong className="rt-text-warn">{overduePending.length} task(s)</strong> from earlier today remain uncompleted.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {directiveMode === 'UPCOMING' && (
                          <span className="rt-btn-warn text-[9px] font-bold px-1.5 py-0.5 tracking-wider">
                            NEXT
                          </span>
                        )}
                        {directiveMode === 'OVERDUE' && (
                          <span className="rt-btn-warn text-[9px] font-bold px-1.5 py-0.5 tracking-wider">
                            OVERDUE
                          </span>
                        )}
                        {directiveMode === 'PREVIEW' && (
                          <span className="rt-tag text-[9px] font-bold px-1.5 py-0.5 tracking-wider">
                            TARGET
                          </span>
                        )}
                        <span className="rt-title text-base md:text-[18px]">
                          {currentFocusTask.title}
                        </span>
                        <span className="text-[10px] uppercase rt-tag px-1.5 py-0 font-bold">
                          {currentFocusTask.category}
                        </span>
                        <span
                          className={`text-xs font-mono font-bold ${
                            isWarnDirective ? 'rt-text-warn' : 'rt-text-active'
                          }`}
                        >
                          [{currentFocusTask.time}]
                        </span>
                        {directiveMode === 'OVERDUE' && (
                          <span className="rt-btn-accent text-[9px] font-bold px-1.5 py-0 tracking-wider">
                            MISSED / OPEN
                          </span>
                        )}
                      </div>
                      <p className="text-xs rt-prose leading-relaxed">
                        {currentFocusTask.details || 'No additional instructions logged.'}
                      </p>
                      {directiveMode === 'OVERDUE' && (
                        <p className="text-[11px] rt-muted font-mono italic">
                          All scheduled routine hours for today have ended. This task was scheduled earlier at {currentFocusTask.time} and remains open.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {activePomodoroTaskId === currentFocusTask.id ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            pomodoroRef.current?.togglePlayPause();
                          }}
                          className="px-3 py-1.5 text-xs font-bold rt-badge-active animate-pulse cursor-pointer uppercase"
                          title="Pomodoro focus session active on this task (Hotkey: P to pause)"
                        >
                          [POMODORO RUNNING (P)]
                        </button>
                      ) : (
                        <button
                          onClick={(e) => handleToggleTimer(currentFocusTask.id, e)}
                          className={`px-3 py-1.5 text-xs font-bold cursor-pointer uppercase ${
                            activeTimerTaskId === currentFocusTask.id
                              ? 'rt-badge-active animate-pulse'
                              : 'rt-btn-active'
                          }`}
                        >
                          {activeTimerTaskId === currentFocusTask.id
                            ? `[STOPWATCH: ${Math.floor(timerSeconds / 60)}:${String(
                                timerSeconds % 60
                              ).padStart(2, '0')}]`
                            : directiveMode === 'UPCOMING'
                            ? '[START EARLY]'
                            : directiveMode === 'OVERDUE'
                            ? '[START LATE]'
                            : '[START TIMER]'}
                        </button>
                      )}

                      <button
                        onClick={() => toggleTaskCompletion(currentFocusTask.id)}
                        className="px-3 py-1.5 text-xs font-bold rt-btn-primary cursor-pointer uppercase"
                      >
                        [MARK DONE]
                      </button>

                      <button
                        onClick={(e) => handleOpenTimeEditModal(currentFocusTask, e)}
                        className="px-2.5 py-1.5 text-xs font-bold rt-btn-subtle cursor-pointer uppercase"
                        title="Edit exact tracked time for current directive task"
                      >
                        [EDIT TIME]
                      </button>

                      <div className="rt-actions-quiet flex items-center gap-1.5">
                        <button
                          onClick={(e) => handleOpenEditModal(currentFocusTask, e)}
                          className="px-2 py-1.5 text-xs font-bold rt-btn-ghost cursor-pointer uppercase"
                          title="Edit this directive task"
                        >
                          [EDIT]
                        </button>

                        <button
                          onClick={(e) => handleAdjustTime(currentFocusTask.id, 15, e)}
                          className="px-2 py-1.5 text-xs font-bold rt-btn-ghost cursor-pointer"
                        >
                          +15m
                        </button>

                        <button
                          onClick={(e) => handleAdjustTime(currentFocusTask.id, -15, e)}
                          className="px-2 py-1.5 text-xs font-bold rt-btn-ghost cursor-pointer"
                        >
                          -15m
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* SHOW NEXT UPCOMING TASK BANNER */}
                  {nextUpcomingTask && (
                    <div className="rt-dashed-t pt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rt-btn-warn text-[9px] font-bold px-1.5 py-0.5 tracking-wider">
                          {directiveMode === 'OVERDUE'
                            ? 'NEXT OVERDUE:'
                            : isDirectlyInSession
                            ? 'NEXT:'
                            : 'FOLLOWED BY:'}
                        </span>
                        <span className="rt-title text-xs sm:text-sm">
                          {nextUpcomingTask.title}
                        </span>
                        <span className="font-mono rt-muted text-xs font-bold">
                          [{nextUpcomingTask.time}]
                        </span>
                        <span className="text-[10px] uppercase rt-tag px-1 py-0 font-bold">
                          {nextUpcomingTask.category}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={(e) => handleOpenEditModal(nextUpcomingTask, e)}
                          className="rt-actions-quiet rt-btn-ghost px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                          title="Edit next upcoming task"
                        >
                          [EDIT NEXT]
                        </button>
                        <button
                          onClick={(e) => handleToggleTimer(nextUpcomingTask.id, e)}
                          className="rt-btn-active px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                          title="Start timer on next task early"
                        >
                          [START EARLY]
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              );
            })() : scheduledTasks.length > 0 && completedCount === scheduledTasks.length ? (
              <div className="rt-card-active p-4 text-center space-y-1">
                <div className="text-xs font-bold rt-text-active uppercase tracking-wider">
                  *** ALL SCHEDULED TASKS COMPLETED FOR {currentSchedule.dayName.toUpperCase()} ***
                </div>
                <p className="text-xs rt-prose">
                  Daily directive satisfied (100%). System standing by.
                </p>
              </div>
            ) : null}

            {/* Quick Filter Search Bar */}
            <div className="flex items-center gap-2 rt-recess p-2 text-xs">
              <span className="rt-text-accent font-bold font-mono">[/] FILTER:</span>
              <input
                ref={filterInputRef}
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setFilterQuery('');
                    filterInputRef.current?.blur();
                  }
                }}
                placeholder="Filter tasks by title, category, or time... (Press / to focus, Esc to clear)"
                className="flex-1 bg-transparent border-none text-[var(--rt-text)] text-xs focus:outline-none placeholder:text-[var(--rt-muted)]/70 font-mono"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterQuery('');
                    filterInputRef.current?.focus();
                  }}
                  className="text-[10px] uppercase font-bold rt-btn-subtle px-1.5 py-0.5 cursor-pointer"
                >
                  [CLEAR (ESC)]
                </button>
              )}
            </div>

            {/* SCHEDULED ACTIVE TASKS */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] rt-muted uppercase font-bold tracking-wider">
                <span>
                  ACTIVE SCHEDULED TASKS ({filteredScheduledTasks.length}
                  {filterQuery ? ` / ${scheduledTasks.length}` : ''})
                </span>
                {scheduledTasks.length > 0 && (
                  <button
                    onClick={handleDescheduleAllToday}
                    className="rt-btn-subtle px-2 py-0.5 text-[10px] cursor-pointer uppercase"
                    title="Park/deschedule all active tasks for today in 1 click"
                  >
                    [DESCHEDULE ALL TODAY]
                  </button>
                )}
              </div>

              {scheduledTasks.length === 0 ? (
                <div className="p-6 border border-dashed border-[var(--rt-border)] text-center text-xs rt-muted">
                  NO TASKS CURRENTLY SCHEDULED FOR {currentSchedule.dayName.toUpperCase()}. USE [+ ADD TASK] ABOVE OR ACTIVATE PARKED TASKS BELOW.
                </div>
              ) : filteredScheduledTasks.length === 0 ? (
                <div className="p-6 border border-dashed border-[var(--rt-border)] text-center text-xs rt-muted">
                  NO TASKS MATCHING &quot;{filterQuery.toUpperCase()}&quot;. PRESS [ESC] TO CLEAR FILTER.
                </div>
              ) : (
                filteredScheduledTasks.map((task) => {
                  const isCompleted = completedTaskIds.includes(task.id);
                  const isInProgress = currentFocusTask?.id === task.id && !isCompleted;
                  const isTimerRunning = activeTimerTaskId === task.id;
                  const isPomodoroRunning = activePomodoroTaskId === task.id;
                  const timeSpent = dateTrackedTimeMap[task.id] || 0;
                  const matches = findRoutineMatches(task, schedules);
                  const isRecurringAcrossDays = matches.length > 1;
                  const isNotice = task.taskType === 'timed_note';

                  // Timed Notice: Render as a sleek dark milestone divider line between tasks (not a box)
                  if (isNotice) {
                    const noticeDisplayTime = parseSingleNoticeTime(task.time).formatted;
                    return (
                      <div
                        key={task.id}
                        className="py-2.5 my-1 flex items-center gap-2 font-mono group"
                      >
                        <div className="h-px bg-[var(--rt-border-strong)] flex-grow" />
                        <div className="flex flex-wrap items-center gap-2 px-3 py-1 rt-recess border border-[var(--rt-border-strong)] text-[var(--rt-text)] text-xs shrink-0 font-mono">
                          <span className="font-bold rt-btn-warn px-1.5 py-0.5 text-[10px]">
                            {noticeDisplayTime}
                          </span>
                          <span className="rt-muted font-bold">//</span>
                          <span className="rt-title text-[13px]">
                            {task.title}
                          </span>
                          {task.details &&
                            task.details !== 'Custom created task item.' &&
                            task.details !== 'Scratchpad item.' && (
                              <span className="text-[11px] rt-prose font-normal">
                                — {task.details}
                              </span>
                            )}
                          <span className="text-[9px] uppercase rt-tag px-1 py-0">
                            {getCategoryLabel(task.category)}
                          </span>
                          <div className="rt-actions-quiet flex items-center gap-1.5 ml-1 border-l border-[var(--rt-border)] pl-2">
                            <button
                              onClick={(e) => handleOpenEditModal(task, e)}
                              className="text-[10px] rt-muted hover:text-[var(--rt-text)] uppercase font-bold cursor-pointer"
                              title="Edit milestone notice"
                            >
                              [EDIT]
                            </button>
                            <button
                              onClick={(e) => handleRequestDelete(task, e)}
                              className="text-[10px] rt-muted hover:text-[var(--rt-accent)] uppercase font-bold cursor-pointer"
                              title="Delete milestone notice"
                            >
                              [DEL]
                            </button>
                          </div>
                        </div>
                        <div className="h-px bg-[var(--rt-border-strong)] flex-grow" />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={task.id}
                      className={`group p-3.5 space-y-2 ${
                        isCompleted
                          ? 'rt-recess rt-rail-active opacity-60 hover:opacity-95'
                          : isInProgress || isTimerRunning || isPomodoroRunning
                          ? 'rt-card-active rt-rail-active'
                          : task.highlight
                          ? 'rt-card rt-rail-accent'
                          : 'rt-card rt-rail-muted'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        {/* Status Checkbox & Title */}
                        <div
                          onClick={() => toggleTaskCompletion(task.id)}
                          className="flex items-start gap-2.5 cursor-pointer flex-1"
                        >
                          <span
                            className={`text-xs px-2 py-0.5 font-bold shrink-0 ${
                              isCompleted
                                ? 'rt-badge-active'
                                : isInProgress
                                ? 'rt-btn-active'
                                : 'rt-tag'
                            }`}
                          >
                            {isCompleted ? '[DONE]' : isInProgress ? '[IN_PROGRESS]' : '[PENDING]'}
                          </span>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rt-title text-[14px] sm:text-[15px] ${
                                  isCompleted ? 'line-through rt-muted' : ''
                                }`}
                              >
                                {task.title}
                              </span>

                              {isInProgress && (
                                <span className="rt-badge-active text-[9px] font-bold px-1.5 py-0 tracking-wider">
                                  &gt;&gt; IN PROGRESS &lt;&lt;
                                </span>
                              )}

                              {isPomodoroRunning && (
                                <span className="rt-btn-active text-[9px] font-bold px-1.5 py-0 tracking-wider animate-pulse">
                                  POMODORO ACTIVE
                                </span>
                              )}

                              <span className="text-xs font-mono rt-muted">
                                [{task.time}]
                              </span>

                              <span className="text-[10px] uppercase rt-tag px-1 py-0">
                                {getCategoryLabel(task.category)}
                              </span>

                              {isRecurringAcrossDays ? (
                                <span
                                  className="rt-tag px-1 py-0 text-[9px] font-mono"
                                  title={`Recurring across ${matches.length} days: ${matches.map((m) => m.dayKey.toUpperCase()).join(', ')}`}
                                >
                                  RECURRING ({matches.length}D)
                                </span>
                              ) : (
                                <span className="text-[10px] uppercase rt-muted font-mono">
                                  {task.oneTimeDate ? `[ONE-TIME: ${task.oneTimeDate}]` : task.isRepetitive === false ? '[ONE-TIME]' : '[REPETITIVE]'}
                                </span>
                              )}

                              {task.highlight && (
                                <span className="rt-btn-primary text-[9px] font-bold px-1 py-0">
                                  PRIORITY
                                </span>
                              )}
                            </div>

                            <p className="text-xs rt-prose mt-1 leading-relaxed">
                              {task.details}
                            </p>
                          </div>
                        </div>

                        {/* Edit, Deschedule & Delete Actions */}
                        <div className="rt-actions-quiet flex items-center gap-1.5 self-end sm:self-center shrink-0">
                          <button
                            onClick={(e) => handleOpenEditModal(task, e)}
                            className="rt-btn-ghost px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Edit task specifications, category, time, or recurrence"
                          >
                            [EDIT]
                          </button>

                          <button
                            onClick={(e) => handleRequestDeschedule(task, e)}
                            className="rt-btn-ghost px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Deschedule / park this task (today only or all days)"
                          >
                            [DESCHEDULE]
                          </button>

                          <button
                            onClick={(e) => handleRequestDelete(task, e)}
                            className="rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Delete task (today only or erase forever from all days)"
                          >
                            [DEL]
                          </button>
                        </div>
                      </div>

                      {/* TIME TRACKER CONTROLS FOR THIS TASK */}
                      <div className="rt-dashed-t pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div
                          onClick={(e) => handleOpenTimeEditModal(task, e)}
                          className="flex items-center gap-2 cursor-pointer"
                          title="Click to edit tracked time for this task on this day"
                        >
                          <span className="text-[10px] rt-muted uppercase font-bold">
                            TIME TRACKED:
                          </span>
                          <span className="font-bold text-[var(--rt-text)] font-mono hover:underline underline-offset-2">
                            {formatMinutes(timeSpent)} / {task.durationMinutes}m planned
                          </span>

                          {timeSpent >= task.durationMinutes && (
                            <span className="rt-badge-active text-[9px] font-bold px-1 py-0">
                              GOAL MET
                            </span>
                          )}
                          <span className="rt-actions-quiet text-[10px] font-mono rt-muted">
                            [EDIT]
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {/* Live Timer / Pomodoro button */}
                          {isPomodoroRunning ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                pomodoroRef.current?.togglePlayPause();
                              }}
                              className="px-2 py-0.5 text-xs font-bold rt-badge-active animate-pulse cursor-pointer uppercase"
                              title="Pomodoro focus session active on this task (Hotkey: P)"
                            >
                              [POMODORO RUNNING (P)]
                            </button>
                          ) : (
                            <button
                              onClick={(e) => handleToggleTimer(task.id, e)}
                              className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                                isTimerRunning
                                  ? 'rt-badge-active animate-pulse'
                                  : 'rt-btn-active'
                              }`}
                            >
                              {isTimerRunning
                                ? `[STOPWATCH: ${Math.floor(timerSeconds / 60)}:${String(
                                    timerSeconds % 60
                                  ).padStart(2, '0')}]`
                                : '[START TIMER]'}
                            </button>
                          )}

                          {/* Dedicated Edit Time Modal Button */}
                          <button
                            onClick={(e) => handleOpenTimeEditModal(task, e)}
                            className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Edit exact tracked time or set minutes directly"
                          >
                            [EDIT TIME]
                          </button>

                          {/* Quick manual adjusters */}
                          <div className="rt-actions-quiet flex items-center gap-1">
                            <button
                              onClick={(e) => handleAdjustTime(task.id, 15, e)}
                              className="rt-btn-ghost px-1.5 py-0.5 text-[10px] cursor-pointer font-bold"
                              title="Quick add 15 minutes"
                            >
                              +15m
                            </button>
                            <button
                              onClick={(e) => handleAdjustTime(task.id, 30, e)}
                              className="rt-btn-ghost px-1.5 py-0.5 text-[10px] cursor-pointer font-bold"
                              title="Quick add 30 minutes"
                            >
                              +30m
                            </button>
                            <button
                              onClick={(e) => handleAdjustTime(task.id, -15, e)}
                              className="rt-btn-ghost px-1.5 py-0.5 text-[10px] cursor-pointer"
                              title="Quick subtract 15 minutes"
                            >
                              -15m
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* DESCHEDULED / PARKED TASKS SECTION */}
            {descheduledTasks.length > 0 && (
              <div className="space-y-2 pt-4 rt-dashed-t">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] rt-muted uppercase font-bold tracking-wider">
                  <span className="rt-text-warn">
                    DESCHEDULED / PARKED TASKS ({descheduledTasks.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleRestoreAllToday}
                      className="rt-btn-subtle px-2 py-0.5 text-[10px] cursor-pointer uppercase"
                      title="Restore all parked tasks back to active on today in 1 click"
                    >
                      [RESTORE ALL TODAY]
                    </button>
                    <span className="hidden sm:inline">CLICK [SCHEDULE] TO RESTORE</span>
                  </div>
                </div>

                <div className="divide-y divide-[var(--rt-border)] rt-recess">
                  {filteredDescheduledTasks.map((task) => {
                    const matches = findRoutineMatches(task, schedules);
                    const isRecurringAcrossDays = matches.length > 1;

                    return (
                      <div
                        key={task.id}
                        className="group rt-rail-warn p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 opacity-75 hover:opacity-100 transition-opacity"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rt-title text-[13px] line-through">
                              {task.title}
                            </span>
                            <span className="text-[10px] uppercase rt-tag px-1 py-0">
                              {getCategoryLabel(task.category)}
                            </span>
                            <span className="text-[10px] rt-muted font-mono">
                              [{task.time}]
                            </span>
                            {isRecurringAcrossDays && (
                              <span
                                className="rt-tag px-1 py-0 text-[9px] font-mono"
                                title={`Recurs across ${matches.length} days: ${matches.map((m) => m.dayKey.toUpperCase()).join(', ')}`}
                              >
                                RECURRING ({matches.length}D)
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] rt-prose">{task.details}</p>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <div className="rt-actions-quiet flex items-center gap-1.5">
                            <button
                              onClick={(e) => handleOpenTimeEditModal(task, e)}
                              className="rt-btn-ghost px-2 py-0.5 text-[10px] cursor-pointer uppercase font-mono"
                              title="Edit or view tracked time for this parked task on this day"
                            >
                              [TIME: {formatMinutes(dateTrackedTimeMap[task.id] || 0)}]
                            </button>
                            <button
                              onClick={(e) => handleOpenEditModal(task, e)}
                              className="rt-btn-ghost px-2 py-0.5 text-[10px] cursor-pointer uppercase"
                              title="Edit this parked task"
                            >
                              [EDIT]
                            </button>
                          </div>
                          <button
                            onClick={(e) => handleRequestSchedule(task, e)}
                            className="rt-btn-primary px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Restore this task (today only or across all days)"
                          >
                            [SCHEDULE]
                          </button>
                          <button
                            onClick={(e) => handleRequestDelete(task, e)}
                            className="rt-actions-quiet rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] px-2 py-0.5 text-[10px] cursor-pointer uppercase"
                            title="Delete task (today only or erase forever from all days)"
                          >
                            [DEL]
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Quick interactive action strip at bottom of timeline */}
          <div className="border-t border-[var(--rt-border)] p-3 rt-recess flex flex-wrap items-center justify-between text-xs gap-2">
            <div className="rt-muted text-[11px]">
              SCHEDULED: {scheduledTasks.length} | PARKED: {descheduledTasks.length}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => saveCompletion(scheduledTasks.map((t) => t.id))}
                className="rt-btn-active px-2 py-1 text-xs cursor-pointer font-bold"
              >
                [MARK ALL DONE]
              </button>
              <button
                onClick={() => saveCompletion([])}
                className="rt-btn-subtle px-2 py-1 text-xs cursor-pointer"
              >
                [RESET DAY]
              </button>
            </div>
          </div>
        </section>
        </div>

        {/* Right Column: _SYSTEM_STATS & TIME LOGGED SUMMARY */}
        <section className="w-full lg:w-80 flex flex-col gap-6">
          {/* Card 1: _PROGRESS_METER */}
          <div className="rt-pane">
            <div className="rt-sec-head text-xs px-4 py-2 font-bold flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>_PROGRESS_METER</span>
              </div>
              <span className="text-[11px] font-mono rt-sec-head-sub">{percentage}%</span>
            </div>

            <div className="p-4 space-y-4">
              <div className="space-y-1">
                <div className="text-[10px] rt-muted uppercase font-bold">ASCII METRIC:</div>
                <div className="font-mono text-xs font-bold rt-text-active select-all overflow-x-auto">
                  {asciiBar}
                </div>
              </div>

              <div className="rt-spec-row grid grid-cols-2 divide-x divide-[var(--rt-border)] text-xs">
                <div className="rt-spec-cell">
                  <span className="rt-muted text-[10px] uppercase block">Scheduled:</span>
                  <span className="font-bold text-[var(--rt-text)]">{totalTasks} tasks</span>
                </div>
                <div className="rt-spec-cell">
                  <span className="rt-muted text-[10px] uppercase block">Completed:</span>
                  <span className="font-bold rt-text-active">
                    {completedCount} / {totalTasks}
                  </span>
                </div>
              </div>

              {untimedTotalCount > 0 && (
                <div className="rt-dashed-t pt-2 flex items-center justify-between text-xs font-mono">
                  <span className="rt-muted text-[10px] uppercase">Scratchpad Items:</span>
                  <span className="font-bold text-[var(--rt-text)]">
                    {untimedCompletedCount} / {untimedTotalCount} checked
                  </span>
                </div>
              )}

              {/* ASCII style switcher */}
              <div className="rt-dashed-t pt-3 space-y-2">
                <div className="text-[10px] rt-muted uppercase font-bold">METER FORMAT:</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['blocks', 'equals', 'hashes', 'pipes'] as AsciiBarStyle[]).map((style) => (
                    <button
                      key={style}
                      onClick={() => setAsciiStyle(style)}
                      className={`text-[10px] py-1 font-mono cursor-pointer uppercase ${
                        asciiStyle === style
                          ? 'rt-nav-tab-active font-bold'
                          : 'rt-nav-tab'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={copyAsciiReport}
                className="w-full rt-btn-accent py-1.5 text-xs cursor-pointer font-bold uppercase tracking-wider"
              >
                {copyFeedback ? `[${copyFeedback}]` : '[COPY ASCII STATUS]'}
              </button>
            </div>
          </div>

          {/* Card 2: _POMODORO_SESSION_ENGINE */}
          <PomodoroTimer
            ref={pomodoroRef}
            scheduledTasks={coreRoutineTasks}
            activeFocusTaskId={currentFocusTask?.id}
            onLogMinutesToTask={(taskId, mins) => {
              handleAdjustTime(taskId, mins);
            }}
            onPomodoroStateChange={(isRunning, taskId) => {
              setActivePomodoroTaskId(isRunning ? taskId : null);
            }}
            onPauseLiveStopwatch={handlePauseLiveStopwatch}
          />
        </section>
      </div>

      {/* Action Modal: Scope-based Deschedule / Delete / Restore Prompt */}
      <RecurringTaskActionModal
        isOpen={actionModalOpen}
        onClose={() => setActionModalOpen(false)}
        task={actionModalTask}
        mode={actionModalMode}
        currentDayKey={selectedDay as DayKey}
        currentDayName={currentSchedule.dayName}
        matchingDays={actionModalMatches}
        onConfirm={(scope) => {
          if (!actionModalTask) return;
          if (actionModalMode === 'deschedule') {
            executeDeschedule(actionModalTask, scope);
          } else if (actionModalMode === 'delete') {
            executeDelete(actionModalTask, scope);
          } else if (actionModalMode === 'schedule') {
            executeSchedule(actionModalTask, scope);
          }
        }}
      />

      {/* Global Recurring Routines Manager Modal */}
      <RecurringRoutinesManagerModal
        isOpen={isManagerOpen}
        onClose={() => setIsManagerOpen(false)}
        schedules={schedules}
        onUpdateSchedules={onUpdateSchedules}
        onRefreshHistory={onRefreshHistory}
        currentDayKey={selectedDay as DayKey}
      />

      {/* Edit Task Specification Modal */}
      <EditTaskModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setEditingTask(null);
        }}
        task={editingTask}
        currentDayKey={selectedDay as DayKey}
        currentDayName={currentSchedule.dayName}
        schedules={schedules}
        onSave={handleSaveTaskEdit}
      />

      {/* Edit Tracked Time Modal for this Active Day */}
      {timeEditTargetTask && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
          <div className="rt-modal max-w-md w-full">
            <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  _EDIT_TRACKED_TIME // {selectedDateStr}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTimeEditTargetTask(null)}
                className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold font-mono cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <form onSubmit={handleSaveTimeEdit} className="p-5 space-y-3.5 text-xs">
              <div className="rt-recess p-3 space-y-1">
                <div className="text-[10px] rt-muted uppercase font-bold">TASK SPECIFICATION:</div>
                <div className="text-[var(--rt-text)] font-bold text-sm tracking-tight">{timeEditTargetTask.title}</div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] rt-muted">
                  <span className="uppercase rt-tag px-1 py-0 text-[10px]">
                    {timeEditTargetTask.category}
                  </span>
                  <span>•</span>
                  <span>Planned: <strong className="text-[var(--rt-text)]">{timeEditTargetTask.durationMinutes}m</strong></span>
                  <span>•</span>
                  <span>Currently Tracked: <strong className="rt-text-active">{formatMinutes(dateTrackedTimeMap[timeEditTargetTask.id] || 0)}</strong></span>
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <label className="text-[10px] rt-muted uppercase font-bold block">
                  ENTER EXACT TOTAL MINUTES FOR THIS DAY:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    value={customExactMinutes}
                    onChange={(e) => setCustomExactMinutes(e.target.value)}
                    className="flex-1 rt-input px-3 py-1.5 text-base font-mono"
                    placeholder="0"
                    autoFocus
                  />
                  <span className="text-xs font-mono rt-muted">minutes</span>
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div className="space-y-1.5 pt-1">
                <label className="text-[10px] rt-muted uppercase font-bold block">
                  QUICK PRESETS (SET EXACT TOTAL):
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomExactMinutes('0')}
                    className="py-1 text-xs rt-btn-subtle font-mono cursor-pointer"
                  >
                    0m (Reset)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomExactMinutes(String(timeEditTargetTask.durationMinutes))}
                    className="py-1 text-xs rt-btn-subtle font-mono cursor-pointer"
                  >
                    Planned ({timeEditTargetTask.durationMinutes}m)
                  </button>
                  {[15, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setCustomExactMinutes(String(mins))}
                      className="py-1 text-xs rt-btn-subtle font-mono cursor-pointer"
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Relative Adjustments */}
              <div className="space-y-1.5 pt-1">
                <label className="text-[10px] rt-muted uppercase font-bold block">
                  OR ADJUST CURRENT VALUE:
                </label>
                <div className="grid grid-cols-6 gap-1">
                  {[15, 30, 45, 60, -15, -30].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => {
                        const cur = parseInt(customExactMinutes) || 0;
                        setCustomExactMinutes(String(Math.max(0, cur + delta)));
                      }}
                      className="py-1 text-xs rt-btn-subtle font-mono cursor-pointer text-center"
                    >
                      {delta > 0 ? `+${delta}m` : `${delta}m`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--rt-border)]">
                <button
                  type="button"
                  onClick={() => setTimeEditTargetTask(null)}
                  className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer font-bold uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="rt-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer uppercase"
                >
                  SAVE TRACKED TIME ({customExactMinutes}m)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Complete Removal Across All Days */}
      {isConfirmRemoveAllOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono"
          onClick={() => setIsConfirmRemoveAllOpen(false)}
        >
          <div
            className="w-full max-w-lg rt-modal border-[var(--rt-accent)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rt-sec-head px-5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
                <span className="w-2.5 h-2.5 rt-sec-dot animate-pulse" />
                <span>_CONFIRM_REMOVE_ALL_TASKS</span>
              </div>
              <button
                onClick={() => setIsConfirmRemoveAllOpen(false)}
                className="rt-btn-subtle px-2 py-0.5 font-bold text-[10px] cursor-pointer"
              >
                [X]
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-3 text-xs leading-relaxed">
                <p className="font-bold text-[var(--rt-text)]">
                  Are you sure you want to completely remove ALL tasks across all 7 days (Monday through Sunday)?
                </p>

                <div className="rt-recess border border-[var(--rt-accent)] p-3 space-y-2">
                  <div className="font-bold rt-text-accent uppercase text-[11px]">
                    SCOPE: {totalTasksInCycle} TOTAL TASKS ({activeTasksInCycle} active, {parkedTasksInCycle} parked)
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] rt-prose">
                    <li>
                      <strong className="text-[var(--rt-text)]">0-Hour Tasks:</strong> Any task with 0 logged minutes will be permanently removed from schedules, metrics, and audit.
                    </li>
                    <li>
                      <strong className="text-[var(--rt-text)]">Preserved Audits &amp; Metrics:</strong> Any task with actual logged work (&gt; 0 minutes or completed sessions) will keep its tracked time and session counts 100% intact in history and audit.
                    </li>
                    <li>
                      <strong className="text-[var(--rt-text)]">Cycle Slate:</strong> All 7 days will be reset to a clean slate, ready for adding new routines.
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--rt-border)]">
                <button
                  type="button"
                  onClick={() => setIsConfirmRemoveAllOpen(false)}
                  className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer font-bold uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={handleRemoveAllTasksAcrossAllDays}
                  className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
                >
                  CONFIRM &amp; REMOVE ALL TASKS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
