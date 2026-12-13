import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getCustomShortcuts, formatKeyDisplay, ShortcutConfig } from '../data/shortcutStore';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  const [cfg, setCfg] = useState<ShortcutConfig>(() => getCustomShortcuts());

  useEffect(() => {
    if (isOpen) {
      setCfg(getCustomShortcuts());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const openShortcutsKey = cfg.open_shortcuts || 'k';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        e.key.toLowerCase() === openShortcutsKey.toLowerCase() ||
        e.key === '?'
      ) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      e.stopPropagation();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose, cfg]);

  if (!isOpen) return null;

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts Cheat Sheet"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 font-mono text-[var(--rt-text)] bg-black/85 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rt-modal flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Terminal Header */}
        <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between font-bold text-xs uppercase shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rt-sec-dot" />
            <span className="tracking-wider">_KEYBOARD_SHORTCUTS_CHEAT_SHEET</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] rt-sec-head-sub hidden sm:inline">[PRESS ESC OR {formatKeyDisplay(cfg.open_shortcuts)} TO DISMISS]</span>
            <button
              type="button"
              onClick={onClose}
              className="rt-btn-subtle px-2 py-0.5 text-[11px] font-bold cursor-pointer uppercase"
              title="Close Cheat Sheet"
            >
              [X CLOSE]
            </button>
          </div>
        </div>

        {/* Shortcuts Content */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Section 1: Navigation */}
            <div className="rt-recess p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--rt-border)] pb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider rt-text-accent">
                  1. NAVIGATION &amp; DAYS
                </span>
                <span className="text-[10px] rt-muted font-mono">CYCLE</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.jump_today)}</kbd>
                  <span className="rt-prose text-xs">Jump to Today</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.prev_day)} / {formatKeyDisplay(cfg.next_day)}</kbd>
                  <span className="rt-prose text-xs">Previous / Next Day</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.nav_tracker)} / {formatKeyDisplay(cfg.nav_todos)} / {formatKeyDisplay(cfg.nav_hierarchy)} / {formatKeyDisplay(cfg.nav_audit)} / {formatKeyDisplay(cfg.nav_habits)}</kbd>
                  <span className="rt-prose text-xs text-right">Tracker / To-Dos / Hierarchy / Audit / Habits</span>
                </div>
              </div>
            </div>

            {/* Section 2: Timing & Execution */}
            <div className="rt-recess p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--rt-border)] pb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider rt-text-accent">
                  2. EXECUTION &amp; TIMING
                </span>
                <span className="text-[10px] rt-muted font-mono">TIMERS</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.pomodoro_play_pause)}</kbd>
                  <span className="rt-prose text-xs">Start / Pause Pomodoro</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.pomodoro_reset)}</kbd>
                  <span className="rt-prose text-xs">Reset Pomodoro Timer</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.toggle_timer)}</kbd>
                  <span className="rt-prose text-xs">Start / Stop Live Stopwatch</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.toggle_complete)}</kbd>
                  <span className="rt-prose text-xs">Mark Directive Complete</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.log_time)} / {formatKeyDisplay(cfg.reduce_time)}</kbd>
                  <span className="rt-prose text-xs">Log +15m / Reduce -15m</span>
                </div>
              </div>
            </div>

            {/* Section 3: Creation & Search */}
            <div className="rt-recess p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--rt-border)] pb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider rt-text-accent">
                  3. CREATION &amp; FILTER
                </span>
                <span className="text-[10px] rt-muted font-mono">TASKS</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.add_task)}</kbd>
                  <span className="rt-prose text-xs">Add New Task (Focus Title)</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.bulk_ingest)}</kbd>
                  <span className="rt-prose text-xs">Bulk Multi-Line Ingest</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.quick_filter)}</kbd>
                  <span className="rt-prose text-xs">Quick Task Filter / Search</span>
                </div>
              </div>
            </div>

            {/* Section 4: System & Cloud */}
            <div className="rt-recess p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--rt-border)] pb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider rt-text-accent">
                  4. SYSTEM &amp; CLOUD
                </span>
                <span className="text-[10px] rt-muted font-mono">GLOBAL</span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.open_shortcuts)} / [?]</kbd>
                  <span className="rt-prose text-xs">Toggle This Cheat Sheet</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.open_settings)}</kbd>
                  <span className="rt-prose text-xs">Open Settings Console</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.open_sync)}</kbd>
                  <span className="rt-prose text-xs">Cloud Sync Menu (Pull / Push)</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">{formatKeyDisplay(cfg.cycle_theme)}</kbd>
                  <span className="rt-prose text-xs">Cycle Theme (Obsidian / Crimson / Mono)</span>
                </div>
                <div className="flex items-center justify-between">
                  <kbd className="rt-kbd">[ESC]</kbd>
                  <span className="rt-prose text-xs">Dismiss Modals / Clear Filter</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rt-recess p-2.5 text-[11px] rt-prose flex items-center gap-2">
            <span className="inline-block w-1.5 h-1.5 rt-sec-dot shrink-0" />
            <span>
              <strong className="text-[var(--rt-text)]">NOTE:</strong> Keyboard shortcuts are automatically disabled whenever you are typing inside a form input, textarea, or dropdown selector.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="rt-recess border-t border-[var(--rt-border)] px-4 py-2.5 flex items-center justify-between text-[11px] shrink-0">
          <div className="flex items-center gap-2 rt-muted">
            <span className="rt-text-active font-bold">STATUS: HOTKEYS_ARMED</span>
            <span>//</span>
            <span>BARE-METAL TERMINAL</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-primary px-4 py-1 text-xs font-bold uppercase cursor-pointer"
          >
            [DONE]
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
