# Routine Tracker

A local-first daily routine planner, time tracker, to-do list, and habit tracker. No accounts, no tracking, no clutter.

## Views

Switch tabs with keys `1`–`5`:

1. **Timeline Tracker (`1`)** — Daily time-blocked schedule, live stopwatch, Pomodoro timer, quick `+15m`/`-15m` logging, task parking, and an all-day scratchpad for notes and quick checks.
2. **To-Do List (`2`)** — Untimed checklist with Undone and Done sections, pinning, optional notes, search, and bulk clear. Kept completely separate from routine timers and metrics.
3. **Hierarchy Metrics (`3`)** — Drill down through `Months → Weeks → Days → Tasks` and edit logged time on any past day.
4. **Task Time Audit (`4`)** — Lifetime hours logged per task, filterable by category and sortable by time, sessions, or name.
5. **Habit Streaks (`5`)** — Daily habit check-ins with streak tracking and expandable 7-day / 30-day history.

## Features

- **Recurring & One-Time Tasks:** Schedule tasks across specific weekdays or pin one-time tasks to a single date.
- **Park Without Deleting:** Deschedule a task for today or across the week and restore it later.
- **Bulk Ingest (`B`):** Paste a multi-line schedule to add tasks in one go.
- **3 Themes (`M`):** Switch with `M`, the header button, or `Settings → System`:
  - **Obsidian Jewel** *(default)* — pitch black with deep crimson, emerald, and amber accents
  - **Crimson Terminal** — dark graphite with bright crimson and neon green accents
  - **Classic Monochrome** — pure black and white
- **Customizable:** Rebind keyboard shortcuts, manage categories, upload custom timer sounds, and apply routine templates in **Settings (`S`)**.
- **Backups & Sync:** All data lives in `localStorage`. Export/import full JSON backups anytime or link a personal Google Drive webhook to sync across devices.

## Keyboard Shortcuts

All shortcuts can be customized in **Settings (`S`) → System**.

| Key | Action |
| --- | --- |
| `1` – `5` | Switch views (Tracker, To-Do, Hierarchy, Audit, Habits) |
| `[` / `]` | Previous / Next day |
| `T` | Jump to today |
| `Space` | Start / Stop live stopwatch |
| `P` / `R` | Start–Pause / Reset Pomodoro |
| `X` | Toggle completion on active task |
| `L` / `J` | Log `+15m` / `-15m` on active task |
| `N` / `B` | New task / Bulk ingest |
| `/` | Filter tasks |
| `S` / `U` / `K` / `M` | Settings / Cloud Sync / Shortcuts list / Cycle theme |
| `Esc` | Close modal or clear focus |

## Google Drive Sync (Optional)

Sync across desktop and phone using your own Google Drive via Google Apps Script.

1. Open [script.google.com](https://script.google.com), create a new project, and paste:

```javascript
function doGet(e) {
  var code = (e && e.parameter && e.parameter.code) ? e.parameter.code : 'DEFAULT';
  var data = PropertiesService.getUserProperties().getProperty('vault_' + code);
  return ContentService.createTextOutput(data || '{}')
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var code = (e && e.parameter && e.parameter.code) ? e.parameter.code : 'DEFAULT';
  PropertiesService.getUserProperties().setProperty('vault_' + code, e.postData.contents);
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', code: code }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

2. Click **Deploy → New deployment → Web app**, set **Execute as: Me** and **Who has access: Anyone**, then copy the Web App URL.
3. In the app, click **SYNC (`U`)**, paste the URL, and use the same 6-character Sync Code on each device to push/pull snapshots.

## Run Locally

Requires Node.js 18+.

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # type-check
npm run build    # production build
```

Can also be installed as a standalone offline PWA via your browser's **Install** or **Add to Home Screen** option.
