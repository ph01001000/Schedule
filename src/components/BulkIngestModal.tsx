import React, { useState, useMemo } from 'react';
import { DayKey, DaySchedule, TaskCategory } from '../types';
import { parseBulkText, ParsedTaskDraft, convertDraftsToTaskItems } from '../utils/bulkIngestParser';
import { sortTasksByStartTime } from '../utils/taskSorting';
import { setLocalLastModified } from '../services/driveVaultService';
import { getCategories, getCategoryLabel } from '../data/categoryStore';

interface BulkIngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDay: string;
  schedules: Record<string, DaySchedule>;
  onUpdateSchedules: (newSchedules: Record<string, DaySchedule>) => void;
  onRefreshHistory: () => void;
}

const ALL_DAYS: { id: DayKey; label: string }[] = [
  { id: 'mon', label: 'MON' },
  { id: 'tue', label: 'TUE' },
  { id: 'wed', label: 'WED' },
  { id: 'thu', label: 'THU' },
  { id: 'fri', label: 'FRI' },
  { id: 'sat', label: 'SAT' },
  { id: 'sun', label: 'SUN' },
];

const EXAMPLE_BUFFER = `08:00 - 09:00 Morning Cold Shower & Protocol [daily]
09:00 - 11:30 Deep Architecture Review & CTF [mwf]
12:00 - 13:00 Physical Calibration: Zone 2 Workout [sat,sun,mon]
14:00 - 15:30 ML Neural Engine & Backpropagation [weekdays]
16:00 - 17:00 Electric Guitar Practice: Speed & Arpeggios [tts]
19:00 - 20:00 Fix auth token bug & Deploy [once]`;

