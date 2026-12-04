import { TodoItem } from '../types';

export const STORAGE_TODOS_KEY = 'routine_tracker_todos_v1';

export function loadTodos(): TodoItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_TODOS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => ({
          id: String(item.id || `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
          title: String(item.title || ''),
          notes: item.notes ? String(item.notes) : '',
          completed: Boolean(item.completed),
          pinned: Boolean(item.pinned),
          createdAt: item.createdAt || new Date().toISOString(),
          completedAt: item.completedAt || undefined,
        }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveTodos(todos: TodoItem[]): void {
  try {
    localStorage.setItem(STORAGE_TODOS_KEY, JSON.stringify(todos));
  } catch {
    // ignore storage errors
  }
}

export function addTodoItem(
  todos: TodoItem[],
  title: string,
  notes?: string,
  pinned: boolean = false
): TodoItem[] {
  const newItem: TodoItem = {
    id: `todo-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title: title.trim(),
    notes: notes?.trim() || '',
    completed: false,
    pinned,
    createdAt: new Date().toISOString(),
  };
  const updated = [newItem, ...todos];
  saveTodos(updated);
  return updated;
}

export function toggleTodoItem(todos: TodoItem[], id: string): TodoItem[] {
  const updated = todos.map((item) => {
    if (item.id !== id) return item;
    const nextCompleted = !item.completed;
    return {
      ...item,
      completed: nextCompleted,
      completedAt: nextCompleted ? new Date().toISOString() : undefined,
    };
  });
  saveTodos(updated);
  return updated;
}

export function updateTodoItem(
  todos: TodoItem[],
  id: string,
  updates: Partial<Pick<TodoItem, 'title' | 'notes' | 'pinned'>>
): TodoItem[] {
  const updated = todos.map((item) =>
    item.id === id
      ? {
          ...item,
          ...updates,
          title: updates.title !== undefined ? updates.title.trim() : item.title,
          notes: updates.notes !== undefined ? updates.notes.trim() : item.notes,
        }
      : item
  );
  saveTodos(updated);
  return updated;
}

export function deleteTodoItem(todos: TodoItem[], id: string): TodoItem[] {
  const updated = todos.filter((item) => item.id !== id);
  saveTodos(updated);
  return updated;
}

export function clearCompletedTodoItems(todos: TodoItem[]): TodoItem[] {
  const updated = todos.filter((item) => !item.completed);
  saveTodos(updated);
  return updated;
}
