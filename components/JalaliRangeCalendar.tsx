'use client';

import React, { useState, useMemo } from 'react';
import {
  addDays,
  addMonths,
  endOfDay,
  endOfMonth,
  format,
  isSameDay,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns-jalali';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatJalaliDate, formatToman } from '../lib/jalali.ts';

export interface JalaliDateRange {
  from: Date;
  to: Date;
  labelFa: string;
}

interface JalaliRangeCalendarProps {
  range: JalaliDateRange;
  onChange: (next: JalaliDateRange) => void;
}

const WEEKDAY_HEADERS_FA = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

/**
 * تبدیل روز هفته جاوااسکریپت (0=یکشنبه..6=شنبه) به ترتیب تقویم ایرانی (0=شنبه..6=جمعه)
 */
function getPersianWeekdayIndex(date: Date): number {
  const jsDay = date.getDay();
  return (jsDay + 1) % 7;
}

export default function JalaliRangeCalendar({
  range,
  onChange,
}: JalaliRangeCalendarProps) {
  const [viewMonth, setViewMonth] = useState<Date>(() =>
    startOfMonth(range.to)
  );
  const [pendingStart, setPendingStart] = useState<Date | null>(null);

  const monthTitleFa = useMemo(() => {
    try {
      return format(viewMonth, 'MMMM yyyy');
    } catch {
      return formatJalaliDate(viewMonth, 'yyyy/MM');
    }
  }, [viewMonth]);

  const calendarCells = useMemo(() => {
    const firstDay = startOfMonth(viewMonth);
    const lastDay = endOfMonth(viewMonth);
    const leadingBlanks = getPersianWeekdayIndex(firstDay);
    const cells: Array<Date | null> = [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push(null);
    }

    let cursor = firstDay;
    while (cursor.getTime() <= lastDay.getTime()) {
      cells.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return cells;
  }, [viewMonth]);

  const handleDayClick = (clickedDate: Date) => {
    const dayStart = startOfDay(clickedDate);
    if (!pendingStart) {
      setPendingStart(dayStart);
      onChange({
        from: dayStart,
        to: endOfDay(clickedDate),
        labelFa: `${formatJalaliDate(dayStart)} تا ${formatJalaliDate(dayStart)}`,
      });
      return;
    }

    const from =
      dayStart.getTime() < pendingStart.getTime() ? dayStart : pendingStart;
    const toDate =
      dayStart.getTime() < pendingStart.getTime() ? pendingStart : dayStart;
    const to = endOfDay(toDate);

    setPendingStart(null);
    onChange({
      from,
      to,
      labelFa: `${formatJalaliDate(from)} تا ${formatJalaliDate(to)}`,
    });
  };

  const applyPreset = (preset: 'TODAY' | 'LAST_7' | 'LAST_30' | 'ALL_YEAR') => {
    const now = new Date();
    setPendingStart(null);
    setViewMonth(startOfMonth(now));
    if (preset === 'TODAY') {
      const from = startOfDay(now);
      const to = endOfDay(now);
      onChange({
        from,
        to,
        labelFa: `امروز (${formatJalaliDate(now)})`,
      });
      return;
    }
    if (preset === 'LAST_7') {
      const from = startOfDay(subDays(now, 6));
      const to = endOfDay(now);
      onChange({
        from,
        to,
        labelFa: `۷ روز اخیر (${formatJalaliDate(from)} تا ${formatJalaliDate(to)})`,
      });
      return;
    }
    if (preset === 'LAST_30') {
      const from = startOfDay(subDays(now, 29));
      const to = endOfDay(now);
      onChange({
        from,
        to,
        labelFa: `۳۰ روز اخیر (${formatJalaliDate(from)} تا ${formatJalaliDate(to)})`,
      });
      return;
    }
    const from = startOfDay(subDays(now, 365));
    const to = endOfDay(now);
    onChange({
      from,
      to,
      labelFa: `کل سال اخیر (${formatJalaliDate(from)} تا ${formatJalaliDate(to)})`,
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
          <Calendar className="w-4 h-4 text-blue-600" />
          <span>تقویم شمسی تعاملی (انتخاب بازه گزارش)</span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          {pendingStart ? 'روز پایان را انتخاب کنید' : 'بازه فعال'}
        </span>
      </div>

      {/* Quick Presets */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => applyPreset('TODAY')}
          className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          امروز
        </button>
        <button
          type="button"
          onClick={() => applyPreset('LAST_7')}
          className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          ۷ روز اخیر
        </button>
        <button
          type="button"
          onClick={() => applyPreset('LAST_30')}
          className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          ۳۰ روز اخیر
        </button>
        <button
          type="button"
          onClick={() => applyPreset('ALL_YEAR')}
          className="px-2 py-1.5 text-[11px] font-medium bg-slate-100 text-slate-800 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap"
        >
          کل دوره
        </button>
      </div>

      {/* Month Navigator */}
      <div className="flex items-center justify-between border-y border-slate-100 py-2">
        <button
          type="button"
          onClick={() => setViewMonth((m) => subMonths(m, 1))}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          aria-label="ماه قبل"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <div className="text-xs font-bold text-slate-900">{monthTitleFa}</div>
        <button
          type="button"
          onClick={() => setViewMonth((m) => addMonths(m, 1))}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          aria-label="ماه بعد"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Weekday Grid */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS_FA.map((dayName) => (
          <div
            key={dayName}
            className="text-[11px] font-semibold text-slate-400 py-1"
          >
            {dayName}
          </div>
        ))}

        {calendarCells.map((cellDate, idx) => {
          if (!cellDate) {
            return <div key={`blank-${idx}`} className="h-8" />;
          }
          const dayNum = Number(format(cellDate, 'd'));
          const isStart = isSameDay(cellDate, range.from);
          const isEnd = isSameDay(cellDate, range.to);
          const isToday = isSameDay(cellDate, range.to);
          const inRange = isWithinInterval(cellDate, {
            start: startOfDay(range.from),
            end: endOfDay(range.to),
          });

          const cellTone =
            isStart || isEnd
              ? 'bg-blue-600 text-white font-bold'
              : inRange
                ? 'bg-blue-50 text-blue-900 font-semibold'
                : 'text-slate-700 hover:bg-slate-100';

          return (
            <button
              key={cellDate.toISOString()}
              type="button"
              onClick={() => handleDayClick(cellDate)}
              className={`h-8 rounded-md text-xs font-mono tabular-nums transition-colors ${cellTone} ${
                isToday && !isStart && !isEnd ? 'ring-1 ring-slate-400' : ''
              }`}
            >
              {formatToman(dayNum)}
            </button>
          );
        })}
      </div>

      {/* Selected Range Readout */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
        <span>بازه انتخابی:</span>
        <span
          className="font-mono font-semibold text-slate-900"
          suppressHydrationWarning
        >
          {formatJalaliDate(range.from)} ← {formatJalaliDate(range.to)}
        </span>
      </div>
    </div>
  );
}
