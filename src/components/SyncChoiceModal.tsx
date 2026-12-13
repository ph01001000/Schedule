import React, { useState } from 'react';
import {
  getVaultScriptUrl,
  setVaultScriptUrl,
  isVaultConfigured,
} from '../services/driveVaultService';
import { getCustomShortcuts, isMatchingKey } from '../data/shortcutStore';

interface SyncChoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  syncCode: string;
  onSetSyncCode: (newCode: string) => void;
  onFetchFromCloud: () => Promise<void>;
  onUploadToCloud: () => Promise<void>;
  isBusy: boolean;
  lastSyncTime?: string | null;
}

export function SyncChoiceModal({
  isOpen,
  onClose,
  syncCode,
  onSetSyncCode,
  onFetchFromCloud,
  onUploadToCloud,
  isBusy,
  lastSyncTime,
}: SyncChoiceModalProps) {
  const [isEditingCode, setIsEditingCode] = useState<boolean>(false);
  const [codeInput, setCodeInput] = useState<string>(syncCode);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Webhook URL state (stored permanently in localStorage on this device)
  const [currentUrl, setCurrentUrl] = useState<string>(() => getVaultScriptUrl());
  const [isEditingUrl, setIsEditingUrl] = useState<boolean>(() => !getVaultScriptUrl());
  const [urlInput, setUrlInput] = useState<string>(() => getVaultScriptUrl());

  // Keydown listener to close Sync Menu on ESC or U
  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if (e.key === 'Escape') {
        if (isInput) {
          target?.blur();
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }

      const shortcuts = getCustomShortcuts();
      if (isMatchingKey(e.key, shortcuts.open_sync)) {
        if (!isInput) {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          return;
        }
      }

      if (isInput) {
        return;
      }

      e.stopPropagation();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(syncCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleSaveCustomCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (clean) {
      onSetSyncCode(clean);
      setIsEditingCode(false);
      setFeedback(`[SYNC CODE UPDATED TO: ${clean}]`);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = urlInput.trim();
    if (!clean) {
      setFeedback('PLEASE ENTER A VALID URL.');
      return;
    }
    setVaultScriptUrl(clean);
    setCurrentUrl(clean);
    setIsEditingUrl(false);
    setFeedback('[✓ GOOGLE DRIVE WEBHOOK SAVED ON THIS DEVICE]');
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleClearUrl = () => {
    if (window.confirm('REMOVE THE STORED GOOGLE DRIVE WEBHOOK URL FROM THIS DEVICE?')) {
      setVaultScriptUrl('');
      setCurrentUrl('');
      setUrlInput('');
      setIsEditingUrl(true);
      setFeedback('[WEBHOOK URL REMOVED FROM THIS DEVICE]');
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleFetchClick = async () => {
    if (!currentUrl.trim()) {
      setIsEditingUrl(true);
      setFeedback('SETUP REQUIRED: PLEASE PASTE AND SAVE YOUR GOOGLE DRIVE WEBHOOK URL FIRST.');
      return;
    }

    const confirmFetch = window.confirm(
      `[CONFIRM FETCH FROM CLOUD]\n\nDo you wish to FETCH data from Google Drive (Sync Code: ${syncCode})?\n\nThis will download the cloud version and update this device's schedule and checkmarks.\n(A local safety backup will be saved in your archive first).`
    );
    if (!confirmFetch) return;

    try {
      await onFetchFromCloud();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Fetch failed.';
      setFeedback(`FETCH FAILED: ${msg}`);
    }
  };

  const handleUploadClick = async () => {
    if (!currentUrl.trim()) {
      setIsEditingUrl(true);
      setFeedback('SETUP REQUIRED: PLEASE PASTE AND SAVE YOUR GOOGLE DRIVE WEBHOOK URL FIRST.');
      return;
    }

    const confirmUpload = window.confirm(
      `[CONFIRM UPLOAD TO CLOUD]\n\nDo you wish to UPLOAD this device's data to Google Drive (Sync Code: ${syncCode})?\n\nThis will overwrite the cloud backup with your latest local schedule and checkmarks.`
    );
    if (!confirmUpload) return;

    try {
      await onUploadToCloud();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setFeedback(`UPLOAD FAILED: ${msg}`);
    }
  };

  const hasConfiguredUrl = !!currentUrl.trim();

  return (
    <div
      id="sync-choice-modal"
      className="fixed inset-0 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-mono text-[var(--rt-text)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rt-modal max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="rt-sec-head px-5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rt-sec-dot" />
            <h2 className="text-xs md:text-sm font-bold uppercase tracking-wider">
              GOOGLE_DRIVE_SYNC_DISPATCH
            </h2>
          </div>
          <button
            onClick={onClose}
            disabled={isBusy}
            className="rt-btn-subtle text-[10px] px-2 py-0.5 font-bold cursor-pointer disabled:opacity-50"
          >
            [ESC]
          </button>
        </div>

        <div className="p-5 md:p-6 space-y-4">
          {/* Feedback Alert */}
          {feedback && (
            <div className="rt-toast p-2 text-xs font-bold text-center">
              {feedback}
            </div>
          )}

          {/* Webhook URL Configuration Card */}
          <div className="rt-recess p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`inline-block w-2 h-2 ${hasConfiguredUrl ? 'bg-[var(--rt-active)]' : 'border border-[var(--rt-accent)] animate-pulse'}`} />
                <span className={`text-[10px] font-bold uppercase tracking-wider ${hasConfiguredUrl ? 'rt-text-active' : 'rt-text-accent'}`}>
                  {hasConfiguredUrl ? 'GOOGLE DRIVE WEBHOOK: CONNECTED' : 'DRIVE WEBHOOK: SETUP REQUIRED (PASTE ONCE)'}
                </span>
              </div>
              {hasConfiguredUrl && (
                <button
                  type="button"
                  onClick={() => setIsEditingUrl(!isEditingUrl)}
                  className="text-[10px] rt-muted hover:text-[var(--rt-text)] underline uppercase cursor-pointer"
                >
                  {isEditingUrl ? '[HIDE CONFIG]' : '[CHANGE LINK]'}
                </button>
              )}
            </div>

            {isEditingUrl ? (
              <form onSubmit={handleSaveUrl} className="space-y-2 pt-1">
                <div className="text-[10px] rt-prose leading-relaxed">
                  Paste your Google Apps Script Webhook URL below. It will be saved permanently on this device:
                </div>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rt-input px-2.5 py-1.5 text-xs font-mono"
                  autoFocus={!hasConfiguredUrl}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!urlInput.trim()}
                    className="flex-1 rt-btn-primary py-1.5 px-3 text-xs font-bold uppercase cursor-pointer disabled:opacity-50"
                  >
                    [SAVE &amp; ACTIVATE ON THIS DEVICE]
                  </button>
                  {hasConfiguredUrl && (
                    <button
                      type="button"
                      onClick={handleClearUrl}
                      className="rt-btn-accent px-2 py-1.5 text-[10px] font-bold uppercase cursor-pointer"
                    >
                      [REMOVE]
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="text-[10px] rt-muted font-mono truncate">
                {currentUrl.slice(0, 48)}...
              </div>
            )}
          </div>

          {/* Sync Code Bar */}
          <div className="rt-recess p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[10px] rt-muted uppercase font-bold tracking-widest">
                ACTIVE SYNC CODE:
              </div>
              {!isEditingCode ? (
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-lg font-bold tracking-widest text-[var(--rt-text)]">
                    {syncCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="text-[10px] rt-btn-subtle px-1.5 py-0.5 uppercase cursor-pointer"
                  >
                    {copied ? '[COPIED!]' : '[COPY]'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeInput(syncCode);
                      setIsEditingCode(true);
                    }}
                    className="text-[10px] rt-muted hover:text-[var(--rt-text)] underline uppercase cursor-pointer"
                  >
                    change code
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSaveCustomCode} className="flex items-center gap-2 mt-1">
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="ROUT-XXXX"
                    className="rt-input px-2 py-0.5 text-xs uppercase font-bold w-28"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="rt-btn-primary px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
                  >
                    SAVE
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingCode(false)}
                    className="text-[10px] rt-muted hover:text-[var(--rt-text)] uppercase cursor-pointer"
                  >
                    CANCEL
                  </button>
                </form>
              )}
            </div>

            {lastSyncTime && (
              <div className="text-[10px] rt-muted font-mono sm:text-right">
                LAST SYNC: {new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            )}
          </div>

          {/* 2 Primary Choices */}
          <div className="space-y-3 pt-1">
            {/* Option 1: FETCH FROM CLOUD */}
            <button
              onClick={handleFetchClick}
              disabled={isBusy}
              className={`w-full rt-card-active p-4 text-left cursor-pointer disabled:opacity-50 group flex items-start gap-3 ${
                hasConfiguredUrl ? '' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <span className="text-xl font-bold rt-text-active leading-none mt-0.5">
                ⬇
              </span>
              <div className="flex-1 space-y-1">
                <div className="text-xs md:text-sm font-bold uppercase tracking-wider flex items-center justify-between text-[var(--rt-text)]">
                  <span>[FETCH FROM CLOUD] (PULL)</span>
                  <span className="text-[10px] rt-btn-active px-1.5 py-0.5 font-bold">
                    OPENING APP
                  </span>
                </div>
                <p className="text-[11px] rt-prose leading-relaxed">
                  Download the latest routine, checkmarks, and time logs from Google Drive onto this device.
                </p>
                <div className="text-[10px] rt-muted uppercase tracking-wide">
                  → Use when you first open this device to get changes made on your other device.
                </div>
              </div>
            </button>

            {/* Option 2: UPLOAD TO CLOUD */}
            <button
              onClick={handleUploadClick}
              disabled={isBusy}
              className={`w-full rt-card-accent p-4 text-left cursor-pointer disabled:opacity-50 group flex items-start gap-3 ${
                hasConfiguredUrl ? '' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <span className="text-xl font-bold rt-text-accent leading-none mt-0.5">
                ⬆
              </span>
              <div className="flex-1 space-y-1">
                <div className="text-xs md:text-sm font-bold uppercase tracking-wider flex items-center justify-between text-[var(--rt-text)]">
                  <span>[UPLOAD TO CLOUD] (PUSH)</span>
                  <span className="text-[10px] rt-btn-primary px-1.5 py-0.5 font-bold">
                    DONE EDITING
                  </span>
                </div>
                <p className="text-[11px] rt-prose leading-relaxed">
                  Upload your current routine, checkmarks, and time logs from this device to Google Drive.
                </p>
                <div className="text-[10px] rt-muted uppercase tracking-wide">
                  → Use when you finish making changes on this device to update the cloud.
                </div>
              </div>
            </button>
          </div>

          {/* Footer info */}
          <div className="pt-2 border-t border-[var(--rt-border)] flex items-center justify-between text-[10px] rt-muted">
            <span>Both actions ask for confirmation before modifying anything.</span>
            <button
              onClick={onClose}
              disabled={isBusy}
              className="underline uppercase cursor-pointer hover:text-[var(--rt-text)]"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
