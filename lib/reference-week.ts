import { DateTime } from "luxon";

/** Fixed Monday used only to anchor weekday windows (not shown to users). */
export const REFERENCE_MONDAY_ISO = "2024-01-01";

export type TimeParts = { hour: number; minute: number };

export type UtcWindow = { start: string; end: string };

/**
 * Map Luxon weekday (1=Mon … 7=Sun) to the calendar date on the reference week.
 */
export function referenceDateForWeekday(weekday: number): string {
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
    throw new Error("Weekday must be 1–7 (Mon–Sun).");
  }
  const monday = DateTime.fromISO(REFERENCE_MONDAY_ISO, { zone: "utc" });
  return monday.plus({ days: weekday - 1 }).toISODate()!;
}

/**
 * Build UTC ISO windows for selected weekdays at the same local time range in `zone`.
 */
export function weekdayWindowsToUtc(
  zone: string,
  weekdays: number[],
  startParts: TimeParts,
  endParts: TimeParts,
): UtcWindow[] {
  const unique = [...new Set(weekdays)].sort((a, b) => a - b);
  const windows: UtcWindow[] = [];

  for (const weekday of unique) {
    if (weekday < 1 || weekday > 7) {
      throw new Error("Weekday must be 1–7 (Mon–Sun).");
    }
    const dayKey = referenceDateForWeekday(weekday);
    const day = DateTime.fromISO(dayKey, { zone });
    if (!day.isValid) throw new Error("Invalid reference date.");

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
      throw new Error("End time must be after start time on each day.");
    }
    windows.push({
      start: start.toUTC().toISO()!,
      end: end.toUTC().toISO()!,
    });
  }

  return windows;
}
