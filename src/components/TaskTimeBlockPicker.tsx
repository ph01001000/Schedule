import React, { useState, useEffect } from 'react';
import {
  formatDurationHuman,
  parseTimeSlot,
  formatTimeSlot,
  updateStartTime,
  updateEndTime,
  updateEstimateDuration,
} from '../utils/timePickerUtils';

interface TaskTimeBlockPickerProps {
  timeSlot: string;
  durationMinutes: number;
  onChange: (newTimeSlot: string, newDurationMinutes: number) => void;
  className?: string;
}

export function TaskTimeBlockPicker({
  timeSlot,
  durationMinutes,
  onChange,
  className = '',
}: TaskTimeBlockPickerProps) {
  const initial = parseTimeSlot(timeSlot, durationMinutes);
  const [startMinutes, setStartMinutes] = useState<number>(initial.startMinutes);
  const [endMinutes, setEndMinutes] = useState<number>(initial.endMinutes);
  const [currentDuration, setCurrentDuration] = useState<number>(
    durationMinutes > 0 ? durationMinutes : initial.durationMinutes
  );
  const [estimateInputStr, setEstimateInputStr] = useState<string>(() =>
    String(durationMinutes > 0 ? durationMinutes : initial.durationMinutes)
  );

  useEffect(() => {
    const parsed = parseTimeSlot(timeSlot, durationMinutes);
    setStartMinutes(parsed.startMinutes);
    setEndMinutes(parsed.endMinutes);
    const dur = durationMinutes > 0 ? durationMinutes : parsed.durationMinutes;
    setCurrentDuration(dur);
    setEstimateInputStr(String(dur));
  }, [timeSlot, durationMinutes]);

  const emitChange = (newStart: number, newEnd: number, newDur: number) => {
    setStartMinutes(newStart);
    setEndMinutes(newEnd);
    setCurrentDuration(newDur);
    setEstimateInputStr(String(newDur));
    onChange(formatTimeSlot(newStart, newEnd), newDur);
  };

  const startHour = Math.floor(startMinutes / 60);
  const startMin = startMinutes % 60;
  const endHour = Math.floor(endMinutes / 60);
  const endMin = endMinutes % 60;

  const handleStartHourChange = (newH: number) => {
    const safeH = Math.max(0, Math.min(23, isNaN(newH) ? 0 : newH));
    const newStart = safeH * 60 + startMin;
    const updated = updateStartTime(newStart, endMinutes, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleStartMinChange = (newM: number) => {
    const safeM = Math.max(0, Math.min(59, isNaN(newM) ? 0 : newM));
    const newStart = startHour * 60 + safeM;
    const updated = updateStartTime(newStart, endMinutes, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleStartNow = () => {
    const now = new Date();
    const m = Math.round(now.getMinutes() / 5) * 5;
    const newStart = ((now.getHours() * 60 + m) % 1440 + 1440) % 1440;
    const updated = updateStartTime(newStart, endMinutes, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleEndHourChange = (newH: number) => {
    const safeH = Math.max(0, Math.min(23, isNaN(newH) ? 0 : newH));
    const newEnd = safeH * 60 + endMin;
    const updated = updateEndTime(startMinutes, newEnd, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleEndMinChange = (newM: number) => {
    const safeM = Math.max(0, Math.min(59, isNaN(newM) ? 0 : newM));
    const newEnd = endHour * 60 + safeM;
    const updated = updateEndTime(startMinutes, newEnd, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleEndNudge = (deltaMinutes: number) => {
    const newEnd = (endMinutes + deltaMinutes + 1440) % 1440;
    const updated = updateEndTime(startMinutes, newEnd, currentDuration);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const handleEstimateChange = (newMinutes: number) => {
    const safeMins = Math.max(5, Math.min(1440, newMinutes));
    setEstimateInputStr(String(safeMins));
    const updated = updateEstimateDuration(startMinutes, safeMins);
    emitChange(updated.startMinutes, updated.endMinutes, updated.durationMinutes);
  };

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className={`space-y-2 font-mono ${className}`}>
      {/* 24-Hour Start & End Blocks */}
      <div className="grid grid-cols-2 gap-2">
        {/* START TIME (24-HOUR) */}
        <div className="rt-pane p-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              START TIME (24H)
            </span>
            <button
              type="button"
              onClick={handleStartNow}
              className="rt-btn-subtle px-1.5 py-0.5 text-[9px] cursor-pointer uppercase font-bold"
              title="Set to Current Time"
            >
              [NOW]
            </button>
          </div>

          <div className="rt-recess flex items-center justify-center gap-1 py-1.5 px-2">
            <input
              type="number"
              min={0}
              max={23}
              inputMode="numeric"
              value={pad(startHour)}
              onChange={(e) => handleStartHourChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="Start Hour (00-23)"
            />
            <span className="text-lg font-black rt-muted select-none">:</span>
            <input
              type="number"
              min={0}
              max={59}
              step={5}
              inputMode="numeric"
              value={pad(startMin)}
              onChange={(e) => handleStartMinChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="Start Minute (00-59)"
            />
            <span className="text-[10px] rt-muted font-bold ml-1 uppercase">HRS</span>
          </div>
        </div>

        {/* END TIME (24-HOUR) */}
        <div className="rt-pane p-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              END TIME (24H)
            </span>
            <button
              type="button"
              onClick={() => handleEndNudge(30)}
              className="rt-btn-subtle px-1.5 py-0.5 text-[9px] cursor-pointer font-bold"
              title="Add 30m to End Time"
            >
              +30m
            </button>
          </div>

          <div className="rt-recess flex items-center justify-center gap-1 py-1.5 px-2">
            <input
              type="number"
              min={0}
              max={23}
              inputMode="numeric"
              value={pad(endHour)}
              onChange={(e) => handleEndHourChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="End Hour (00-23)"
            />
            <span className="text-lg font-black rt-muted select-none">:</span>
            <input
              type="number"
              min={0}
              max={59}
              step={5}
              inputMode="numeric"
              value={pad(endMin)}
              onChange={(e) => handleEndMinChange(parseInt(e.target.value, 10))}
              onFocus={(e) => e.target.select()}
              className="w-10 bg-transparent text-center text-lg font-black text-[var(--rt-text)] focus:outline-none focus:bg-[var(--rt-accent-dim)] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              title="End Minute (00-59)"
            />
            <span className="text-[10px] rt-muted font-bold ml-1 uppercase">HRS</span>
          </div>
        </div>
      </div>

      {/* COMPACT PLANNED ESTIMATE (DURATION) */}
      <div className="rt-recess p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              ESTIMATE:
            </span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={estimateInputStr}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, '');
                  setEstimateInputStr(raw);
                  if (raw !== '') {
                    const val = parseInt(raw, 10);
                    if (!isNaN(val) && val >= 5 && val <= 1440) {
                      const updated = updateEstimateDuration(startMinutes, val);
                      setStartMinutes(updated.startMinutes);
                      setEndMinutes(updated.endMinutes);
                      setCurrentDuration(updated.durationMinutes);
                      onChange(formatTimeSlot(updated.startMinutes, updated.endMinutes), updated.durationMinutes);
                    }
                  }
                }}
                onBlur={() => {
                  const val = parseInt(estimateInputStr, 10);
                  if (isNaN(val) || val < 5) {
                    handleEstimateChange(5);
                  } else if (val > 1440) {
                    handleEstimateChange(1440);
                  } else {
                    handleEstimateChange(val);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="rt-input w-16 font-mono text-xs font-black px-1.5 py-0.5 text-center"
                title="Type minutes directly (e.g. 120)"
              />
              <span className="text-[10px] rt-muted font-mono font-bold">m</span>
              <span className="text-[10px] rt-muted font-mono">({formatDurationHuman(currentDuration)})</span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleEstimateChange(currentDuration - 15)}
              className="rt-btn-subtle px-1.5 py-0.5 text-[9px] cursor-pointer font-bold"
              title="-15 mins"
            >
              -15m
            </button>
            <button
              type="button"
              onClick={() => handleEstimateChange(currentDuration + 15)}
              className="rt-btn-subtle px-1.5 py-0.5 text-[9px] cursor-pointer font-bold"
              title="+15 mins"
            >
              +15m
            </button>
          </div>
        </div>

        {/* Quick presets row */}
        <div className="flex flex-wrap items-center gap-1">
          {[
            { label: '25m', val: 25 },
            { label: '30m', val: 30 },
            { label: '45m', val: 45 },
            { label: '60m', val: 60 },
            { label: '90m', val: 90 },
            { label: '120m', val: 120 },
            { label: '180m', val: 180 },
          ].map((item) => {
            const isSelected = currentDuration === item.val;
            return (
              <button
                key={item.val}
                type="button"
                onClick={() => handleEstimateChange(item.val)}
                className={`px-1.5 py-0.5 text-[9px] transition-none cursor-pointer uppercase font-bold ${
                  isSelected ? 'rt-nav-tab-active' : 'rt-nav-tab'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
