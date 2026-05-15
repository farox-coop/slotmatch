"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DateTime } from "luxon";
import type { SchedulingMode } from "@prisma/client";
import { createEvent } from "@/app/actions";
import { DateMultiSelectCalendar } from "@/components/DateMultiSelectCalendar";
import { TimezoneCombobox } from "@/components/TimezoneCombobox";
import { WeekdayPicker } from "@/components/WeekdayPicker";
import { ALLOWED_EVENT_DURATIONS_MINUTES } from "@/lib/grid";

const DURATION_LABELS: Record<number, string> = {
  30: "30 min",
  60: "1 hr",
  90: "1 hr 30 min",
  120: "2 hr",
  150: "2 hr 30 min",
  180: "3 hr",
};

function parseTimeToParts(t: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

export function NewEventForm() {
  const router = useRouter();
  const [schedulingMode, setSchedulingMode] = useState<SchedulingMode>("DATE_SPECIFIC");
  const [creatorTz, setCreatorTz] = useState("UTC");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState(60);
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [timeStart, setTimeStart] = useState("09:00");
  const [timeEnd, setTimeEnd] = useState("17:00");
  const [error, setError] = useState<string | null>(null);
  const [calendarHint, setCalendarHint] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let z = "UTC";
    try {
      z = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
    } catch {
      /* ignore */
    }
    setCreatorTz(z);
    const today = DateTime.now().setZone(z).toISODate();
    if (today) setSelectedDays([today]);
  }, []);

  const onTimezoneChange = (z: string) => {
    setCreatorTz(z);
    const today = DateTime.now().setZone(z).toISODate();
    setSelectedDays(today ? [today] : []);
    setCalendarHint(null);
  };

  const tzOffset = DateTime.now().setZone(creatorTz).toFormat("ZZ");
  const isWeekly = schedulingMode === "WEEKLY_TEMPLATE";

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCalendarHint(null);
    setPending(true);
    try {
      const zone = creatorTz.trim();
      const startParts = parseTimeToParts(timeStart);
      const endParts = parseTimeToParts(timeEnd);
      if (!startParts || !endParts) throw new Error("Enter valid start and end times (HH:MM).");

      if (isWeekly) {
        if (selectedWeekdays.length === 0) {
          throw new Error("Choose at least one day of the week.");
        }
        const { slug } = await createEvent({
          title,
          description: description.trim() || null,
          duration,
          creatorTz: zone,
          schedulingMode: "WEEKLY_TEMPLATE",
          weekdays: selectedWeekdays,
          timeStart: startParts,
          timeEnd: endParts,
        });
        router.push(`/e/${slug}`);
        return;
      }

      if (selectedDays.length === 0) {
        throw new Error("Choose at least one date.");
      }

      const utcWindows: { start: string; end: string }[] = [];
      for (const dayKey of [...selectedDays].sort()) {
        const day = DateTime.fromISO(dayKey, { zone });
        if (!day.isValid) throw new Error("Invalid date in selection.");
        const start = day.set({
          hour: startParts.hour,
          minute: startParts.minute,
          second: 0,
          millisecond: 0,
        });
        const end = day.set({
          hour: endParts.hour,
          minute: endParts.minute,
          second: 0,
          millisecond: 0,
        });
        if (end <= start) {
          throw new Error("End time must be after start time on each date.");
        }
        utcWindows.push({
          start: start.toUTC().toISO()!,
          end: end.toUTC().toISO()!,
        });
      }

      const { slug } = await createEvent({
        title,
        description: description.trim() || null,
        duration,
        creatorTz: zone,
        schedulingMode: "DATE_SPECIFIC",
        windows: utcWindows,
      });
      router.push(`/e/${slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-lg space-y-8">
      <div>
        <span className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Scheduling type
        </span>
        <div
          className="inline-flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-600"
          role="radiogroup"
          aria-label="Scheduling type"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!isWeekly}
            onClick={() => setSchedulingMode("DATE_SPECIFIC")}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              !isWeekly
                ? "bg-emerald-600 text-white"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            Specific dates
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={isWeekly}
            onClick={() => setSchedulingMode("WEEKLY_TEMPLATE")}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              isWeekly
                ? "bg-emerald-600 text-white"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            Days of the week (any week)
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Title
        </label>
        <input
          id="title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          placeholder="Name this meetup"
        />
      </div>
      <div>
        <label htmlFor="desc" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Description (optional)
        </label>
        <textarea
          id="desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        />
      </div>
      <div>
        <label htmlFor="dur" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Meeting duration
        </label>
        <select
          id="dur"
          required
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {ALLOWED_EVENT_DURATIONS_MINUTES.map((m) => (
            <option key={m} value={m}>
              {DURATION_LABELS[m]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Your timezone
        </span>
        <TimezoneCombobox value={creatorTz} onChange={onTimezoneChange} />
      </div>

      {isWeekly ? (
        <div>
          <h2 className="mb-1 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            Which days of the week?
          </h2>
          <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
            We&apos;ll find a time that repeats any week; you choose the calendar date later.
          </p>
          <WeekdayPicker value={selectedWeekdays} onChange={setSelectedWeekdays} />
        </div>
      ) : (
        <div>
          <h2 className="mb-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            Which dates should we include?
          </h2>
          <DateMultiSelectCalendar
            key={creatorTz}
            zone={creatorTz}
            value={selectedDays}
            onChange={(keys) => {
              setSelectedDays(keys);
              setCalendarHint(null);
            }}
            onBlocked={(msg) => setCalendarHint(msg)}
          />
          {calendarHint && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">{calendarHint}</p>
          )}
        </div>
      )}

      <div>
        <h2 className="mb-1 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          {isWeekly ? "What hours apply on each day?" : "What hours apply on each date?"}
        </h2>
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          Same start and end time for every {isWeekly ? "day" : "date"} you selected.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="time"
            value={timeStart}
            onChange={(e) => setTimeStart(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            aria-label="Start time"
          />
          <span className="text-sm text-zinc-500 dark:text-zinc-400">to</span>
          <input
            type="time"
            value={timeEnd}
            onChange={(e) => setTimeEnd(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            aria-label="End time"
          />
          <span className="text-xs tabular-nums text-zinc-400 dark:text-zinc-500">{tzOffset}</span>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create event"}
      </button>
    </form>
  );
}
