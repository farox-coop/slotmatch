import { DateTime, Interval } from "luxon";
import type { UtcInterval } from "./types";
import { GRID_STEP_MINUTES, type GridCell } from "./grid";

/** Merge sorted grid cell starts into minimal non-overlapping UTC intervals. */
export function cellStartsToIntervals(
  startUtcList: string[],
  slotMinutes = GRID_STEP_MINUTES,
): UtcInterval[] {
  if (startUtcList.length === 0) return [];
  const unique = Array.from(new Set(startUtcList)).sort();
  const safeSlotMinutes =
    Number.isFinite(slotMinutes) && slotMinutes > 0
      ? Math.max(1, Math.floor(slotMinutes))
      : GRID_STEP_MINUTES;
  const stepMs = safeSlotMinutes * 60_000;
  const out: UtcInterval[] = [];
  let runStart = unique[0];
  let prev = Date.parse(unique[0]);

  for (let i = 1; i < unique.length; i++) {
    const cur = Date.parse(unique[i]);
    if (cur === prev + stepMs) {
      prev = cur;
      continue;
    }
    out.push({
      start: runStart,
      end: new Date(prev + stepMs).toISOString(),
    });
    runStart = unique[i];
    prev = cur;
  }
  out.push({
    start: runStart,
    end: new Date(prev + stepMs).toISOString(),
  });
  return out;
}

export function parseUtcIntervals(raw: unknown): UtcInterval[] {
  if (!Array.isArray(raw)) return [];
  const out: UtcInterval[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      "start" in item &&
      "end" in item &&
      typeof (item as UtcInterval).start === "string" &&
      typeof (item as UtcInterval).end === "string"
    ) {
      out.push({ start: (item as UtcInterval).start, end: (item as UtcInterval).end });
    }
  }
  return out;
}

export function intervalsToLuxon(intervals: UtcInterval[]): Interval[] {
  return intervals
    .map((u) => {
      const start = DateTime.fromISO(u.start, { zone: "utc" });
      const end = DateTime.fromISO(u.end, { zone: "utc" });
      if (!start.isValid || !end.isValid || end <= start) return null;
      return Interval.fromDateTimes(start, end);
    })
    .filter((x): x is Interval => x !== null);
}

/** True if [cellStart, cellEnd) is fully covered by at least one interval. */
export function cellCoveredByIntervals(
  cellStartUtc: string,
  cellEndUtc: string,
  intervals: Interval[],
): boolean {
  const cs = DateTime.fromISO(cellStartUtc, { zone: "utc" });
  const ce = DateTime.fromISO(cellEndUtc, { zone: "utc" });
  if (!cs.isValid || !ce.isValid) return false;
  return intervals.some((iv) => {
    const a = iv.start;
    const b = iv.end;
    if (!a || !b) return false;
    return a <= cs && b >= ce;
  });
}

/** Map stored intervals onto discrete grid cells (for loading a guest response). */
export function intervalsToCellStarts(intervals: UtcInterval[], cells: GridCell[]): string[] {
  const lux = intervalsToLuxon(intervals);
  const out: string[] = [];
  for (const c of cells) {
    if (cellCoveredByIntervals(c.startUtc, c.endUtc, lux)) out.push(c.startUtc);
  }
  return out;
}
