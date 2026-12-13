import React, { useState, useMemo } from 'react';
import { HabitItem, TaskCategory } from '../types';
import {
  loadHabits,
  saveHabits,
  loadHabitLogs,
  toggleHabitForDate,
  calculateHabitStats,
  getDateOffset,
  deleteHabitFromStore,
} from '../data/habitStore';
import { getTodayDateStr, generateAsciiProgressBar } from '../utils/ascii';
import { CategorySelect } from './CategorySelect';
import { getCategoryLabel } from '../data/categoryStore';

export function HabitTrackerView() {
  const [habits, setHabits] = useState<HabitItem[]>(() => loadHabits());
  const [habitLogs, setHabitLogs] = useState<Record<string, string[]>>(() => loadHabitLogs());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateStr());
  const todayStr = useMemo(() => getTodayDateStr(), []);

  // Filter & Search state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Expand past days state per habit (defaults to collapsed/hidden so only today is shown)
  const [expandedHistoryHabits, setExpandedHistoryHabits] = useState<Record<string, boolean>>({});

  // Modal State for New / Edit Habit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitCategory, setHabitCategory] = useState<TaskCategory>('workout');
  const [habitTargetDays, setHabitTargetDays] = useState<number>(7);
  const [habitDescription, setHabitDescription] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Popup state for Habit Deletion Confirmation
  const [deletingHabit, setDeletingHabit] = useState<HabitItem | null>(null);

  // Compute stats for all habits independently
  const habitStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateHabitStats>>();
    for (const h of habits) {
      map.set(h.id, calculateHabitStats(h, habitLogs, todayStr));
    }
    return map;
  }, [habits, habitLogs, todayStr]);

  // Overall aggregate stats
  const aggregateMetrics = useMemo(() => {
    const totalHabits = habits.length;
    if (totalHabits === 0) {
      return {
        completedToday: 0,
        totalHabits: 0,
        todayRate: 0,
        highestStreak: 0,
        average30dRate: 0,
      };
    }

    const todayCompletedList = habitLogs[todayStr] || [];
    const completedToday = habits.filter((h) => todayCompletedList.includes(h.id)).length;
    const todayRate = Math.round((completedToday / totalHabits) * 100);

    let highestStreak = 0;
    let sumRates = 0;
    for (const h of habits) {
      const stats = habitStatsMap.get(h.id);
      if (stats) {
        if (stats.currentStreak > highestStreak) highestStreak = stats.currentStreak;
        sumRates += stats.completionRate30d;
      }
    }

    const average30dRate = Math.round(sumRates / totalHabits);

    return {
      completedToday,
      totalHabits,
      todayRate,
      highestStreak,
      average30dRate,
    };
  }, [habits, habitLogs, todayStr, habitStatsMap]);

  // Filtered habits list: always preserves natural fixed order with no sorting
  const filteredHabits = useMemo(() => {
    return habits.filter((h) => {
      const matchesCat = selectedCategory === 'all' || h.category === selectedCategory;
      const matchesQuery =
        h.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (h.description || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [habits, selectedCategory, searchQuery]);

  // Toggle habit on selectedDate or any specific date without rearranging
  const handleToggle = (habitId: string, dateToToggle: string = todayStr) => {
    const updated = toggleHabitForDate(habitId, dateToToggle);
    setHabitLogs({ ...updated });
    const isNowDone = (updated[dateToToggle] || []).includes(habitId);
    const targetHabit = habits.find((h) => h.id === habitId);
    setToastMessage(
      `[HABIT ${isNowDone ? 'CHECKED' : 'UNCHECKED'}]: "${targetHabit?.title || 'Habit'}" for ${dateToToggle}`
    );
    setTimeout(() => setToastMessage(null), 2500);
  };

  const toggleExpandHistory = (habitId: string) => {
    setExpandedHistoryHabits((prev) => ({
      ...prev,
      [habitId]: !prev[habitId],
    }));
  };

  const handleOpenAddModal = () => {
    setEditingHabitId(null);
    setHabitTitle('');
    setHabitCategory('workout');
    setHabitTargetDays(7);
    setHabitDescription('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (habit: HabitItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingHabitId(habit.id);
    setHabitTitle(habit.title);
    setHabitCategory(habit.category);
    setHabitTargetDays(Math.max(1, Math.min(7, habit.targetDaysPerWeek || 7)));
    setHabitDescription(habit.description || '');
    setIsModalOpen(true);
  };

  const handleConfirmDelete = (habitId: string, habitTitleStr: string) => {
    const updated = deleteHabitFromStore(habitId);
    setHabits(updated);
    setToastMessage(`[HABIT REMOVED]: "${habitTitleStr}" deleted.`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    const targetDays = Math.max(1, Math.min(7, habitTargetDays));

    if (editingHabitId) {
      const updated = habits.map((h) =>
        h.id === editingHabitId
          ? {
              ...h,
              title: habitTitle.trim(),
              category: habitCategory,
              targetDaysPerWeek: targetDays,
              description: habitDescription.trim(),
            }
          : h
      );
      setHabits(updated);
      saveHabits(updated);
      setToastMessage(`[HABIT UPDATED]: "${habitTitle.trim()}" saved.`);
    } else {
      const newHabit: HabitItem = {
        id: `habit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: habitTitle.trim(),
        category: habitCategory,
        targetDaysPerWeek: targetDays,
        description: habitDescription.trim(),
        createdAt: todayStr,
      };
      const updated = [...habits, newHabit];
      setHabits(updated);
      saveHabits(updated);
      setToastMessage(`[NEW HABIT CREATED]: "${newHabit.title}" active.`);
    }

    setTimeout(() => setToastMessage(null), 3000);
    setIsModalOpen(false);
  };

  const isTodaySelected = selectedDate === todayStr;

  return (
    <div className="space-y-6 font-mono">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="rt-toast p-3 text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rt-sec-dot animate-pulse" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="rt-btn-subtle text-[10px] font-black uppercase px-2 py-0.5 cursor-pointer"
          >
            [DISMISS]
          </button>
        </div>
      )}

      {/* Main Banner Header */}
      <div className="rt-pane">
        <div className="rt-sec-head text-xs px-4 py-1.5 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rt-sec-dot inline-block" />
            <span>[_HABIT_STREAK_MATRIX // CONSISTENCY ENGINE]</span>
          </div>
          <span className="text-[10px] uppercase rt-sec-head-sub">
            DAILY DISCIPLINE &amp; INDEPENDENT STREAKS
          </span>
        </div>
        <div className="rt-hud-bar">
          <div
            className="rt-hud-bar-fill"
            style={{ width: `${aggregateMetrics.todayRate}%` }}
          />
        </div>

        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="rt-brand text-xl md:text-2xl font-bold text-[var(--rt-text)] tracking-wide">
                HABITUAL REPETITION &amp; STREAK METRICS
              </h2>
              <p className="text-xs rt-prose mt-1 max-w-2xl">
                Independent habits tracked across time. Log today&apos;s rituals, maintain
                unbroken chains, and expand past history whenever needed.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="rt-btn-primary px-4 py-2 text-xs font-black uppercase cursor-pointer flex items-center gap-2"
              >
                <span>[+ NEW HABIT]</span>
              </button>
            </div>
          </div>

          {/* Connected Spec-Row Metric Strip */}
          <div className="rt-spec-row grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[var(--rt-border)]">
            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">
                TODAY&apos;S COMPLETION
              </span>
              <div className="text-xl md:text-2xl font-black text-[var(--rt-text)]">
                {aggregateMetrics.completedToday} / {aggregateMetrics.totalHabits}
              </div>
              <div className="text-[10px] rt-text-active font-mono">
                {generateAsciiProgressBar(
                  aggregateMetrics.completedToday,
                  Math.max(1, aggregateMetrics.totalHabits),
                  14,
                  'blocks'
                )}
              </div>
            </div>

            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">
                COMPLETION SCORE
              </span>
              <div className="text-xl md:text-2xl font-black text-[var(--rt-text)]">
                {aggregateMetrics.todayRate}%
              </div>
              <span className="text-[10px] rt-muted block">Daily targeted rituals logged</span>
            </div>

            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">
                PEAK ACTIVE STREAK
              </span>
              <div
                className={`text-xl md:text-2xl font-black flex items-center gap-1.5 ${
                  aggregateMetrics.highestStreak > 0 ? 'rt-text-warn' : 'text-[var(--rt-text)]'
                }`}
              >
                <span>{aggregateMetrics.highestStreak} DAYS</span>
              </div>
              <span className="text-[10px] rt-muted block">Cumulative unbroken streak</span>
            </div>

            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">
                30-DAY CONSISTENCY
              </span>
              <div className="text-xl md:text-2xl font-black text-[var(--rt-text)]">
                {aggregateMetrics.average30dRate}%
              </div>
              <span className="text-[10px] rt-muted block">Rolling aggregate across habits</span>
            </div>
          </div>
        </div>
      </div>

      {/* Date Switcher & Search Controls Row */}
      <div className="rt-pane p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Date Navigator */}
        <div className="flex items-center gap-1.5 rt-recess p-1 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedDate(getDateOffset(selectedDate, -1))}
            className="rt-btn-subtle px-2 py-1 font-bold uppercase cursor-pointer"
            title="Inspect & check for previous day"
          >
            &lt; PREV
          </button>
          <div className="px-3 py-1 font-mono font-bold text-center">
            <span className="text-[var(--rt-text)]">{selectedDate}</span>{' '}
            {isTodaySelected ? (
              <span className="text-[10px] rt-badge-active px-1.5 py-0.5 ml-1 font-bold">
                TODAY
              </span>
            ) : (
              <span className="text-[10px] rt-muted ml-1">[HISTORICAL]</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(getDateOffset(selectedDate, 1))}
            className="rt-btn-subtle px-2 py-1 font-bold uppercase cursor-pointer"
            title="Inspect & check for next day"
          >
            NEXT &gt;
          </button>
          {!isTodaySelected && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="rt-btn-accent px-2 py-1 font-bold text-[10px] uppercase cursor-pointer"
            >
              JUMP TO TODAY
            </button>
          )}
        </div>

        {/* Filters and search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] rt-muted uppercase font-bold">FILTER:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rt-input px-2 py-1 text-xs"
            >
              <option value="all">ALL CATEGORIES</option>
              <option value="work">WORK / RESEARCH</option>
              <option value="workout">WORKOUT / BODY</option>
              <option value="leisure">LEISURE / HEALTH</option>
            </select>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search habits..."
            className="rt-input px-2.5 py-1 text-xs w-36"
          />
        </div>
      </div>

      {/* Habits Grid */}
      {habits.length === 0 ? (
        <div className="rt-pane p-12 text-center space-y-4">
          <div className="w-2.5 h-2.5 rt-sec-dot inline-block" />
          <h3 className="rt-brand text-base font-bold uppercase tracking-wider text-[var(--rt-text)]">
            NO HABITS TRACKED YET
          </h3>
          <p className="text-xs rt-prose max-w-md mx-auto">
            Your habit streak matrix is currently empty. Define rituals and track your daily
            discipline.
          </p>
          <div>
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="rt-btn-primary px-5 py-2 text-xs font-black uppercase cursor-pointer"
            >
              [+ CREATE YOUR FIRST HABIT]
            </button>
          </div>
        </div>
      ) : filteredHabits.length === 0 ? (
        <div className="rt-pane p-8 text-center space-y-3">
          <p className="text-sm rt-muted uppercase">NO HABITS MATCHING CURRENT FILTER CRITERIA.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="rt-btn-accent px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
          >
            [RESET FILTERS]
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredHabits.map((habit) => {
            const stats = habitStatsMap.get(habit.id)!;
            const isDoneToday = stats.isCompletedToday;
            const isExpanded = !!expandedHistoryHabits[habit.id];

            return (
              <div
                key={habit.id}
                className={`group p-4 space-y-3 flex flex-col justify-between ${
                  isDoneToday
                    ? 'rt-card-active rt-rail-active'
                    : stats.currentStreak > 0
                    ? 'rt-card rt-rail-warn'
                    : 'rt-card rt-rail-muted'
                }`}
              >
                {/* Header Row: Title, Category, & Edit/Delete Controls */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="rt-title text-[15px]">
                          {habit.title}
                        </span>
                      </div>
                      {habit.description && (
                        <p className="text-xs rt-prose leading-relaxed">
                          {habit.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="rt-tag text-[9px] uppercase px-1.5 py-0.5">
                        {getCategoryLabel(habit.category)}
                      </span>

                      <div className="rt-actions-quiet flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditModal(habit, e)}
                          className="rt-btn-ghost text-[10px] font-bold uppercase px-1.5 py-0.5 cursor-pointer"
                          title="Edit habit configuration"
                        >
                          EDIT
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingHabit(habit);
                          }}
                          className="rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] text-[10px] font-bold uppercase px-1.5 py-0.5 cursor-pointer"
                          title="Delete habit"
                        >
                          DEL
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Clean Minimal Stats Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                    <div
                      className={`px-2 py-0.5 text-xs font-bold font-mono flex items-center gap-1 ${
                        stats.currentStreak > 0
                          ? isDoneToday
                            ? 'rt-badge-active'
                            : 'rt-badge-warn'
                          : 'rt-tag'
                      }`}
                      title="Current active streak"
                    >
                      <span>
                        STREAK: {stats.currentStreak} {stats.currentStreak === 1 ? 'DAY' : 'DAYS'}
                      </span>
                    </div>

                    <span className="text-[10px] rt-muted font-mono">
                      BEST: <strong className="text-[var(--rt-text)]">{stats.bestStreak}d</strong>
                    </span>
                    <span className="rt-muted">·</span>
                    <span className="text-[10px] rt-muted font-mono">
                      TOTAL: <strong className="text-[var(--rt-text)]">{stats.totalCompletions}d</strong>
                    </span>
                    <span className="rt-muted">·</span>
                    <span className="text-[10px] rt-muted font-mono">
                      30D: <strong className="text-[var(--rt-text)]">{stats.completionRate30d}%</strong>
                    </span>
                  </div>
                </div>

                {/* HIGHLIGHTED CURRENT DAY (TODAY) BOX */}
                <div className="space-y-2 pt-3 rt-dashed-t">
                  <div
                    className={`p-2.5 space-y-2 ${
                      isDoneToday
                        ? 'border border-[var(--rt-active-border)] bg-[var(--rt-active-dim)]'
                        : 'rt-recess'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 inline-block ${
                            isDoneToday
                              ? 'bg-[var(--rt-active)]'
                              : 'bg-[var(--rt-warn)]'
                          }`}
                        />
                        <span className="uppercase tracking-wider text-[var(--rt-text)]">
                          TODAY ({todayStr})
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-black uppercase px-1.5 py-0.5 ${
                          isDoneToday ? 'rt-badge-active' : 'rt-btn-warn'
                        }`}
                      >
                        {isDoneToday ? '✓ COMPLETED TODAY' : '○ PENDING TODAY'}
                      </span>
                    </div>

                    {/* Today Toggle Action Button */}
                    <button
                      type="button"
                      onClick={() => handleToggle(habit.id, todayStr)}
                      className={`w-full py-2 text-xs font-black uppercase cursor-pointer flex items-center justify-center gap-2 ${
                        isDoneToday ? 'rt-btn-active' : 'rt-btn-primary'
                      }`}
                    >
                      {isDoneToday ? (
                        <>
                          <span className="text-sm font-black">✓</span>
                          <span>COMPLETED TODAY — CLICK TO UNCHECK</span>
                        </>
                      ) : (
                        <>
                          <span className="text-sm font-black">○</span>
                          <span>CHECK OFF FOR TODAY</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Toggle button around the habit button to view past days */}
                  <button
                    type="button"
                    onClick={() => toggleExpandHistory(habit.id)}
                    className="w-full rt-btn-subtle text-[10px] uppercase font-bold py-1.5 px-3 flex items-center justify-between cursor-pointer"
                    title="Click to expand or collapse past history"
                  >
                    <span>
                      {isExpanded ? '[-] HIDE PAST DAYS' : '[+] SHOW PAST DAYS & HISTORY'}
                    </span>
                    <span className="text-[9px]">{isExpanded ? '▲' : '▼'}</span>
                  </button>

                  {/* PAST DAYS EXPANDED VIEW */}
                  {isExpanded && (
                    <div className="space-y-3 pt-2 rt-dashed-t">
                      {/* 7-Day Punchcard Row */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] rt-muted uppercase font-bold">
                          <span>PAST 7 DAYS ACTIVITY:</span>
                          <span>CLICK ANY DAY TO LOG/UNLOG</span>
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs">
                          {stats.historyTrail7d.map((day) => {
                            const isToday = day.dateStr === todayStr;
                            return (
                              <button
                                key={day.dateStr}
                                type="button"
                                onClick={() => handleToggle(habit.id, day.dateStr)}
                                className={`p-1.5 text-center cursor-pointer flex flex-col items-center gap-0.5 ${
                                  day.completed ? 'rt-badge-active font-bold' : 'rt-btn-subtle'
                                } ${isToday ? 'ring-1 ring-[var(--rt-hover-border)]' : ''}`}
                                title={`${day.dateStr} (${day.completed ? 'Completed' : 'Missed'})${
                                  isToday ? ' [TODAY]' : ''
                                } - Click to toggle`}
                              >
                                <span className="text-[9px] uppercase opacity-75">
                                  {day.dayLabel}
                                </span>
                                <span className="text-xs font-bold">
                                  {day.completed ? '■' : '·'}
                                </span>
                                {isToday && (
                                  <span className="text-[7px] font-black uppercase leading-none">
                                    NOW
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 30-Day Heatmap Micro Matrix */}
                      <div className="space-y-1 pt-1 rt-dashed-t">
                        <div className="flex items-center justify-between text-[9px] rt-muted uppercase">
                          <span>30-DAY CONTINUITY MATRIX</span>
                          <span>{stats.completionRate30d}% CONSISTENCY</span>
                        </div>
                        <div className="flex flex-wrap gap-0.5">
                          {stats.historyTrail30d.map((point) => (
                            <span
                              key={point.dateStr}
                              className={`w-2 h-2 inline-block ${
                                point.completed
                                  ? 'bg-[var(--rt-active)]'
                                  : 'bg-[var(--rt-border)]'
                              }`}
                              title={`${point.dateStr}: ${point.completed ? 'Checked' : 'Missed'}`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT HABIT MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rt-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between rt-dashed-b pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase rt-text-accent">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>[{editingHabitId ? '_EDIT_HABIT_SPEC' : '_NEW_HABIT_SPECIFICATION'}]</span>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rt-btn-subtle font-bold text-xs px-2 py-0.5 cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <form onSubmit={handleSaveHabit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] rt-muted uppercase font-bold block">
                  HABIT TITLE *
                </label>
                <input
                  type="text"
                  required
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="e.g., Morning Cold Shower & Mobility"
                  className="w-full rt-input px-3 py-1.5 text-xs"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <CategorySelect
                  value={habitCategory}
                  onChange={(cat) => setHabitCategory(cat as TaskCategory)}
                />
              </div>

              {/* Weekly Frequency Target: strictly 1 to 7 days per week */}
              <div className="space-y-2 rt-recess p-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] uppercase font-bold block text-[var(--rt-text)]">
                    WEEKLY FREQUENCY TARGET *
                  </label>
                  <span className="text-[11px] font-mono font-bold rt-btn-accent px-2 py-0.5">
                    {habitTargetDays} {habitTargetDays === 1 ? 'DAY' : 'DAYS'} / WEEK
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 pt-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setHabitTargetDays(num)}
                      className={`py-2 text-center text-xs font-mono font-bold cursor-pointer ${
                        habitTargetDays === num ? 'rt-btn-primary' : 'rt-btn-subtle'
                      }`}
                    >
                      {num}d
                    </button>
                  ))}
                </div>

                <p className="text-[10px] rt-prose leading-relaxed pt-1">
                  Target: Complete at least <strong>{habitTargetDays}</strong>{' '}
                  {habitTargetDays === 1 ? 'day' : 'days'} every week (Mon–Sun) to maintain your
                  cumulative streak.
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] rt-muted uppercase font-bold block">
                  HABIT OBJECTIVE / WHY (OPTIONAL)
                </label>
                <textarea
                  rows={2}
                  value={habitDescription}
                  onChange={(e) => setHabitDescription(e.target.value)}
                  placeholder="Reasoning, trigger cue, or target metric..."
                  className="w-full rt-input px-3 py-1.5 text-xs rt-prose"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 rt-dashed-t">
                {editingHabitId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const h = habits.find((x) => x.id === editingHabitId);
                      if (h) {
                        setIsModalOpen(false);
                        setDeletingHabit(h);
                      }
                    }}
                    className="rt-btn-accent px-3 py-1.5 text-xs font-bold uppercase cursor-pointer"
                  >
                    [DELETE HABIT]
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
                  >
                    {editingHabitId ? 'SAVE CHANGES' : 'COMMIT & START STREAK'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP CONFIRMATION MODAL FOR HABIT DELETION */}
      {deletingHabit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono"
          onClick={() => setDeletingHabit(null)}
        >
          <div
            className="w-full max-w-md rt-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between rt-dashed-b pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase rt-text-accent">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>[_CONFIRM_HABIT_DELETION]</span>
              </div>
              <button
                type="button"
                onClick={() => setDeletingHabit(null)}
                className="rt-btn-subtle font-bold text-xs px-2 py-0.5 cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="space-y-3 py-1">
              <p className="text-xs rt-prose">
                Are you sure you want to permanently delete this habit?
              </p>
              <div className="p-3 rt-recess rt-title text-sm">
                {deletingHabit.title}
              </div>
              <p className="text-[11px] rt-muted">
                This will permanently remove the habit and all of its recorded streak logs. This
                action cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 rt-dashed-t">
              <button
                type="button"
                onClick={() => setDeletingHabit(null)}
                className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={() => {
                  handleConfirmDelete(deletingHabit.id, deletingHabit.title);
                  setDeletingHabit(null);
                }}
                className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
              >
                CONFIRM DELETE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
