import React, { useState } from 'react';
import { DaySchedule } from '../types';
import {
  BUILT_IN_TEMPLATES,
  getCustomTemplates,
  saveCustomTemplate,
  deleteCustomTemplate,
  RoutineTemplate,
} from '../data/scheduleTemplates';

interface RoutineTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules: Record<string, DaySchedule>;
  onApplyTemplate: (template: RoutineTemplate) => void;
}

export function RoutineTemplatesModal({
  isOpen,
  onClose,
  schedules,
  onApplyTemplate,
}: RoutineTemplatesModalProps) {
  const [customTemplates, setCustomTemplates] = useState<RoutineTemplate[]>(() =>
    getCustomTemplates()
  );
  const [saveMode, setSaveMode] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDesc, setNewTemplateDesc] = useState('');
  const [confirmApplyId, setConfirmApplyId] = useState<string | null>(null);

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

  // Calculate current task count
  let currentTaskCount = 0;
  for (const s of Object.values(schedules)) {
    currentTaskCount += s.tasks.length;
  }

  const handleSaveCurrentAsTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    const updated = saveCustomTemplate(newTemplateName.trim(), newTemplateDesc.trim(), schedules);
    setCustomTemplates(updated);
    setNewTemplateName('');
    setNewTemplateDesc('');
    setSaveMode(false);
  };

  const handleDeleteTemplate = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteCustomTemplate(id);
    setCustomTemplates(updated);
  };

  const handleConfirmApply = (template: RoutineTemplate) => {
    onApplyTemplate(template);
    setConfirmApplyId(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rt-modal overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Terminal Header */}
        <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between font-bold text-xs uppercase shrink-0">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rt-sec-dot" />
            <span>_ROUTINE_TEMPLATES_&amp;_SLATE_MANAGER</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-subtle px-2 py-0.5 text-xs font-bold cursor-pointer uppercase"
          >
            [X]
          </button>
        </div>

        {/* Informational Banner */}
        <div className="p-4 border-b border-[var(--rt-border)] bg-[var(--rt-recess)] space-y-2 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--rt-text)]">
            <span>UNIVERSAL ROUTINE TRACKER TEMPLATES</span>
            <span className="rt-tag px-1.5 py-0.5 text-[10px] uppercase">
              CURRENT SCHEDULE: {currentTaskCount} TASKS
            </span>
          </div>
          <p className="text-[11px] rt-prose leading-relaxed">
            Switch between a fresh <strong>Clean Slate (0 tasks)</strong> to build your own personal routine from scratch,
            or load the <strong>Alternating Split (48 tasks)</strong> whenever you want it back. You can also save your current routine as a custom template.
          </p>
        </div>

        {/* Scrollable Templates List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Section 1: Core System Templates */}
          <div className="space-y-2">
            <div className="text-[10px] rt-muted uppercase font-bold tracking-wider">
              SYSTEM TEMPLATES ({BUILT_IN_TEMPLATES.length})
            </div>

            <div className="space-y-2.5">
              {BUILT_IN_TEMPLATES.map((tmpl) => {
                const isConfirming = confirmApplyId === tmpl.id;
                const isClean = tmpl.id === 'clean_slate';

                return (
                  <div
                    key={tmpl.id}
                    className={`p-3.5 space-y-2 ${isClean ? 'rt-card rt-rail-accent' : 'rt-card'}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="rt-title text-sm">
                            {tmpl.name}
                          </span>
                          <span className="rt-btn-accent text-[10px] font-bold px-1.5 py-0">
                            {tmpl.badge}
                          </span>
                        </div>
                        <p className="text-[11px] rt-prose leading-relaxed max-w-lg">
                          {tmpl.description}
                        </p>
                      </div>

                      {/* Action buttons */}
                      <div className="shrink-0 self-start sm:self-center">
                        {!isConfirming ? (
                          <button
                            type="button"
                            onClick={() => setConfirmApplyId(tmpl.id)}
                            className={`px-3 py-1 text-xs font-bold uppercase cursor-pointer ${
                              isClean ? 'rt-btn-primary' : 'rt-btn-subtle'
                            }`}
                          >
                            {isClean ? '[APPLY CLEAN SLATE]' : '[LOAD TEMPLATE]'}
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleConfirmApply(tmpl)}
                              className="rt-btn-primary px-2.5 py-1 text-xs font-bold uppercase cursor-pointer"
                            >
                              [CONFIRM REPLACE]
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmApplyId(null)}
                              className="rt-btn-subtle px-2 py-1 text-xs cursor-pointer"
                            >
                              [CANCEL]
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: User Custom Templates */}
          <div className="space-y-2 pt-3 border-t border-[var(--rt-border)]">
            <div className="flex items-center justify-between text-[10px] rt-muted uppercase font-bold tracking-wider">
              <span>MY SAVED TEMPLATES ({customTemplates.length})</span>
              <button
                type="button"
                onClick={() => setSaveMode(!saveMode)}
                className="rt-btn-accent px-2 py-0.5 text-[10px] uppercase cursor-pointer font-bold"
              >
                {saveMode ? '[CANCEL SAVE]' : '[+ SAVE CURRENT SPLIT AS TEMPLATE]'}
              </button>
            </div>

            {saveMode && (
              <form
                onSubmit={handleSaveCurrentAsTemplate}
                className="rt-recess p-3 space-y-3"
              >
                <div className="text-xs font-bold text-[var(--rt-text)] uppercase">
                  SAVE CURRENT SCHEDULE ({currentTaskCount} TASKS) AS REUSABLE TEMPLATE
                </div>
                <div className="space-y-2">
                  <input
                    type="text"
                    required
                    placeholder="Template Name (e.g. My 4-Day Strength & Coding Split)..."
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    className="w-full rt-input px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Brief description (optional)..."
                    value={newTemplateDesc}
                    onChange={(e) => setNewTemplateDesc(e.target.value)}
                    className="w-full rt-input px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveMode(false)}
                    className="rt-btn-subtle px-3 py-1 text-xs cursor-pointer uppercase"
                  >
                    [CANCEL]
                  </button>
                  <button
                    type="submit"
                    className="rt-btn-primary px-3 py-1 text-xs font-bold uppercase cursor-pointer"
                  >
                    [SAVE TEMPLATE]
                  </button>
                </div>
              </form>
            )}

            {customTemplates.length === 0 ? (
              <div className="border border-dashed border-[var(--rt-border)] p-5 text-center text-xs rt-muted">
                NO CUSTOM TEMPLATES SAVED YET. CONFIGURE YOUR DESIRED SPLIT THEN CLICK [+ SAVE CURRENT SPLIT AS TEMPLATE].
              </div>
            ) : (
              <div className="space-y-2">
                {customTemplates.map((tmpl) => {
                  const isConfirming = confirmApplyId === tmpl.id;

                  return (
                    <div
                      key={tmpl.id}
                      className="rt-card p-3 space-y-2"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rt-title text-xs">
                              {tmpl.name}
                            </span>
                            <span className="rt-tag text-[9px] px-1 py-0">
                              {tmpl.badge}
                            </span>
                          </div>
                          <p className="text-[11px] rt-prose mt-0.5">{tmpl.description}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                          {!isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setConfirmApplyId(tmpl.id)}
                                className="rt-btn-primary px-2.5 py-1 text-xs font-bold uppercase cursor-pointer"
                              >
                                [APPLY]
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteTemplate(tmpl.id, e)}
                                className="rt-btn-accent px-2 py-1 text-xs uppercase cursor-pointer"
                                title="Delete saved template"
                              >
                                [DEL]
                              </button>
                            </>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmApply(tmpl)}
                                className="rt-btn-primary px-2.5 py-1 text-xs font-bold uppercase cursor-pointer"
                              >
                                [CONFIRM]
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmApplyId(null)}
                                className="rt-btn-subtle px-1.5 py-1 text-xs cursor-pointer"
                              >
                                [NO]
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-[var(--rt-border)] bg-[var(--rt-recess)] flex items-center justify-between text-xs shrink-0">
          <span className="text-[11px] rt-muted">
            Applying a template updates your active 7-day schedule. Your logged work history is preserved.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-primary px-4 py-1 font-bold uppercase cursor-pointer"
          >
            [CLOSE]
          </button>
        </div>
      </div>
    </div>
  );
}
