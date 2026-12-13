import React, { useState, useMemo, useRef } from 'react';
import { TodoItem } from '../types';
import {
  loadTodos,
  addTodoItem,
  toggleTodoItem,
  updateTodoItem,
  deleteTodoItem,
  clearCompletedTodoItems,
} from '../data/todoStore';
import { generateAsciiProgressBar } from '../utils/ascii';

type TodoFilterMode = 'all' | 'undone' | 'done';

export function TodoListView() {
  const [todos, setTodos] = useState<TodoItem[]>(() => loadTodos());

  // Quick Add Bar state
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [showAddNotes, setShowAddNotes] = useState(false);
  const [newPinned, setNewPinned] = useState(false);
  const addInputRef = useRef<HTMLInputElement>(null);

  // Filter & Search state
  const [filterMode, setFilterMode] = useState<TodoFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Confirmation Popups
  const [deletingTodo, setDeletingTodo] = useState<TodoItem | null>(null);
  const [confirmClearDone, setConfirmClearDone] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  // Aggregate counts
  const metrics = useMemo(() => {
    const total = todos.length;
    const done = todos.filter((t) => t.completed).length;
    const undone = total - done;
    const pinned = todos.filter((t) => !t.completed && t.pinned).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);
    return { total, done, undone, pinned, pct };
  }, [todos]);

  // Filtered and partitioned Undone vs Done lists
  const { undoneList, doneList } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = (item: TodoItem) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q)
      );
    };

    const matching = todos.filter(matchesSearch);

    // Keep pinned tasks at the top of UNDONE while preserving relative order
    const undone = matching
      .filter((t) => !t.completed)
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return 0;
      });

    const done = matching.filter((t) => t.completed);

    return { undoneList: undone, doneList: done };
  }, [todos, searchQuery]);

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const updated = addTodoItem(todos, newTitle, newNotes, newPinned);
    setTodos(updated);
    showToast(`[TO-DO ADDED]: "${newTitle.trim()}"`);
    setNewTitle('');
    setNewNotes('');
    setNewPinned(false);
    setShowAddNotes(false);
    addInputRef.current?.focus();
  };

  const handleToggle = (item: TodoItem) => {
    const updated = toggleTodoItem(todos, item.id);
    setTodos(updated);
    showToast(
      `[TO-DO ${!item.completed ? 'DONE' : 'REOPENED'}]: "${item.title}"`
    );
  };

  const handleTogglePin = (item: TodoItem) => {
    const updated = updateTodoItem(todos, item.id, { pinned: !item.pinned });
    setTodos(updated);
    showToast(
      `[TO-DO ${!item.pinned ? 'PINNED' : 'UNPINNED'}]: "${item.title}"`
    );
  };

  const handleStartEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditNotes(item.notes || '');
  };

  const handleSaveEdit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editingId) return;
    if (!editTitle.trim()) return;

    const updated = updateTodoItem(todos, editingId, {
      title: editTitle,
      notes: editNotes,
    });
    setTodos(updated);
    showToast(`[TO-DO UPDATED]: "${editTitle.trim()}"`);
    setEditingId(null);
    setEditTitle('');
    setEditNotes('');
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditTitle('');
    setEditNotes('');
  };

  const handleConfirmDelete = () => {
    if (!deletingTodo) return;
    const title = deletingTodo.title;
    const updated = deleteTodoItem(todos, deletingTodo.id);
    setTodos(updated);
    setDeletingTodo(null);
    if (editingId === deletingTodo.id) {
      handleCancelEdit();
    }
    showToast(`[TO-DO REMOVED]: "${title}" deleted.`);
  };

  const handleConfirmClearDone = () => {
    const clearedCount = metrics.done;
    const updated = clearCompletedTodoItems(todos);
    setTodos(updated);
    setConfirmClearDone(false);
    showToast(`[CLEARED]: ${clearedCount} completed to-do(s) removed.`);
  };

  const formatShortTimestamp = (iso?: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(undefined, { month: 'short', day: '2-digit' });
    } catch {
      return '';
    }
  };

  const renderTodoRow = (item: TodoItem) => {
    const isEditing = editingId === item.id;

    if (isEditing) {
      return (
        <form
          key={item.id}
          onSubmit={handleSaveEdit}
          className="rt-card-accent p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase">
            <span className="rt-text-accent">[_EDIT_TODO_ITEM]</span>
            <span className="rt-muted">[ENTER TO SAVE // ESC TO CANCEL]</span>
          </div>

          <input
            type="text"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                handleCancelEdit();
              }
            }}
            placeholder="To-do title..."
            className="w-full rt-input px-3 py-1.5 text-xs font-bold"
            autoFocus
          />

          <textarea
            rows={2}
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                handleCancelEdit();
              }
            }}
            placeholder="Optional notes or sub-details..."
            className="w-full rt-input px-3 py-1.5 text-xs rt-prose"
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rt-btn-subtle px-3 py-1 text-[10px] font-bold uppercase cursor-pointer"
            >
              [CANCEL]
            </button>
            <button
              type="submit"
              className="rt-btn-primary px-3 py-1 text-[10px] font-black uppercase cursor-pointer"
            >
              [SAVE CHANGES]
            </button>
          </div>
        </form>
      );
    }

    return (
      <div
        key={item.id}
        className={`group p-3.5 flex items-start justify-between gap-3 ${
          item.completed
            ? 'rt-recess rt-rail-active opacity-65 hover:opacity-100'
            : item.pinned
            ? 'rt-card-accent rt-rail-accent'
            : 'rt-card rt-rail-muted'
        }`}
      >
        {/* Left: Checkbox + Title + Optional Notes */}
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => handleToggle(item)}
            className={`shrink-0 px-2 py-0.5 text-xs font-black cursor-pointer mt-0.5 ${
              item.completed ? 'rt-btn-active' : 'rt-btn-subtle'
            }`}
            title={item.completed ? 'Mark as undone' : 'Mark as done'}
            aria-label={item.completed ? `Uncheck ${item.title}` : `Check ${item.title}`}
          >
            {item.completed ? '[✓]' : '[ ]'}
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {item.pinned && !item.completed && (
                <span className="rt-btn-accent text-[9px] font-black uppercase px-1.5 py-0.5 shrink-0">
                  PINNED
                </span>
              )}
              <span
                onClick={() => handleStartEdit(item)}
                className={`rt-title text-sm sm:text-[15px] break-words cursor-pointer hover:text-[var(--rt-accent)] transition-colors ${
                  item.completed ? 'line-through rt-muted' : ''
                }`}
                title="Click to edit text"
              >
                {item.title}
              </span>
            </div>

            {item.notes && (
              <p
                onClick={() => handleStartEdit(item)}
                className={`text-xs rt-prose leading-relaxed whitespace-pre-wrap break-words cursor-pointer ${
                  item.completed ? 'line-through opacity-70' : ''
                }`}
              >
                {item.notes}
              </p>
            )}

            <div className="text-[10px] uppercase rt-muted font-mono flex items-center gap-2 pt-0.5">
              <span>ADDED {formatShortTimestamp(item.createdAt)}</span>
              {item.completed && item.completedAt && (
                <>
                  <span>·</span>
                  <span className="rt-text-active">DONE {formatShortTimestamp(item.completedAt)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Pin, Edit, Delete Controls */}
        <div className="rt-actions-quiet flex items-center gap-1.5 shrink-0">
          {!item.completed && (
            <button
              type="button"
              onClick={() => handleTogglePin(item)}
              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 cursor-pointer ${
                item.pinned ? 'rt-btn-accent' : 'rt-btn-ghost'
              }`}
              title={item.pinned ? 'Unpin from top' : 'Pin to top of Undone list'}
            >
              {item.pinned ? 'UNPIN' : 'PIN'}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleStartEdit(item)}
            className="rt-btn-ghost text-[10px] font-bold uppercase px-1.5 py-0.5 cursor-pointer"
            title="Edit to-do"
          >
            EDIT
          </button>
          <button
            type="button"
            onClick={() => setDeletingTodo(item)}
            className="rt-btn-ghost hover:!border-[var(--rt-accent)] hover:!text-[var(--rt-accent)] text-[10px] font-bold uppercase px-1.5 py-0.5 cursor-pointer"
            title="Delete to-do"
          >
            DEL
          </button>
        </div>
      </div>
    );
  };

  const showUndoneSection = filterMode === 'all' || filterMode === 'undone';
  const showDoneSection = filterMode === 'all' || filterMode === 'done';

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
            type="button"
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
            <span>[_TODO_LIST // UNTIMED TASK BACKLOG]</span>
          </div>
          <span className="text-[10px] uppercase rt-sec-head-sub">
            NO TIMERS · NO TIME AUDIT LOGGING
          </span>
        </div>
        <div className="rt-hud-bar">
          <div className="rt-hud-bar-fill" style={{ width: `${metrics.pct}%` }} />
        </div>

        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="rt-brand text-xl md:text-2xl font-bold text-[var(--rt-text)] tracking-wide">
                MASTER TO-DO CHECKLIST
              </h2>
              <p className="text-xs rt-prose mt-1 max-w-2xl">
                Persistent untimed checklist across days. Pin priorities, attach optional notes,
                and track undone vs. done tasks completely separate from your routine metrics.
              </p>
            </div>

            {metrics.done > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClearDone(true)}
                  className="rt-btn-accent px-3 py-1.5 text-xs font-bold uppercase cursor-pointer"
                >
                  [CLEAR DONE ({metrics.done})]
                </button>
              </div>
            )}
          </div>

          {/* Connected Spec-Row Metric Strip */}
          <div className="rt-spec-row grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[var(--rt-border)]">
            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">UNDONE TASKS</span>
              <div
                className={`text-xl md:text-2xl font-black ${
                  metrics.undone > 0 ? 'rt-text-warn' : 'text-[var(--rt-text)]'
                }`}
              >
                {metrics.undone}
              </div>
              <span className="text-[10px] rt-muted block">
                {metrics.pinned > 0 ? `${metrics.pinned} pinned at top` : 'Open backlog items'}
              </span>
            </div>

            <div className="rt-spec-cell space-y-1">
              <span className="text-[10px] rt-muted uppercase font-bold block">DONE TASKS</span>
              <div className="text-xl md:text-2xl font-black rt-text-active">
                {metrics.done}
              </div>
              <span className="text-[10px] rt-muted block">Checked off items</span>
            </div>

            <div className="rt-spec-cell space-y-1 col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] rt-muted uppercase font-bold">
                  CHECKLIST COMPLETION
                </span>
                <span className="text-xs font-black text-[var(--rt-text)]">
                  {metrics.done} / {metrics.total} ({metrics.pct}%)
                </span>
              </div>
              <div className="text-xs md:text-sm font-mono pt-1 rt-text-active">
                {generateAsciiProgressBar(metrics.done, Math.max(1, metrics.total), 24, 'blocks')}
              </div>
              <span className="text-[10px] rt-muted block">
                Independent from routine &amp; hierarchy metrics
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Bar */}
      <div className="rt-pane p-4 space-y-3">
        <div className="rt-sec-divider">
          <span>[+ QUICK ADD TO-DO]</span>
          <span className="order-2 rt-muted text-[10px]">ENTER TO SAVE</span>
        </div>

        <form onSubmit={handleAddTodo} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={addInputRef}
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="What needs to be done? (e.g. Renew library card, Order desk lamp...)"
              className="flex-1 rt-input px-3 py-2 text-xs font-bold"
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddNotes((prev) => !prev)}
                className={`px-3 py-2 text-xs font-bold uppercase cursor-pointer ${
                  showAddNotes ? 'rt-btn-accent' : 'rt-btn-subtle'
                }`}
                title="Attach optional notes to this to-do"
              >
                {showAddNotes ? '- NOTE' : '+ NOTE'}
              </button>

              <button
                type="button"
                onClick={() => setNewPinned((prev) => !prev)}
                className={`px-3 py-2 text-xs font-bold uppercase cursor-pointer ${
                  newPinned ? 'rt-btn-accent' : 'rt-btn-subtle'
                }`}
                title="Pin this to-do to the top of the Undone list"
              >
                {newPinned ? '★ PINNED' : 'PIN'}
              </button>

              <button
                type="submit"
                disabled={!newTitle.trim()}
                className="rt-btn-primary px-4 py-2 text-xs font-black uppercase disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                + ADD
              </button>
            </div>
          </div>

          {showAddNotes && (
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Optional sub-text, links, or quick details..."
              className="w-full rt-input px-3 py-2 text-xs rt-prose"
            />
          )}
        </form>
      </div>

      {/* Filter & Search Bar */}
      <div className="rt-pane p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 font-bold uppercase cursor-pointer ${
              filterMode === 'all' ? 'rt-nav-tab-active' : 'rt-nav-tab'
            }`}
          >
            ALL ({metrics.total})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('undone')}
            className={`px-3 py-1 font-bold uppercase cursor-pointer ${
              filterMode === 'undone' ? 'rt-nav-tab-active' : 'rt-nav-tab'
            }`}
          >
            UNDONE ({metrics.undone})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('done')}
            className={`px-3 py-1 font-bold uppercase cursor-pointer ${
              filterMode === 'done' ? 'rt-nav-tab-active' : 'rt-nav-tab'
            }`}
          >
            DONE ({metrics.done})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search to-dos & notes..."
            className="rt-input px-2.5 py-1 text-xs flex-1 sm:w-56"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="rt-btn-subtle px-2 py-1 text-[10px] font-bold uppercase cursor-pointer"
            >
              CLEAR
            </button>
          )}
        </div>
      </div>

      {/* Empty State when 0 total tasks exist */}
      {todos.length === 0 ? (
        <div className="rt-pane p-12 text-center space-y-3">
          <div className="w-2.5 h-2.5 rt-sec-dot inline-block" />
          <h3 className="rt-brand text-base font-bold uppercase tracking-wider text-[var(--rt-text)]">
            TO-DO LIST IS EMPTY
          </h3>
          <p className="text-xs rt-prose max-w-md mx-auto">
            Add simple untimed tasks above. Checkboxes track what is undone vs. done without
            affecting your daily routine timers.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SECTION 1: UNDONE TO-DOS */}
          {showUndoneSection && (
            <section className="rt-pane">
              <div className="rt-sec-head px-4 py-1.5 text-xs font-bold flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rt-sec-dot inline-block" />
                  <span>[_UNDONE // ACTIVE TO-DOS]</span>
                </div>
                <span className="font-mono rt-sec-head-sub">[{undoneList.length} REMAINING]</span>
              </div>

              <div className="p-4 space-y-2.5">
                {undoneList.length === 0 ? (
                  <div className="rt-recess p-6 text-center text-xs rt-muted uppercase">
                    {searchQuery
                      ? `NO UNDONE TO-DOS MATCHING "${searchQuery.toUpperCase()}".`
                      : 'ALL TO-DOS COMPLETED! NOTHING LEFT IN UNDONE.'}
                  </div>
                ) : (
                  undoneList.map((item) => renderTodoRow(item))
                )}
              </div>
            </section>
          )}

          {/* SECTION 2: DONE TO-DOS */}
          {showDoneSection && (
            <section className="rt-pane">
              <div className="rt-sec-head-active px-4 py-1.5 text-xs font-bold flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-current inline-block" />
                  <span>[_DONE // COMPLETED TO-DOS]</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono rt-sec-head-sub">[{doneList.length} COMPLETED]</span>
                  {metrics.done > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearDone(true)}
                      className="rt-btn-subtle px-2 py-0.5 text-[10px] uppercase cursor-pointer"
                    >
                      CLEAR ALL DONE
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                {doneList.length === 0 ? (
                  <div className="rt-recess p-6 text-center text-xs rt-muted uppercase">
                    {searchQuery
                      ? `NO DONE TO-DOS MATCHING "${searchQuery.toUpperCase()}".`
                      : 'NO COMPLETED TO-DOS YET. CHECK AN ITEM ABOVE TO MOVE IT HERE.'}
                  </div>
                ) : (
                  doneList.map((item) => renderTodoRow(item))
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* POPUP CONFIRMATION MODAL: DELETE SINGLE TODO */}
      {deletingTodo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono"
          onClick={() => setDeletingTodo(null)}
        >
          <div
            className="w-full max-w-md rt-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between rt-dashed-b pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase rt-text-accent">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>[_CONFIRM_TODO_DELETION]</span>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTodo(null)}
                className="rt-btn-subtle font-bold text-xs px-2 py-0.5 cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="space-y-3 py-1">
              <p className="text-xs rt-prose">
                Are you sure you want to permanently remove this to-do item?
              </p>
              <div className="p-3 rt-recess rt-title text-sm break-words">
                {deletingTodo.title}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 rt-dashed-t">
              <button
                type="button"
                onClick={() => setDeletingTodo(null)}
                className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
              >
                CONFIRM DELETE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP CONFIRMATION MODAL: CLEAR ALL DONE */}
      {confirmClearDone && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono"
          onClick={() => setConfirmClearDone(false)}
        >
          <div
            className="w-full max-w-md rt-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between rt-dashed-b pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase rt-text-accent">
                <span className="w-2 h-2 rt-sec-dot inline-block" />
                <span>[_CLEAR_COMPLETED_TODOS]</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmClearDone(false)}
                className="rt-btn-subtle font-bold text-xs px-2 py-0.5 cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="space-y-2 py-1">
              <p className="text-xs text-[var(--rt-text)]">
                Remove all <strong>{metrics.done}</strong> completed to-do item(s) from the DONE
                list?
              </p>
              <p className="text-xs rt-prose">
                Active undone items will remain untouched.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 rt-dashed-t">
              <button
                type="button"
                onClick={() => setConfirmClearDone(false)}
                className="rt-btn-subtle px-3 py-1.5 text-xs cursor-pointer uppercase font-bold"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmClearDone}
                className="rt-btn-primary px-4 py-1.5 text-xs font-bold uppercase cursor-pointer"
              >
                CLEAR {metrics.done} DONE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
