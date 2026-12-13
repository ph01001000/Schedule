export const STORAGE_USER_NAME_KEY = 'routine_tracker_user_name_v1';
export const DEFAULT_USER_NAME = 'LOCAL_USER';

export function loadUserName(): string {
  try {
    const saved = localStorage.getItem(STORAGE_USER_NAME_KEY);
    if (saved && saved.trim()) {
      return saved.trim().slice(0, 32);
    }
  } catch {
    // ignore storage errors
  }
  return '';
}

export function saveUserName(name: string): string {
  const cleaned = name.trim().slice(0, 32);
  try {
    if (cleaned) {
      localStorage.setItem(STORAGE_USER_NAME_KEY, cleaned);
    } else {
      localStorage.removeItem(STORAGE_USER_NAME_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function getDisplayUserName(name: string): string {
  const cleaned = name.trim();
  return (cleaned || DEFAULT_USER_NAME).toUpperCase();
}
