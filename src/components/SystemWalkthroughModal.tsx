import React, { useState, useEffect } from 'react';
import { AppTheme } from '../data/themeStore';
import { getDisplayUserName } from '../data/userProfileStore';

interface SystemWalkthroughModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  onChangeUserName: (name: string) => void;
  theme: AppTheme;
  onSetTheme: (theme: AppTheme) => void;
  onPurgeAndStartClean?: () => void;
}

export function SystemWalkthroughModal({
  isOpen,
  onClose,
  userName,
  onChangeUserName,
  theme,
  onSetTheme,
  onPurgeAndStartClean,
}: SystemWalkthroughModalProps) {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [draftName, setDraftName] = useState<string>(userName);
  const [cleanedNotice, setCleanedNotice] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setDraftName(userName);
    }
  }, [isOpen, userName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
        ) {
          target.blur();
          e.preventDefault();
          e.stopPropagation();
          return;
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

  const totalSteps = 4;

  const handleNameChange = (value: string) => {
    setDraftName(value);
    onChangeUserName(value);
  };

  const handleNext = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    onChangeUserName(draftName);
    try {
      localStorage.setItem('routine_tracker_tutorial_seen_v1', 'true');
    } catch {
      // ignore
    }
    onClose();
  };

  const handlePurge = () => {
    if (onPurgeAndStartClean) {
      onPurgeAndStartClean();
      setCleanedNotice(true);
      setTimeout(() => setCleanedNotice(false), 3000);
    }
  };

  const themeOptions: {
    id: AppTheme;
    label: string;
    desc: string;
    swatches: string[];
  }[] = [
    {
      id: 'obsidian',
      label: 'OBSIDIAN JEWEL',
      desc: 'Pitch-black surfaces with deep crimson, emerald, and amber.',
      swatches: ['#000000', '#050506', '#d1151d', '#12a85a', '#e09100'],
    },
    {
      id: 'cyber',
      label: 'CRIMSON TERMINAL',
      desc: 'Dark graphite surfaces with vibrant crimson and bright green.',
      swatches: ['#040405', '#0d0d12', '#ff1e38', '#00e676', '#ffb300'],
    },
    {
      id: 'mono',
      label: 'CLASSIC MONO',
      desc: 'Pure black and stark white terminal theme.',
      swatches: ['#000000', '#525252', '#ffffff'],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 font-mono select-none"
      onClick={handleComplete}
    >
      <div
        className="rt-modal w-full max-w-xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="rt-sec-head px-4 py-2.5 font-bold flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-block w-2 h-2 rt-sec-dot shrink-0" />
            <span className="text-xs uppercase tracking-wider truncate">_QUICK_GUIDE</span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[10px] rt-tag px-2 py-0.5 font-bold uppercase font-mono">
              {currentStep} / {totalSteps}
            </span>
            <button
              type="button"
              onClick={handleComplete}
              className="rt-btn-subtle text-[10px] font-bold px-2 py-0.5 cursor-pointer uppercase"
              title="Close guide (Esc)"
            >
              [SKIP]
            </button>
          </div>
        </div>

        {/* Step Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs flex-1">
          {cleanedNotice && (
            <div className="rt-card-active p-2.5 font-bold text-center text-xs rt-text-active">
              Sample data cleared. Starting from zero.
            </div>
          )}

          {/* STEP 1: Name & The 5 Views */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="rt-rail-accent pl-3 py-0.5">
                <span className="text-[10px] uppercase tracking-widest rt-muted">01 // WELCOME</span>
                <h2 className="rt-title text-lg mt-0.5">Set Your Name &amp; Explore Views</h2>
              </div>

              {/* Optional Name / Handle Setup */}
              <div className="rt-recess p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="walkthrough-user-name"
                    className="text-[10px] font-bold uppercase tracking-wider text-[var(--rt-text)]"
                  >
                    YOUR NAME OR HANDLE (OPTIONAL)
                  </label>
                  <span className="text-[10px] rt-muted font-mono">
                    USER: <strong className="rt-text-accent">{getDisplayUserName(draftName)}</strong>
                  </span>
                </div>
                <input
                  id="walkthrough-user-name"
                  type="text"
                  maxLength={32}
                  value={draftName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleNext();
                    }
                  }}
                  placeholder="e.g. Alex, Hari, dev_01 (change anytime in Settings)"
                  className="w-full rt-input px-3 py-1.5 text-xs font-mono"
                />
              </div>

              <div className="divide-y divide-[var(--rt-border)] rt-recess">
                <div className="p-2.5 flex items-start gap-3">
                  <kbd className="rt-kbd mt-0.5 shrink-0">1</kbd>
                  <div>
                    <div className="font-bold text-[var(--rt-text)]">Timeline Tracker</div>
                    <p className="text-xs rt-prose mt-0.5">
                      Daily time-blocked schedule, scratchpad notes, live stopwatch, and Pomodoro timer.
                    </p>
                  </div>
                </div>

                <div className="p-2.5 flex items-start gap-3">
                  <kbd className="rt-kbd mt-0.5 shrink-0">2</kbd>
                  <div>
                    <div className="font-bold text-[var(--rt-text)]">To-Do List</div>
                    <p className="text-xs rt-prose mt-0.5">
                      Simple untimed checkboxes with Undone / Done sections, pinning, notes, and search.
                    </p>
                  </div>
                </div>

                <div className="p-2.5 flex items-start gap-3">
                  <kbd className="rt-kbd mt-0.5 shrink-0">3</kbd>
                  <div>
                    <div className="font-bold text-[var(--rt-text)]">Hierarchy Metrics</div>
                    <p className="text-xs rt-prose mt-0.5">
                      Drill down through Months → Weeks → Days → Tasks and edit logged time on past days.
                    </p>
                  </div>
                </div>

                <div className="p-2.5 flex items-start gap-3">
                  <kbd className="rt-kbd mt-0.5 shrink-0">4</kbd>
                  <div>
                    <div className="font-bold text-[var(--rt-text)]">Task Time Audit</div>
                    <p className="text-xs rt-prose mt-0.5">
                      Total lifetime hours spent per task, sortable by time or sessions.
                    </p>
                  </div>
                </div>

                <div className="p-2.5 flex items-start gap-3">
                  <kbd className="rt-kbd mt-0.5 shrink-0">5</kbd>
                  <div>
                    <div className="font-bold text-[var(--rt-text)]">Habit Streaks</div>
                    <p className="text-xs rt-prose mt-0.5">
                      Daily habit check-ins with active streaks and expandable past-day history.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Daily Flow & Timers */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="rt-rail-accent pl-3 py-0.5">
                <span className="text-[10px] uppercase tracking-widest rt-muted">02 // DAILY FLOW</span>
                <h2 className="rt-title text-lg mt-0.5">Tasks, Timers &amp; Shortcuts</h2>
              </div>

              <div className="space-y-2.5">
                <div className="rt-recess rt-rail-active p-3 space-y-1">
                  <div className="font-bold text-[var(--rt-text)] flex items-center justify-between gap-2">
                    <span>Track Time</span>
                    <span className="text-[10px] rt-muted">SPACE · P · L / J</span>
                  </div>
                  <p className="text-xs rt-prose leading-relaxed">
                    Start a live stopwatch (<kbd className="rt-kbd">Space</kbd>), run Pomodoro sessions (<kbd className="rt-kbd">P</kbd>), nudge by <code className="text-[var(--rt-text)]">+15m</code> / <code className="text-[var(--rt-text)]">-15m</code>, or click <strong className="text-[var(--rt-text)]">[EDIT TIME]</strong> to enter exact minutes.
                  </p>
                </div>

                <div className="rt-recess rt-rail-muted p-3 space-y-1">
                  <div className="font-bold text-[var(--rt-text)] flex items-center justify-between gap-2">
                    <span>Add, Park &amp; Filter</span>
                    <span className="text-[10px] rt-muted">N · B · / · X</span>
                  </div>
                  <p className="text-xs rt-prose leading-relaxed">
                    Press <kbd className="rt-kbd">N</kbd> to add a task (recurring or one-time), <kbd className="rt-kbd">B</kbd> to paste a batch schedule, or <kbd className="rt-kbd">/</kbd> to filter. Use <strong className="text-[var(--rt-text)]">[DESCHEDULE]</strong> to park a task for today without deleting it.
                  </p>
                </div>

                <div className="rt-recess rt-rail-muted p-3 space-y-1">
                  <div className="font-bold text-[var(--rt-text)] flex items-center justify-between gap-2">
                    <span>Navigate Days</span>
                    <span className="text-[10px] rt-muted">[ · ] · T</span>
                  </div>
                  <p className="text-xs rt-prose leading-relaxed">
                    Cycle weekdays with <kbd className="rt-kbd">[</kbd> / <kbd className="rt-kbd">]</kbd> or jump back to today with <kbd className="rt-kbd">T</kbd>. Press <kbd className="rt-kbd">K</kbd> anytime for the full shortcut list.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Interactive Theme Picker & Settings */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="rt-rail-accent pl-3 py-0.5">
                <span className="text-[10px] uppercase tracking-widest rt-muted">03 // THEMES &amp; SETTINGS</span>
                <h2 className="rt-title text-lg mt-0.5">Pick Your Theme</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {themeOptions.map((opt) => {
                  const isActive = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetTheme(opt.id)}
                      className={`p-3 text-left cursor-pointer space-y-2 flex flex-col justify-between ${
                        isActive ? 'rt-card-accent rt-rail-accent' : 'rt-card'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-bold uppercase text-[var(--rt-text)]">
                            {opt.label}
                          </span>
                          {isActive && (
                            <span className="rt-badge-active px-1.5 py-0.5 text-[8px] font-black uppercase shrink-0">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] rt-prose leading-relaxed">{opt.desc}</p>
                      </div>
                      <div className="flex items-center gap-1 pt-1">
                        {opt.swatches.map((color, i) => (
                          <span
                            key={i}
                            className="w-3.5 h-2 border border-white/25 inline-block"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rt-recess p-3 space-y-1.5">
                <div className="font-bold text-[var(--rt-text)] flex items-center justify-between">
                  <span>Settings Console</span>
                  <kbd className="rt-kbd">S</kbd>
                </div>
                <p className="text-xs rt-prose leading-relaxed">
                  Switch themes anytime from the top bar or Settings. Press <kbd className="rt-kbd">S</kbd> to change your name, rebind shortcuts, manage categories, upload custom sounds, or export JSON backups.
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: Sync & Clean Slate */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="rt-rail-accent pl-3 py-0.5">
                <span className="text-[10px] uppercase tracking-widest rt-muted">04 // DATA</span>
                <h2 className="rt-title text-lg mt-0.5">Local Storage, Sync &amp; Clean Start</h2>
              </div>

              <div className="rt-recess p-3 space-y-1">
                <div className="font-bold text-[var(--rt-text)] flex items-center justify-between">
                  <span>Sync Across Devices</span>
                  <kbd className="rt-kbd">U</kbd>
                </div>
                <p className="text-xs rt-prose leading-relaxed">
                  Everything saves locally in your browser automatically. To sync between devices, click <strong className="text-[var(--rt-text)]">SYNC</strong> in the header to connect your own Google Drive webhook with a 6-character code, or export JSON backups in Settings.
                </p>
              </div>

              <div className="rt-card-accent rt-rail-accent p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--rt-text)] uppercase text-[11px]">
                    Start Fresh (0 Logged Hours)
                  </span>
                  <span className="rt-btn-warn px-1.5 py-0.5 text-[9px] font-bold uppercase">
                    OPTIONAL
                  </span>
                </div>
                <p className="text-xs rt-prose leading-relaxed">
                  Clear sample tasks and demo history so only your own schedule and hours are tracked.
                </p>
                <button
                  type="button"
                  onClick={handlePurge}
                  className="w-full rt-btn-primary py-2 px-3 font-bold text-xs uppercase cursor-pointer"
                >
                  [WIPE SAMPLE DATA &amp; START AT ZERO]
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="rt-recess border-t border-[var(--rt-border)] p-3.5 flex items-center justify-between gap-3 text-xs shrink-0 font-mono">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStep === 1}
            className="rt-btn-subtle px-3 py-1.5 font-bold uppercase disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            &lt; PREV
          </button>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentStep(idx + 1)}
                className={`w-2.5 h-2.5 border cursor-pointer ${
                  currentStep === idx + 1
                    ? 'bg-[var(--rt-accent)] border-[var(--rt-accent)]'
                    : 'bg-transparent border-[var(--rt-border-strong)] hover:border-[var(--rt-hover-border)]'
                }`}
                title={`Step ${idx + 1}`}
                aria-label={`Go to step ${idx + 1}`}
              />
            ))}
          </div>

          {currentStep < totalSteps ? (
            <button
              type="button"
              onClick={handleNext}
              className="rt-btn-primary px-4 py-1.5 font-bold uppercase cursor-pointer"
            >
              NEXT &gt;
            </button>
          ) : (
            <button
              type="button"
              onClick={handleComplete}
              className="rt-btn-primary px-4 py-1.5 font-bold uppercase cursor-pointer"
            >
              DONE
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
