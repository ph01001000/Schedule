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
          className="border-2 border-white bg-white/5 p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between text-[10px] font-bold uppercase opacity-75">
            <span>_EDIT_TODO_ITEM</span>
            <span>[ENTER TO SAVE // ESC TO CANCEL]</span>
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
            className="w-full bg-black border border-white px-3 py-1.5 text-xs text-white focus:outline-none font-bold"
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
            className="w-full bg-black border border-white/40 px-3 py-1.5 text-xs text-white focus:border-white focus:outline-none placeholder:text-white/35"
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="border border-white/40 px-3 py-1 text-[10px] font-bold uppercase hover:bg-white hover:text-black cursor-pointer"
            >
              [CANCEL]
            </button>
            <button
              type="submit"
              className="border border-white bg-white text-black px-3 py-1 text-[10px] font-black uppercase hover:bg-white/90 cursor-pointer"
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
        className={`border p-3 transition-none flex items-start justify-between gap-3 ${
          item.completed
            ? 'border-white/20 bg-black opacity-65 hover:opacity-90'
            : item.pinned
            ? 'border-white bg-white/10 ring-1 ring-white/40'
            : 'border-white/35 bg-black hover:border-white/80'
        }`}
      >
        {/* Left: Checkbox + Title + Optional Notes */}
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => handleToggle(item)}
            className={`shrink-0 px-2 py-0.5 text-xs font-black border cursor-pointer transition-none mt-0.5 ${
              item.completed
                ? 'border-white bg-white text-black'
                : 'border-white/60 text-white hover:border-white hover:bg-white hover:text-black'
            }`}
            title={item.completed ? 'Mark as undone' : 'Mark as done'}
            aria-label={item.completed ? `Uncheck ${item.title}` : `Check ${item.title}`}
          >
            {item.completed ? '[✓]' : '[ ]'}
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {item.pinned && !item.completed && (
                <span className="bg-white text-black text-[9px] font-black uppercase px-1.5 py-0.5 shrink-0">
                  [PINNED]
                </span>
              )}
              <span
                onClick={() => handleStartEdit(item)}
                className={`text-xs sm:text-sm font-bold break-words cursor-pointer hover:underline ${
                  item.completed ? 'line-through text-white/70' : 'text-white'
                }`}
                title="Click to edit text"
              >
                {item.title}
              </span>
            </div>

            {item.notes && (
              <p
                onClick={() => handleStartEdit(item)}
                className={`text-[11px] leading-relaxed whitespace-pre-wrap break-words cursor-pointer ${
                  item.completed ? 'text-white/45 line-through' : 'text-white/65'
                }`}
              >
                {item.notes}
              </p>
            )}

            <div className="text-[9px] uppercase opacity-40 font-mono flex items-center gap-2">
              <span>ADDED: {formatShortTimestamp(item.createdAt)}</span>
              {item.completed && item.completedAt && (
                <>
                  <span>•</span>
                  <span>DONE: {formatShortTimestamp(item.completedAt)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Pin, Edit, Delete Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!item.completed && (
            <button
              type="button"
              onClick={() => handleTogglePin(item)}
              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 border cursor-pointer transition-none ${
                item.pinned
                  ? 'border-white bg-white text-black'
                  : 'border-white/30 text-white/60 hover:border-white hover:text-white'
              }`}
              title={item.pinned ? 'Unpin from top' : 'Pin to top of Undone list'}
            >
              {item.pinned ? '[UNPIN]' : '[PIN]'}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleStartEdit(item)}
            className="text-[10px] text-white/60 hover:text-white font-bold uppercase px-1.5 py-0.5 border border-transparent hover:border-white/40 cursor-pointer"
            title="Edit to-do"
          >
            [EDIT]
          </button>
          <button
            type="button"
            onClick={() => setDeletingTodo(item)}
            className="text-[10px] text-white/60 hover:text-red-400 font-bold uppercase px-1.5 py-0.5 border border-transparent hover:border-red-400/50 cursor-pointer"
            title="Delete to-do"
          >
            [DEL]
          </button>
        </div>
      </div>
    );
  };

  const showUndoneSection = filterMode === 'all' || filterMode === 'undone';
  const showDoneSection = filterMode === 'all' || filterMode === 'done';

  return (
    <div className="space-y-6 font-mono text-white">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="border-2 border-white bg-white text-black p-3 text-xs font-bold flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 bg-black animate-pulse" />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-[10px] font-black uppercase px-2 py-0.5 border border-black hover:bg-black hover:text-white cursor-pointer"
          >
            [DISMISS]
          </button>
        </div>
      )}

      {/* Main Banner Header */}
      <div className="border border-white bg-black">
        <div className="bg-white text-black text-xs px-4 py-1.5 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-black inline-block" />
            <span className="tracking-wider">_TODO_LIST // UNTIMED TASK BACKLOG</span>
          </div>
          <span className="text-[10px] uppercase opacity-75">
            NO TIMERS • NO TIME AUDIT LOGGING
          </span>
        </div>

        <div className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">
                MASTER TO-DO CHECKLIST
              </h2>
              <p className="text-xs opacity-60 mt-1 max-w-2xl">
                Persistent untimed checklist across days. Pin priorities, attach optional notes,
                and track undone vs. done tasks completely separate from your routine metrics.
              </p>
            </div>

            {metrics.done > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClearDone(true)}
                  className="border border-white/60 text-white hover:bg-white hover:text-black px-3 py-1.5 text-xs font-bold uppercase cursor-pointer transition-none"
                >
                  [CLEAR DONE ({metrics.done})]
                </button>
              </div>
            )}
          </div>

          {/* Progress Counter & ASCII Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
            <div className="border border-white/30 p-3 bg-white/5 space-y-1">
              <span className="text-[10px] opacity-60 uppercase font-bold block">
                UNDONE TASKS:
              </span>
              <div className="text-xl md:text-2xl font-black text-white">
                {metrics.undone}
              </div>
              <span className="text-[10px] opacity-60 block">
                {metrics.pinned > 0 ? `${metrics.pinned} pinned at top` : 'Open backlog items'}
              </span>
            </div>

            <div className="border border-white/30 p-3 bg-white/5 space-y-1">
              <span className="text-[10px] opacity-60 uppercase font-bold block">
                DONE TASKS:
              </span>
              <div className="text-xl md:text-2xl font-black text-white">
                {metrics.done}
              </div>
              <span className="text-[10px] opacity-60 block">Checked off items</span>
            </div>

            <div className="border border-white/30 p-3 bg-white/5 space-y-1 col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] opacity-60 uppercase font-bold">
                  CHECKLIST COMPLETION:
                </span>
                <span className="text-xs font-black">
                  {metrics.done} / {metrics.total} ({metrics.pct}%)
                </span>
              </div>
              <div className="text-xs md:text-sm font-mono pt-1">
                {generateAsciiProgressBar(metrics.done, Math.max(1, metrics.total), 24, 'blocks')}
              </div>
              <span className="text-[10px] opacity-50 block">
                Independent from routine &amp; hierarchy metrics
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Add Bar */}
      <div className="border border-white bg-black p-4 space-y-3">
        <div className="text-[10px] uppercase font-bold opacity-70 tracking-wider flex items-center justify-between">
          <span>+ QUICK ADD TO-DO</span>
          <span>PRESS ENTER TO SAVE</span>
        </div>

        <form onSubmit={handleAddTodo} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={addInputRef}
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="What needs to be done? (e.g. Renew library card, Order desk lamp...)"
              className="flex-1 bg-black border border-white/60 focus:border-white px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none font-bold"
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddNotes((prev) => !prev)}
                className={`border px-3 py-2 text-xs font-bold uppercase cursor-pointer transition-none ${
                  showAddNotes
                    ? 'border-white bg-white text-black'
                    : 'border-white/40 text-white/75 hover:border-white hover:text-white'
                }`}
                title="Attach optional notes to this to-do"
              >
                {showAddNotes ? '[- NOTE]' : '[+ NOTE]'}
              </button>

              <button
                type="button"
                onClick={() => setNewPinned((prev) => !prev)}
                className={`border px-3 py-2 text-xs font-bold uppercase cursor-pointer transition-none ${
                  newPinned
                    ? 'border-white bg-white text-black'
                    : 'border-white/40 text-white/75 hover:border-white hover:text-white'
                }`}
                title="Pin this to-do to the top of the Undone list"
              >
                {newPinned ? '[★ PINNED]' : '[PIN]'}
              </button>

              <button
                type="submit"
                disabled={!newTitle.trim()}
                className="border-2 border-white bg-white text-black px-4 py-2 text-xs font-black uppercase hover:bg-white/90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-none"
              >
                [+ ADD]
              </button>
            </div>
          </div>

          {showAddNotes && (
            <textarea
              rows={2}
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Optional sub-text, links, or quick details..."
              className="w-full bg-black border border-white/40 focus:border-white px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none"
            />
          )}
        </form>
      </div>

      {/* Filter & Search Bar */}
      <div className="border border-white/40 bg-black p-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 font-bold uppercase border cursor-pointer transition-none ${
              filterMode === 'all'
                ? 'border-white bg-white text-black'
                : 'border-white/30 text-white/70 hover:border-white hover:text-white'
            }`}
          >
            [ALL ({metrics.total})]
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('undone')}
            className={`px-3 py-1 font-bold uppercase border cursor-pointer transition-none ${
              filterMode === 'undone'
                ? 'border-white bg-white text-black'
                : 'border-white/30 text-white/70 hover:border-white hover:text-white'
            }`}
          >
            [UNDONE ({metrics.undone})]
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('done')}
            className={`px-3 py-1 font-bold uppercase border cursor-pointer transition-none ${
              filterMode === 'done'
                ? 'border-white bg-white text-black'
                : 'border-white/30 text-white/70 hover:border-white hover:text-white'
            }`}
          >
            [DONE ({metrics.done})]
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search to-dos & notes..."
            className="bg-black border border-white/40 px-2.5 py-1 text-xs text-white placeholder:text-white/40 focus:border-white focus:outline-none flex-1 sm:w-56"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="border border-white/40 px-2 py-1 text-[10px] font-bold uppercase hover:bg-white hover:text-black cursor-pointer"
            >
              [CLEAR]
            </button>
          )}
        </div>
      </div>

      {/* Empty State when 0 total tasks exist */}
      {todos.length === 0 ? (
        <div className="border border-white/30 p-12 text-center bg-black space-y-3">
          <div className="w-3 h-3 bg-white inline-block animate-pulse" />
          <h3 className="text-base font-bold uppercase tracking-wider">TO-DO LIST IS EMPTY</h3>
          <p className="text-xs opacity-60 max-w-md mx-auto">
            Add simple untimed tasks above. Checkboxes track what is undone vs. done without affecting your daily routine timers.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SECTION 1: UNDONE TO-DOS */}
          {showUndoneSection && (
            <section className="border border-white bg-black">
              <div className="bg-white text-black px-4 py-1.5 text-xs font-bold flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-black inline-block" />
                  <span>_UNDONE // ACTIVE TO-DOS</span>
                </div>
                <span className="font-mono">[{undoneList.length} REMAINING]</span>
              </div>

              <div className="p-4 space-y-2.5">
                {undoneList.length === 0 ? (
                  <div className="border border-white/20 p-6 text-center text-xs opacity-60 uppercase">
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
            <section className="border border-white/40 bg-black">
              <div className="bg-white/10 border-b border-white/30 text-white px-4 py-1.5 text-xs font-bold flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-white inline-block" />
                  <span>_DONE // COMPLETED TO-DOS</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono opacity-80">[{doneList.length} COMPLETED]</span>
                  {metrics.done > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearDone(true)}
                      className="border border-white/40 px-2 py-0.5 text-[10px] hover:bg-white hover:text-black uppercase cursor-pointer"
                    >
                      [CLEAR ALL DONE]
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                {doneList.length === 0 ? (
                  <div className="border border-white/20 p-6 text-center text-xs opacity-60 uppercase">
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-white"
          onClick={() => setDeletingTodo(null)}
        >
          <div
            className="w-full max-w-md border-2 border-white bg-black shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/30 pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase">
                <span className="w-2.5 h-2.5 bg-red-500 inline-block animate-pulse" />
                <span>_CONFIRM_TODO_DELETION</span>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTodo(null)}
                className="text-white/60 hover:text-white font-bold text-xs cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="space-y-3 py-1">
              <p className="text-xs text-white">
                Are you sure you want to permanently remove this to-do item?
              </p>
              <div className="p-3 border border-white/40 bg-white/5 font-bold text-sm text-white break-words">
                {deletingTodo.title}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/20">
              <button
                type="button"
                onClick={() => setDeletingTodo(null)}
                className="border border-white/40 px-3 py-1.5 text-xs text-white hover:bg-white hover:text-black cursor-pointer uppercase transition-none"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="border border-red-500 bg-red-600 text-white hover:bg-red-500 px-4 py-1.5 text-xs font-bold uppercase cursor-pointer transition-none shadow-md"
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
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-mono text-white"
          onClick={() => setConfirmClearDone(false)}
        >
          <div
            className="w-full max-w-md border-2 border-white bg-black shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/30 pb-2">
              <div className="flex items-center gap-2 font-bold text-sm uppercase">
                <span className="w-2.5 h-2.5 bg-red-500 inline-block animate-pulse" />
                <span>_CLEAR_COMPLETED_TODOS</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmClearDone(false)}
                className="text-white/60 hover:text-white font-bold text-xs cursor-pointer"
              >
                [X CLOSE]
              </button>
            </div>

            <div className="space-y-2 py-1">
              <p className="text-xs text-white">
                Remove all <strong>{metrics.done}</strong> completed to-do item(s) from the DONE
                list?
              </p>
              <p className="text-[11px] opacity-60">
                Active undone items will remain untouched.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/20">
              <button
                type="button"
                onClick={() => setConfirmClearDone(false)}
                className="border border-white/40 px-3 py-1.5 text-xs text-white hover:bg-white hover:text-black cursor-pointer uppercase transition-none"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={handleConfirmClearDone}
                className="border border-red-500 bg-red-600 text-white hover:bg-red-500 px-4 py-1.5 text-xs font-bold uppercase cursor-pointer transition-none shadow-md"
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