export function BulkIngestModal({
  isOpen,
  onClose,
  selectedDay,
  schedules,
  onUpdateSchedules,
  onRefreshHistory,
}: BulkIngestModalProps) {
  const defaultDayKey = (selectedDay as DayKey) || 'mon';
  const [textBuffer, setTextBuffer] = useState<string>(EXAMPLE_BUFFER);
  const [editedDrafts, setEditedDrafts] = useState<ParsedTaskDraft[] | null>(null);

  // Parse drafts whenever buffer changes (unless manually fine-tuned)
  const parsedDrafts = useMemo(() => {
    return parseBulkText(textBuffer, defaultDayKey);
  }, [textBuffer, defaultDayKey]);

  const activeDrafts = editedDrafts ?? parsedDrafts;
  const validCount = activeDrafts.filter((d) => d.isValid).length;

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

  const handleTextChange = (val: string) => {
    setTextBuffer(val);
    setEditedDrafts(null); // Reset manual tweaks to follow text
  };

  const handleToggleDraftDay = (draftIndex: number, dayKey: DayKey) => {
    const currentList = [...activeDrafts];
    const draft = { ...currentList[draftIndex] };
    const currentDays = [...draft.repeatDays];

    if (currentDays.includes(dayKey)) {
      if (currentDays.length > 1) {
        draft.repeatDays = currentDays.filter((d) => d !== dayKey);
      }
    } else {
      draft.repeatDays = [...currentDays, dayKey];
    }
    draft.isRepetitive = draft.repeatDays.length > 1 || draft.repeatDays[0] !== defaultDayKey;

    currentList[draftIndex] = draft;
    setEditedDrafts(currentList);
  };

  const handleChangeDraftCategory = (draftIndex: number, newCat: TaskCategory) => {
    const currentList = [...activeDrafts];
    currentList[draftIndex] = { ...currentList[draftIndex], category: newCat };
    setEditedDrafts(currentList);
  };

  const handleExecuteIngest = () => {
    const taskItems = convertDraftsToTaskItems(activeDrafts);
    if (taskItems.length === 0) return;

    const updatedSchedules: Record<string, DaySchedule> = { ...schedules };

    taskItems.forEach((task) => {
      const targetDays = task.isRepetitive && task.repeatDays && task.repeatDays.length > 0
        ? task.repeatDays
        : [defaultDayKey];

      targetDays.forEach((dKey) => {
        if (updatedSchedules[dKey]) {
          updatedSchedules[dKey] = {
            ...updatedSchedules[dKey],
            tasks: sortTasksByStartTime([...updatedSchedules[dKey].tasks, { ...task }]),
          };
        }
      });
    });

    onUpdateSchedules(updatedSchedules);
    setLocalLastModified();
    onRefreshHistory();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-black/90 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rt-modal font-mono my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="rt-sec-head px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rt-sec-dot inline-block animate-pulse" />
            <h2 className="text-xs md:text-sm font-bold uppercase tracking-wider">
              MULTI-LINE BULK INGEST ENGINE // 24-HOUR FORMAT
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rt-btn-subtle px-2.5 py-0.5 text-[11px] cursor-pointer uppercase font-bold"
          >
            [ESC / CLOSE]
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-5">
          {/* Recurrence Syntax Cheatsheet */}
          <div className="rt-recess p-3 text-[11px] space-y-1.5">
            <div className="font-bold rt-text-accent uppercase tracking-wider flex items-center gap-1.5">
              <span className="inline-block w-1.5 h-1.5 rt-sec-dot" />
              <span>RECURRENCE &amp; 24H SYNTAX CHEATSHEET:</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 rt-muted">
              <div>
                <p><span className="text-[var(--rt-text)] font-bold">[daily]</span> or <span className="text-[var(--rt-text)] font-bold">[everyday]</span> → Mon, Tue, Wed, Thu, Fri, Sat, Sun</p>
                <p><span className="text-[var(--rt-text)] font-bold">[mwf]</span> → Mon, Wed, Fri</p>
                <p><span className="text-[var(--rt-text)] font-bold">[weekdays]</span> or <span className="text-[var(--rt-text)] font-bold">[m-f]</span> → Mon through Fri</p>
              </div>
              <div>
                <p><span className="text-[var(--rt-text)] font-bold">[sat,sun,mon]</span> or <span className="text-[var(--rt-text)] font-bold">[t,th]</span> → Specific customized days</p>
                <p><span className="text-[var(--rt-text)] font-bold">[tts]</span> / <span className="text-[var(--rt-text)] font-bold">[tth]</span> → Tue, Thu, Sat</p>
                <p><span className="text-[var(--rt-text)] font-bold">[once]</span> → Only target day ({defaultDayKey.toUpperCase()})</p>
              </div>
            </div>
          </div>

          {/* Input Textarea Buffer */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
              <label className="font-bold text-[var(--rt-text)] uppercase tracking-wide">
                _TEXT_BUFFER // PASTE ONE TASK PER LINE:
              </label>
              <span className="rt-muted text-[11px]">
                24H TIME RANGE + TITLE + [TAG]
              </span>
            </div>
            <textarea
              value={textBuffer}
              onChange={(e) => handleTextChange(e.target.value)}
              rows={6}
              placeholder="08:00 - 09:00 Morning Review [daily]&#10;09:30 - 11:00 ML Model Training [mwf]&#10;12:00 - 13:00 Calisthenics & Run [sat,sun,mon]"
              className="w-full rt-input p-3 text-xs md:text-sm font-mono resize-y"
            />
          </div>

          {/* Live Parse Audit Table */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs border-b border-[var(--rt-border)] pb-1">
              <span className="font-bold uppercase tracking-wide rt-text-accent">
                _LIVE_PARSE_AUDIT // ({validCount} VALID TASKS DETECTED)
              </span>
              <span className="text-[10px] rt-muted">
                CLICK DAY CHIPS TO TOGGLE ACTIVE DAYS
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto rt-recess divide-y divide-[var(--rt-border)]">
              {activeDrafts.length === 0 ? (
                <div className="p-4 text-center text-xs rt-muted">
                  NO TASKS ENTERED. TYPE OR PASTE LINES IN THE BUFFER ABOVE.
                </div>
              ) : (
                activeDrafts.map((draft, idx) => (
                  <div
                    key={draft.id || idx}
                    className={`p-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs transition-colors ${
                      draft.isValid ? 'hover:bg-[var(--rt-pane)]' : 'border-l-3 border-l-[var(--rt-accent)]'
                    }`}
                  >
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold rt-btn-accent px-1.5 py-0.5 text-[10px]">
                          {draft.timeSlot}
                        </span>
                        <span className="text-[10px] rt-muted">
                          ({draft.durationMinutes} min)
                        </span>
                        <select
                          value={draft.category}
                          onChange={(e) => handleChangeDraftCategory(idx, e.target.value as TaskCategory)}
                          className="rt-input text-[10px] px-1 py-0.5 uppercase font-bold cursor-pointer"
                        >
                          {!getCategories().some((c) => c.id === draft.category) && (
                            <option value={draft.category}>
                              [{getCategoryLabel(draft.category).toUpperCase()}]
                            </option>
                          )}
                          {getCategories().map((c) => (
                            <option key={c.id} value={c.id}>
                              [{c.label.toUpperCase()}]
                            </option>
                          ))}
                        </select>
                        {draft.isRepetitive ? (
                          <span className="text-[10px] rt-muted">[RECURRING]</span>
                        ) : (
                          <span className="text-[10px] rt-text-active">[ONCE]</span>
                        )}
                      </div>
                      <div className="font-bold text-[var(--rt-text)] text-xs md:text-sm tracking-tight">
                        {draft.title || <span className="rt-text-accent">MISSING TITLE</span>}
                      </div>
                      {draft.errorMessage && (
                        <div className="text-[10px] rt-text-accent font-bold">
                          ERR: {draft.errorMessage}
                        </div>
                      )}
                    </div>

                    {/* Day Selection Chips */}
                    <div className="flex items-center gap-1 flex-wrap">
                      {ALL_DAYS.map(({ id, label }) => {
                        const isActive = draft.repeatDays.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleToggleDraftDay(idx, id)}
                            className={`px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${
                              isActive ? 'rt-nav-tab-active' : 'rt-nav-tab'
                            }`}
                            title={`Toggle ${label}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--rt-border)]">
            <div className="text-xs rt-muted">
              TOTAL BATCH: <span className="font-bold rt-text-active">{validCount}</span> TASKS TO COMMIT
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTextBuffer(EXAMPLE_BUFFER)}
                className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
              >
                [LOAD EXAMPLE]
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
              >
                [CANCEL]
              </button>
              <button
                type="button"
                onClick={handleExecuteIngest}
                disabled={validCount === 0}
                className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
              >
                <span>[EXECUTE BATCH INGEST ({validCount})]</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
