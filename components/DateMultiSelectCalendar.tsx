"use client";

import { useMemo, useState } from "react";
import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MAX_GRID_RANGE_DAYS } from "@/lib/grid";

const MAX_SELECTED_DAYS = MAX_GRID_RANGE_DAYS;

export type DateMultiSelectCalendarProps = {
  zone: string;
  /** Calendar date keys `yyyy-MM-dd` in `zone`. */
  value: string[];
  onChange: (keys: string[]) => void;
  onBlocked?: (message: string) => void;
};

function sortKeys(keys: string[]): string[] {
  return [...keys].sort();
}

function spanTooWide(sortedKeys: string[], zone: string): boolean {
  if (sortedKeys.length < 2) return false;
  const first = DateTime.fromISO(sortedKeys[0], { zone }).startOf("day");
  const last = DateTime.fromISO(sortedKeys[sortedKeys.length - 1], { zone }).startOf("day");
  if (!first.isValid || !last.isValid) return true;
  const days = last.diff(first, "days").days;
  return days >= MAX_GRID_RANGE_DAYS;
}

export function DateMultiSelectCalendar({
  zone,
  value,
  onChange,
  onBlocked,
}: DateMultiSelectCalendarProps) {
  const now = useMemo(() => DateTime.now().setZone(zone), [zone]);
  const [cursor, setCursor] = useState(() => now.startOf("month"));

  const monthLabel = cursor.setZone(zone).toFormat("LLLL yyyy");

  const weeks = useMemo(() => {
    const first = cursor.setZone(zone).startOf("month");
    const startOffset = first.weekday === 7 ? 0 : first.weekday;
    const gridStart = first.minus({ days: startOffset });
    const rows: { date: DateTime; inMonth: boolean }[][] = [];
    let d = gridStart;
    for (let r = 0; r < 6; r++) {
      const row: { date: DateTime; inMonth: boolean }[] = [];
      for (let c = 0; c < 7; c++) {
        row.push({
          date: d,
          inMonth: d.month === first.month && d.year === first.year,
        });
        d = d.plus({ days: 1 });
      }
      rows.push(row);
    }
    return rows;
  }, [cursor, zone]);

  const toggle = (isoDate: string) => {
    const set = new Set(value);
    if (set.has(isoDate)) {
      set.delete(isoDate);
      onChange(sortKeys([...set]));
      return;
    }
    if (value.length >= MAX_SELECTED_DAYS) {
      onBlocked?.(`You can select at most ${MAX_SELECTED_DAYS} days.`);
      return;
    }
    const next = sortKeys([...value, isoDate]);
    if (spanTooWide(next, zone)) {
      onBlocked?.(
        `Selected dates cannot span more than ${MAX_GRID_RANGE_DAYS} calendar days (first to last).`,
      );
      return;
    }
    onChange(next);
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setCursor((c) => c.minus({ months: 1 }))}
          className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span className="text-sm font-semibold capitalize text-zinc-800 dark:text-zinc-100">
          {monthLabel}
        </span>
        <button
          type="button"
          onClick={() => setCursor((c) => c.plus({ months: 1 }))}
          className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          aria-label="Next month"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="mt-1 space-y-1">
        {weeks.map((row, ri) => (
          <div key={ri} className="grid grid-cols-7 gap-1">
            {row.map(({ date, inMonth }, ci) => {
              const key = date.toISODate();
              if (!key) return <div key={`${ri}-${ci}`} className="min-h-[3rem]" />;
              const selected = value.includes(key);
              const isToday = key === now.toISODate();
              const showMonthChip = date.day === 1;
              return (
                <div key={key} className="flex min-h-[3rem] flex-col items-center justify-start pt-0.5">
                  {showMonthChip ? (
                    <span className="mb-0.5 text-[9px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                      {date.setZone(zone).toFormat("LLL")}
                    </span>
                  ) : (
                    <span className="mb-0.5 h-3" aria-hidden />
                  )}
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-medium transition-colors ${
                      selected
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : inMonth
                          ? "text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
                          : "text-zinc-400 hover:bg-zinc-50 dark:text-zinc-500 dark:hover:bg-zinc-800/50"
                    } ${isToday && !selected ? "ring-2 ring-emerald-400 ring-offset-1 dark:ring-offset-zinc-900" : ""}`}
                  >
                    {date.day}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
