import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  CategoryDefinition,
  getCategories,
  addCategory,
  removeCategory,
} from '../data/categoryStore';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCategoriesChanged?: (categories: CategoryDefinition[]) => void;
}

export function CategoryManagerModal({
  isOpen,
  onClose,
  onCategoriesChanged,
}: CategoryManagerModalProps) {
  const [categories, setCategories] = useState<CategoryDefinition[]>(() => getCategories());
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCategories(getCategories());
      setNewCategoryLabel('');
      setErrorMsg(null);
      setPendingDeleteId(null);
    }
  }, [isOpen]);

  useEffect(() => {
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

  const handleAdd = (e?: React.SyntheticEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setErrorMsg(null);
    if (!newCategoryLabel.trim()) return;

    try {
      addCategory(newCategoryLabel.trim());
      const updated = getCategories();
      setCategories(updated);
      setNewCategoryLabel('');
      onCategoriesChanged?.(updated);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add category';
      setErrorMsg(msg);
    }
  };

  const handleConfirmRemove = (cat: CategoryDefinition) => {
    const updated = removeCategory(cat.id);
    setCategories(updated);
    setPendingDeleteId(null);
    onCategoriesChanged?.(updated);
  };

  const modalContent = (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="rt-modal max-w-md w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rt-sec-head px-4 py-2.5 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider block">
              _CATEGORY_MANAGER
            </span>
            <span className="text-[10px] rt-sec-head-sub uppercase">
              // CREATE, ORGANIZE &amp; REMOVE CATEGORIES
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rt-btn-subtle px-2 py-0.5 text-[10px] font-bold font-mono cursor-pointer uppercase"
          >
            [X CLOSE]
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Existing Categories List */}
          <div className="space-y-2">
            <label className="text-[10px] rt-muted uppercase font-bold block">
              ACTIVE CATEGORIES ({categories.length}):
            </label>
            <div className="rt-recess divide-y divide-[var(--rt-border)] max-h-56 overflow-y-auto">
              {categories.map((cat) => {
                const isConfirming = pendingDeleteId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 p-2 hover:bg-[var(--rt-pane)] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-[var(--rt-text)] uppercase truncate">{cat.label}</span>
                      <span className="text-[10px] rt-muted font-mono shrink-0">[{cat.id}]</span>
                    </div>
                    {isConfirming ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleConfirmRemove(cat)}
                          className="rt-btn-primary px-1.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                        >
                          [CONFIRM]
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="rt-btn-subtle px-1.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                        >
                          [CANCEL]
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(cat.id)}
                        className="rt-btn-accent px-1.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer shrink-0"
                        title={`Delete category ${cat.label}`}
                      >
                        [REMOVE]
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add New Category Section */}
          <div className="space-y-2 pt-3 border-t border-[var(--rt-border)] text-xs">
            <label className="text-[10px] rt-muted uppercase font-bold block">
              + CREATE NEW CATEGORY:
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCategoryLabel}
                onChange={(e) => setNewCategoryLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAdd(e);
                  }
                }}
                placeholder="e.g. Research, Freelance, Health..."
                className="flex-1 rt-input px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAdd}
                className="rt-btn-primary px-3 py-1.5 text-xs font-bold uppercase cursor-pointer shrink-0"
              >
                [+ ADD]
              </button>
            </div>
            {errorMsg && <div className="rt-text-accent text-[10px] font-bold">{errorMsg}</div>}
          </div>

          <div className="flex justify-end pt-3 border-t border-[var(--rt-border)]">
            <button
              type="button"
              onClick={onClose}
              className="rt-btn-subtle px-4 py-1 text-xs font-bold uppercase cursor-pointer"
            >
              DONE
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
