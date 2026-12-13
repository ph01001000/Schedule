import React from 'react';
import { parseSingleNoticeTime, minutesTo12HourString } from '../utils/timePickerUtils';

interface NoticeTimePickerProps {
  time: string;
  onChange: (formattedTime: string) => void;
}

export function NoticeTimePicker({ time, onChange }: NoticeTimePickerProps) {
  const { hour, minute, formatted } = parseSingleNoticeTime(time);

  const pad = (n: number) => String(n).padStart(2, '0');

  const updateTime = (newH: number, newM: number) => {
    const safeH = Math.max(0, Math.min(23, isNaN(newH) ? 0 : newH));
    const safeM = Math.max(0, Math.min(59, isNaN(newM) ? 0 : newM));
    onChange(`${pad(safeH)}:${pad(safeM)}`);
  };

  const handleHourChange = (newH: number) => {
    updateTime(newH, minute);
  };

  const handleMinuteChange = (newM: number) => {
    updateTime(hour, newM);
  };

  const handleNow = () => {
    const now = new Date();
    const m = Math.round(now.getMinutes() / 5) * 5;
    const roundedM = m >= 60 ? 55 : m;
    updateTime(now.getHours(), roundedM);
  };

  const handleNudge = (deltaMinutes: number) => {
    const currentMins = hour * 60 + minute;
    const newMins = (currentMins + deltaMinutes + 1440) % 1440;
    const newH = Math.floor(newMins / 60);
    const newM = newMins % 60;
    updateTime(newH, newM);
  };

  const totalMinutes = hour * 60 + minute;
  const ampmDisplay = minutesTo12HourString(totalMinutes);

  return (
    <div className="rt-pane p-3 space-y-2 font-mono text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[10px] font-bold uppercase tracking-wider rt-muted">
          MILESTONE / NOTICE TIME (24-HOUR):
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleNow}
            className="rt-btn-subtle px-2 py-0.5 text-[9px] font-bold uppercase cursor-pointer"
            title="Set to Current Time"
          >
            [NOW]
          </button>
          <button
            type="button"
            onClick={() => handleNudge(-60)}
            className="rt-btn-subtle px-1.5 py-0.5 text-[9px] font-bold cursor-pointer"
            title="Minus 1 Hour"
          >
            -1h
          </button>
          <button
            type="button"
            onClick={() => handleNudge(60)}
            className="rt-btn-subtle px-1.5 py-0.5 text-[9px] font-bold cursor-pointer"
            title="Plus 1 Hour"
          >
            +1h
          </button>
          <button
            type="button"
            onClick={() => handleNudge(-15)}
            className="rt-btn-subtle px-1.5 py-0.5 text-[9px] font-bold cursor-pointer"
            title="Minus 15 Minutes"
          >
            -15m
          </button>
          <button
            type="button"
            onClick={() => handleNudge(15)}
            className="rt-btn-subtle px-1.5 py-0.5 text-[9px] font-bold cursor-pointer"
            title="Plus 15 Minutes"
          >
            +15m
          </button>
        </div>
      </div>

      <div className="rt-recess flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5">
        {/* Interactive Hour : Minute block */}
        <div className="flex items-center gap-2">
          <div className="rt-input flex items-center px-2 py-1">
            <input
              type="number"
              min={0}
              max={23}
              inputMode="numeric"
              value={pad(hour)}
              onChange={(e) => handleHourChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="Start Hour (00-23)"
            />
            <span className="text-lg font-black rt-muted select-none px-1">:</span>
            <input
              type="number"
              min={0}
              max={59}
              step={5}
              inputMode="numeric"
              value={pad(minute)}
              onChange={(e) => handleMinuteChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="Start Minute (00-59)"
            />
          </div>

          <div className="text-[11px] font-bold">
            <span className="font-mono">{formatted}</span>{' '}
            <span className="text-[10px] rt-muted">({ampmDisplay})</span>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[9px] rt-muted uppercase mr-1">PRESETS:</span>
          {['09:00', '12:00', '14:00', '17:00', '20:00'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              className={`px-1.5 py-0.5 text-[10px] font-bold transition-none cursor-pointer ${
                formatted === preset ? 'rt-nav-tab-active' : 'rt-nav-tab'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
