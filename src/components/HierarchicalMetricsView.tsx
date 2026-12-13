import React, { useState, useMemo } from 'react';
import { MonthLogRecord, WeekLogRecord, DayLogRecord, DayTaskLog } from '../types';
import {
  formatMinutes,
  addTimeToHistoryDayTask,
  setHistoryDayTaskExactTime,
} from '../data/historyStore';
import { generateAsciiProgressBar, getTodayDateStr } from '../utils/ascii';
import { sortDayTaskLogsByStartTime } from '../utils/taskSorting';

interface HierarchicalMetricsViewProps {
  history: MonthLogRecord[];
  onRefresh?: () => void;
}

export function HierarchicalMetricsView({ history, onRefresh }: HierarchicalMetricsViewProps) {
  // Navigation states for hierarchy drilldown:
  // selectedMonthKey: null means showing all months list
  // selectedWeekId: null means showing weeks within selectedMonth
  // selectedDayDate: null means showing days within selectedWeek
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(() => {
    if (history.length > 0) {
      return history[history.length - 1].monthKey;
    }
    return '2026-09';
  });
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);

  // Quick filter / view mode: 'drilldown' or 'expanded'
  const [viewMode, setViewMode] = useState<'drilldown' | 'tree'>('drilldown');
  const [dayTaskFilter, setDayTaskFilter] = useState<'all' | 'completed' | 'pending'>('all');

  // Time logging modal state for specific day tasks
  const [logModalTarget, setLogModalTarget] = useState<{ date: string; task: DayTaskLog } | null>(null);
  const [modalTargetMinutes, setModalTargetMinutes] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleQuickAddTime = (targetDate: string, taskId: string, deltaMinutes: number) => {
    addTimeToHistoryDayTask(targetDate, taskId, deltaMinutes);
    onRefresh?.();
    setToastMessage(`[TIME ADJUSTED] ${deltaMinutes > 0 ? `+${deltaMinutes}m` : `${deltaMinutes}m`} applied to day ${targetDate}`);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleOpenLogModal = (targetDate: string, task: DayTaskLog) => {
    setLogModalTarget({ date: targetDate, task });
    setModalTargetMinutes(task.timeSpentMinutes || 0);
  };

  const handleCommitModalTime = () => {
    if (!logModalTarget) return;
    const target = Math.max(0, modalTargetMinutes);
    setHistoryDayTaskExactTime(logModalTarget.date, logModalTarget.task.taskId, target);
    onRefresh?.();
    const diff = target - (logModalTarget.task.timeSpentMinutes || 0);
    const diffStr = diff > 0 ? `+${diff}m` : diff < 0 ? `${diff}m` : '0m';
    setToastMessage(
      `[TIME COMMITTED] Set to ${formatMinutes(target)} (${diffStr}) for "${logModalTarget.task.title}" on ${logModalTarget.date}`
    );
    setTimeout(() => setToastMessage(null), 3500);
    setLogModalTarget(null);
  };

  // Overall calculations across all months
  const allMonthsTotals = useMemo(() => {
    let totalMinutes = 0;
    let completedTasks = 0;
    let totalTasks = 0;

    for (const m of history) {
      totalMinutes += m.totalTimeMinutes;
      completedTasks += m.completedCount;
      totalTasks += m.totalTasksCount;
    }

    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    return {
      totalMinutes,
      totalHoursStr: (totalMinutes / 60).toFixed(1),
      completedTasks,
      totalTasks,
      completionRate,
      monthsCount: history.length,
    };
  }, [history]);

  // Comparative metrics: Past Week & Past Month calculation
  const comparativeStats = useMemo(() => {
    if (history.length === 0) {
      return {
        currentMonth: null,
        previousMonth: null,
        currentWeek: null,
        previousWeek: null,
        maxMonthMinutes: 1,
      };
    }
    // Current month is the last one in history
    const currentMonth = history[history.length - 1];
    const previousMonth = history.length > 1 ? history[history.length - 2] : null;

    // Current week is the last week of current month
    const allWeeksFlattened: WeekLogRecord[] = [];
    for (const m of history) {
      for (const w of m.weeks) {
        allWeeksFlattened.push(w);
      }
    }

    const currentWeek = allWeeksFlattened.length > 0 ? allWeeksFlattened[allWeeksFlattened.length - 1] : null;
    const previousWeek = allWeeksFlattened.length > 1 ? allWeeksFlattened[allWeeksFlattened.length - 2] : null;

    const maxMonthMinutes = Math.max(...history.map((m) => m.totalTimeMinutes), 1);

    return {
      currentMonth,
      previousMonth,
      currentWeek,
      previousWeek,
      maxMonthMinutes,
    };
  }, [history]);

  // Current selected entities
  const activeMonth = useMemo(() => {
    return history.find((m) => m.monthKey === selectedMonthKey) || null;
  }, [history, selectedMonthKey]);

  const activeWeek = useMemo(() => {
    if (!activeMonth || !selectedWeekId) return null;
    return activeMonth.weeks.find((w) => w.weekId === selectedWeekId) || null;
  }, [activeMonth, selectedWeekId]);

  const activeDay = useMemo(() => {
    if (!activeWeek || !selectedDayDate) return null;
    return activeWeek.days.find((d) => d.date === selectedDayDate) || null;
  }, [activeWeek, selectedDayDate]);

  const sortedActiveWeekDays = useMemo(() => {
    if (!activeWeek) return [];
    return [...activeWeek.days].sort((a, b) => a.date.localeCompare(b.date));
  }, [activeWeek]);

  if (history.length === 0) {
    return (
      <div className="rt-pane p-8 font-mono text-[var(--rt-text)] text-center space-y-4">
        <div className="inline-block px-3 py-2 rt-btn-accent font-bold text-xs uppercase tracking-wider">
          _CLEAN_SLATE // NO_HISTORICAL_RECORDS_YET
        </div>
        <div className="max-w-xl mx-auto space-y-2 text-xs rt-prose leading-relaxed text-justify sm:text-center">
          <p>
            Your system is currently at an authentic zero baseline. All synthetic and placeholder data have been cleared so every recorded hour comes purely from your real work.
          </p>
          <p>
            As you check off tasks or run the <strong className="text-[var(--rt-text)]">[START TIMER]</strong> / <strong className="text-[var(--rt-text)]">[POMODORO]</strong> engines in <strong className="text-[var(--rt-text)]">[1] _TIMELINE_TRACKER</strong>, your hierarchical audit trail (Months &gt; Weeks &gt; Days &gt; Tasks) will automatically build itself here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-mono text-[var(--rt-text)]">
      {/* Top Banner: All Months Aggregation & Comparative Shell */}
      <div className="rt-pane">
        <div className="rt-sec-head text-xs px-4 py-2 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>_HIERARCHICAL_METRICS_ENGINE</span>
          </div>
          <span className="text-[10px] uppercase tracking-widest rt-sec-head-sub">
            MONTHS &gt; WEEKS &gt; DAYS &gt; TASKS
          </span>
        </div>

        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--rt-border)] pb-4">
            <div>
              <div className="text-[10px] tracking-widest rt-muted uppercase">
                ALL-TIME ACCUMULATED OUTPUT // SUM OF ALL RECORDED MONTHS
              </div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tighter text-[var(--rt-text)] mt-1">
                {allMonthsTotals.totalHoursStr} HOURS TOTAL
              </h2>
              <p className="text-xs rt-prose mt-0.5">
                {allMonthsTotals.completedTasks} of {allMonthsTotals.totalTasks} scheduled tasks completed ({allMonthsTotals.completionRate}% disciplined execution rate) across {allMonthsTotals.monthsCount} months.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setSelectedMonthKey(null);
                  setSelectedWeekId(null);
                  setSelectedDayDate(null);
                }}
                className="rt-btn-subtle px-3 py-1 text-xs cursor-pointer font-bold uppercase"
              >
                [VIEW ALL MONTHS]
              </button>
              <button
                onClick={() => setViewMode(viewMode === 'drilldown' ? 'tree' : 'drilldown')}
                className="rt-btn-accent px-3 py-1 text-xs cursor-pointer font-bold uppercase"
              >
                MODE: {viewMode.toUpperCase()}
              </button>
            </div>
          </div>

          {/* Comparative Metrics Grid: Past Week vs Past Month vs All-Time */}
          <div className="rt-spec-row grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--rt-border)] text-xs">
            <div className="rt-spec-cell space-y-1">
              <div className="text-[10px] rt-muted uppercase font-bold">PAST WEEK OUTPUT</div>
              <div className="text-base font-bold text-[var(--rt-text)]">
                {comparativeStats.previousWeek
                  ? `${(comparativeStats.previousWeek.totalTimeMinutes / 60).toFixed(1)} hrs`
                  : '--'}
              </div>
              <div className="text-[10px] rt-muted">
                {comparativeStats.previousWeek
                  ? `${comparativeStats.previousWeek.completedCount}/${comparativeStats.previousWeek.totalTasksCount} tasks`
                  : 'No prior week recorded'}
              </div>
            </div>

            <div className="rt-spec-cell space-y-1">
              <div className="text-[10px] rt-muted uppercase font-bold">CURRENT WEEK OUTPUT</div>
              <div className="text-base font-bold rt-text-active">
                {comparativeStats.currentWeek
                  ? `${(comparativeStats.currentWeek.totalTimeMinutes / 60).toFixed(1)} hrs`
                  : '0.0 hrs'}
              </div>
              <div className="text-[10px] rt-muted">
                {comparativeStats.currentWeek
                  ? `${comparativeStats.currentWeek.completedCount}/${comparativeStats.currentWeek.totalTasksCount} tasks`
                  : 'Active pacing'}
              </div>
            </div>

            <div className="rt-spec-cell space-y-1">
              <div className="text-[10px] rt-muted uppercase font-bold">
                {comparativeStats.previousMonth
                  ? `PAST MONTH (${comparativeStats.previousMonth.monthName.toUpperCase()})`
                  : 'PAST MONTH'}
              </div>
              <div className="text-base font-bold text-[var(--rt-text)]">
                {comparativeStats.previousMonth
                  ? `${(comparativeStats.previousMonth.totalTimeMinutes / 60).toFixed(1)} hrs`
                  : '--'}
              </div>
              <div className="text-[10px] rt-muted">
                {comparativeStats.previousMonth
                  ? `${comparativeStats.previousMonth.completedCount}/${comparativeStats.previousMonth.totalTasksCount} tasks (${Math.round((comparativeStats.previousMonth.completedCount / comparativeStats.previousMonth.totalTasksCount) * 100)}%)`
                  : 'No prior month recorded'}
              </div>
            </div>

            <div className="rt-spec-cell space-y-1">
              <div className="text-[10px] rt-muted uppercase font-bold">
                {comparativeStats.currentMonth
                  ? `CURRENT MONTH (${comparativeStats.currentMonth.monthName.toUpperCase()})`
                  : 'CURRENT MONTH'}
              </div>
              <div className="text-base font-bold rt-text-accent">
                {comparativeStats.currentMonth
                  ? `${(comparativeStats.currentMonth.totalTimeMinutes / 60).toFixed(1)} hrs`
                  : '0.0 hrs'}
              </div>
              <div className="text-[10px] rt-muted">
                {comparativeStats.currentMonth
                  ? `${comparativeStats.currentMonth.completedCount}/${comparativeStats.currentMonth.totalTasksCount} tasks logged`
                  : 'Active pacing'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Breadcrumb Navigation Strip */}
      <div className="rt-pane px-4 py-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rt-text-accent text-[10px] uppercase font-bold">NAV_DEPTH:</span>
        <button
          onClick={() => {
            setSelectedMonthKey(null);
            setSelectedWeekId(null);
            setSelectedDayDate(null);
          }}
          className={`px-2 py-0.5 cursor-pointer font-bold ${
            !selectedMonthKey ? 'rt-nav-tab-active' : 'rt-nav-tab'
          }`}
        >
          [ALL MONTHS]
        </button>

        {activeMonth && (
          <>
            <span className="opacity-40">&gt;</span>
            <button
              onClick={() => {
                setSelectedWeekId(null);
                setSelectedDayDate(null);
              }}
              className={`px-2 py-0.5 cursor-pointer font-bold ${
                selectedMonthKey && !selectedWeekId ? 'rt-nav-tab-active' : 'rt-nav-tab'
              }`}
            >
              [{activeMonth.monthName.toUpperCase()}]
            </button>
          </>
        )}

        {activeWeek && (
          <>
            <span className="opacity-40">&gt;</span>
            <button
              onClick={() => setSelectedDayDate(null)}
              className={`px-2 py-0.5 cursor-pointer font-bold ${
                selectedWeekId && !selectedDayDate ? 'rt-nav-tab-active' : 'rt-nav-tab'
              }`}
            >
              [{activeWeek.label.toUpperCase()}]
            </button>
          </>
        )}

        {activeDay && (
          <>
            <span className="opacity-40">&gt;</span>
            <span className="px-2 py-0.5 rt-nav-tab-active font-bold">
              [{activeDay.date} // {activeDay.dayName.toUpperCase()}]
            </span>
          </>
        )}
      </div>

      {/* Main Comparative List of All Months (Always visible at shell or expandable) */}
      <div className="rt-pane">
        <div className="rt-sec-head text-sm px-4 py-2 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>_ALL_RECORDED_MONTHS // COMPARATIVE_SUMMARY</span>
          </div>
          <span className="text-xs font-mono font-bold rt-sec-head-sub">
            {history.length} MONTHS ARCHIVED
          </span>
        </div>

        <div className="divide-y divide-[var(--rt-border)]">
          {history.map((m) => {
            const isSelected = selectedMonthKey === m.monthKey;
            const hours = (m.totalTimeMinutes / 60).toFixed(1);
            const rate = m.totalTasksCount > 0 ? Math.round((m.completedCount / m.totalTasksCount) * 100) : 0;
            const asciiBar = generateAsciiProgressBar(
              m.totalTimeMinutes,
              comparativeStats.maxMonthMinutes,
              18,
              'blocks'
            );

            return (
              <div
                key={m.monthKey}
                className={`p-4 md:p-5 select-none transition-colors ${
                  isSelected
                    ? 'bg-[var(--rt-recess)] border-l-3 border-l-[var(--rt-accent)]'
                    : 'hover:bg-[var(--rt-recess)]'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="text-base font-bold text-[var(--rt-text)] tracking-tight uppercase">
                        {m.monthName}
                      </span>
                      <span className="rt-btn-accent text-xs font-bold px-2 py-0.5">
                        {hours} HOURS
                      </span>
                      {m.monthKey === '2026-09' && (
                        <span className="rt-btn-active text-[10px] font-bold px-1.5 py-0.5">
                          ACTIVE_MONTH
                        </span>
                      )}
                    </div>
                    <div className="text-xs rt-muted">
                      {m.weeks.length} Weeks Recorded // {m.completedCount} of {m.totalTasksCount} tasks completed ({rate}%)
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="rt-recess p-2 text-xs">
                      <div className="text-[10px] rt-muted uppercase mb-0.5">VOLUME COMPARISON:</div>
                      <div className="font-mono text-xs font-bold rt-text-active">{asciiBar}</div>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedMonthKey(m.monthKey);
                        setSelectedWeekId(null);
                        setSelectedDayDate(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold cursor-pointer uppercase ${
                        isSelected ? 'rt-btn-primary' : 'rt-btn-subtle'
                      }`}
                    >
                      {isSelected ? '[DRILL DOWN WEEKS]' : '[INSPECT MONTH]'}
                    </button>
                  </div>
                </div>

                {/* If selected in tree mode or drilldown mode, show weeks */}
                {isSelected && (
                  <div className="mt-4 pt-4 rt-dashed-t space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider rt-text-accent">
                        &gt;&gt; WEEKS IN {m.monthName.toUpperCase()}
                      </span>
                      <span className="text-[11px] rt-muted">
                        CLICK A WEEK TO EXPAND DAYS
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[...m.weeks].sort((a, b) => a.weekNumber - b.weekNumber).map((week) => {
                        const isWeekSelected = selectedWeekId === week.weekId;
                        const weekHours = (week.totalTimeMinutes / 60).toFixed(1);
                        const weekRate = week.totalTasksCount > 0
                          ? Math.round((week.completedCount / week.totalTasksCount) * 100)
                          : 0;

                        return (
                          <div
                            key={week.weekId}
                            onClick={() => {
                              setSelectedWeekId(week.weekId);
                              setSelectedDayDate(null);
                            }}
                            className={`p-3.5 space-y-2 cursor-pointer select-none ${
                              isWeekSelected ? 'rt-card-accent' : 'rt-card'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm text-[var(--rt-text)] uppercase">
                                {week.label}
                              </span>
                              <span className="rt-btn-accent font-bold text-xs px-2 py-0.5">
                                {weekHours}h ({weekRate}%)
                              </span>
                            </div>

                            <div className="text-xs rt-muted flex justify-between">
                              <span>{week.days.length} Days Tracked</span>
                              <span>{week.completedCount}/{week.totalTasksCount} tasks</span>
                            </div>

                            <div className="text-xs font-mono font-bold rt-text-active pt-1">
                              {generateAsciiProgressBar(week.completedCount, week.totalTasksCount, 14, 'hashes')}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* SUB-PART 2: DAYS IN SELECTED WEEK */}
      {activeWeek && (
        <div className="rt-pane">
          <div className="rt-sec-head text-sm px-4 py-2 font-bold flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rt-sec-dot inline-block" />
              <span>_DAYS_IN_{activeWeek.label.toUpperCase().replace(/\s+/g, '_')}</span>
            </div>
            <span className="text-xs font-mono font-bold rt-sec-head-sub">
              {formatMinutes(activeWeek.totalTimeMinutes)} TOTAL
            </span>
          </div>

          <div className="p-4 space-y-3">
            <div className="text-xs rt-muted mb-2">
              SELECT A DAY BELOW TO AUDIT ITS COMPLETE TASK-LEVEL TIMELINE &amp; TIME GIVEN:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sortedActiveWeekDays.map((day) => {
                const isDaySelected = selectedDayDate === day.date;

                return (
                  <div
                    key={day.date}
                    onClick={() => setSelectedDayDate(day.date)}
                    className={`p-3.5 space-y-2 cursor-pointer select-none ${
                      isDaySelected ? 'rt-card-accent' : 'rt-card'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-tight text-[var(--rt-text)]">
                        {day.dayName}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 font-bold ${
                        isDaySelected ? 'rt-btn-primary' : 'rt-tag'
                      }`}>
                        {day.code || 'DAY'}
                      </span>
                    </div>

                    <div className="text-xs">
                      <span className="font-mono text-[11px] rt-muted block">{day.date}</span>
                      <span className="text-sm font-bold text-[var(--rt-text)] block mt-1">
                        {formatMinutes(day.totalTimeMinutes)}
                      </span>
                    </div>

                    <div className="text-[11px] rt-muted flex justify-between rt-dashed-t pt-1.5">
                      <span>Completed:</span>
                      <span className="font-bold rt-text-active">{day.completedCount}/{day.totalTasksCount}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SUB-PART 3: TASKS LISTED ON SELECTED DAY */}
      {activeDay && (() => {
        const todayStr = getTodayDateStr();
        const isToday = activeDay.date === todayStr;
        const pendingCount = activeDay.tasks.filter((t) => !t.completed).length;

        const sortedDayTasks = sortDayTaskLogsByStartTime(activeDay.tasks);
        const visibleTasks = sortedDayTasks.filter((t) => {
          if (dayTaskFilter === 'completed') return t.completed;
          if (dayTaskFilter === 'pending') return !t.completed;
          return true;
        });

        return (
          <div className="rt-pane border-[var(--rt-border-strong)]">
            <div className="rt-sec-head text-sm px-4 py-2 font-bold flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>_TASKS_LOGGED_ON_{activeDay.date} // {activeDay.dayName.toUpperCase()}</span>
                <span className="text-xs font-normal rt-sec-head-sub">[{activeDay.code || 'DAY'}]</span>
                {isToday && (
                  <span className="text-[10px] rt-badge-active px-1.5 py-0.5 font-mono">
                    [TODAY / ACTIVE]
                  </span>
                )}
              </div>
              <div className="text-xs font-mono font-bold rt-sec-head-sub">
                TOTAL GIVEN: {formatMinutes(activeDay.totalTimeMinutes)} ({activeDay.completedCount}/{activeDay.totalTasksCount} DONE{pendingCount > 0 ? `, ${pendingCount} ${isToday ? 'PENDING' : 'UNCOMPLETED'}` : ''})
              </div>
            </div>

            <div className="p-4 md:p-6 space-y-4">
              <div className="text-xs border-b border-[var(--rt-border)] pb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rt-muted">
                    TASK LOG FOR {activeDay.date} ({isToday ? 'ACTIVE DAY' : 'HISTORICAL DAY'}):
                  </span>
                  <div className="flex items-center gap-1 text-[11px] font-mono">
                    <button
                      onClick={() => setDayTaskFilter('all')}
                      className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                        dayTaskFilter === 'all' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                      }`}
                    >
                      ALL ({activeDay.tasks.length})
                    </button>
                    <button
                      onClick={() => setDayTaskFilter('completed')}
                      className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                        dayTaskFilter === 'completed' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                      }`}
                    >
                      DONE ({activeDay.completedCount})
                    </button>
                    <button
                      onClick={() => setDayTaskFilter('pending')}
                      className={`px-2 py-0.5 text-xs font-bold cursor-pointer ${
                        dayTaskFilter === 'pending' ? 'rt-nav-tab-active' : 'rt-nav-tab'
                      }`}
                    >
                      {isToday ? 'PENDING' : 'UNCOMPLETED'} ({pendingCount})
                    </button>
                  </div>
                </div>
                <span className="text-[11px] rt-muted font-mono">
                  [STATUS IS STRICTLY SCOPED TO THIS DAY]
                </span>
              </div>

              {visibleTasks.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-[var(--rt-border)] rt-muted text-xs font-mono">
                  NO TASKS MATCHING FILTER [{dayTaskFilter.toUpperCase()}] FOR THIS DAY.
                </div>
              ) : (
                <div className="divide-y divide-[var(--rt-border)] rt-recess">
                  {visibleTasks.map((task, idx) => (
                    <div
                      key={task.taskId + '-' + idx}
                      className={`group p-3 md:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--rt-pane)] transition-colors ${
                        task.completed ? 'rt-rail-active' : 'rt-rail-warn'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 shrink-0 ${
                            task.completed
                              ? 'rt-badge-active'
                              : 'rt-btn-warn'
                          }`}
                        >
                          {task.completed ? '[DONE]' : isToday ? '[PENDING]' : '[UNCOMPLETED]'}
                        </span>

                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rt-title text-[14px] sm:text-[15px]">
                              {task.title}
                            </span>
                            {task.timeSlot && (
                              <span className="text-xs rt-muted font-mono">
                                [{task.timeSlot}]
                              </span>
                            )}
                            <span className="text-[10px] uppercase rt-tag px-1 py-0">
                              {task.category}
                            </span>
                            <span className="text-[10px] uppercase rt-muted">
                              {task.isRepetitive ? '[REPETITIVE]' : '[ONE-TIME]'}
                            </span>
                          </div>
                          {task.details && (
                            <p className="text-xs rt-prose leading-relaxed">
                              {task.details}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 shrink-0 self-end md:self-center">
                        <div className="text-right">
                          <div className="text-[10px] rt-muted uppercase">TIME GIVEN</div>
                          <div className="text-sm font-bold text-[var(--rt-text)] font-mono">
                            {formatMinutes(task.timeSpentMinutes)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <div className="rt-actions-quiet flex items-center gap-1">
                            <button
                              onClick={() => handleQuickAddTime(activeDay.date, task.taskId, -15)}
                              className="rt-btn-ghost px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                              title="Quick decrease 15 minutes from this task on this day"
                            >
                              -15m
                            </button>
                            <button
                              onClick={() => handleQuickAddTime(activeDay.date, task.taskId, 15)}
                              className="rt-btn-ghost px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                              title="Quick add 15 minutes to this task on this day"
                            >
                              +15m
                            </button>
                          </div>
                          <button
                            onClick={() => handleOpenLogModal(activeDay.date, task)}
                            className="rt-btn-accent px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                            title="Directly edit or adjust tracked time for this specific day"
                          >
                            [ADJUST TIME]
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Log / Adjust Time Modal for Day Tasks */}
      {logModalTarget && (() => {
        const currentMins = logModalTarget.task.timeSpentMinutes || 0;
        const diff = modalTargetMinutes - currentMins;
        const hoursDecimal = (modalTargetMinutes / 60).toFixed(1);

        return (
          <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
            <div className="rt-modal max-w-md w-full">
              <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rt-sec-dot inline-block" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    _EDIT_TIME // {logModalTarget.date}
                  </span>
                </div>
                <button
                  onClick={() => setLogModalTarget(null)}
                  className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold font-mono cursor-pointer"
                >
                  [X CLOSE]
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="rt-recess p-3 space-y-1">
                  <div className="text-[10px] rt-muted uppercase font-bold">TASK SPECIFICATION:</div>
                  <div className="rt-title text-base">{logModalTarget.task.title}</div>
                  <div className="flex items-center justify-between text-xs pt-1 rt-dashed-t mt-1">
                    <span className="rt-muted">CURRENT TIME LOGGED:</span>
                    <span className="font-bold rt-text-active font-mono">{formatMinutes(currentMins)} ({(currentMins / 60).toFixed(1)} hrs)</span>
                  </div>
                </div>

                {/* Direct Number Input */}
                <div className="space-y-1.5">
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
                    onClick={() => setLogModalTarget(null)}
                    className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer font-bold uppercase"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitModalTime}
                    className="rt-btn-primary px-4 py-1.5 text-xs font-bold cursor-pointer uppercase font-mono"
                  >
                    COMMIT TIME ({formatMinutes(modalTargetMinutes)})
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Confirmation Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 rt-toast font-bold text-xs px-4 py-2 z-50 font-mono">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
