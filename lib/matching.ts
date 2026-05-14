import { DateTime, Interval } from "luxon";
import { GRID_STEP_MINUTES } from "./grid";
import { intervalsToLuxon, parseUtcIntervals } from "./intervals";

/**
 * Intersect availability across all participants (Luxon intervals in UTC).
 */
export function intersectAll(participantIntervals: Interval[][]): Interval[] {
  if (participantIntervals.length === 0) return [];
  let acc = participantIntervals[0];
  for (let i = 1; i < participantIntervals.length; i++) {
    acc = intersectTwo(acc, participantIntervals[i]);
    if (acc.length === 0) return [];
  }
  return acc;
}

function intersectTwo(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const ia of a) {
    for (const ib of b) {
      const x = ia.intersection(ib);
      if (x && x.length("milliseconds") > 0) out.push(x);
    }
  }
  return mergeIntervals(out);
}

function mergeIntervals(intervals: Interval[]): Interval[] {
  const valid = intervals.filter((iv) => iv.isValid && iv.start && iv.end);
  if (valid.length === 0) return [];
  const sorted = [...valid].sort(
    (u, v) => u.start!.toMillis() - v.start!.toMillis(),
  );
  const merged: Interval[] = [];
  let cur = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const n = sorted[i];
    const cs = cur.start!;
    const ce = cur.end!;
    const ns = n.start!;
    const ne = n.end!;
    if (ns <= ce) {
      cur = Interval.fromDateTimes(cs, DateTime.max(ce, ne));
    } else {
      merged.push(cur);
      cur = n;
    }
  }
  merged.push(cur);
  return merged;
}

export type MeetingOption = { start: string; end: string };

/**
 * Within overlap intervals, return every window of exactly `durationMinutes` (or longer slice as start..start+duration).
 * Returns up to `limit` options sorted by start.
 */
export function findMeetingOptions(
  overlap: Interval[],
  durationMinutes: number,
  limit = 20,
  stepMinutes = GRID_STEP_MINUTES,
): MeetingOption[] {
  const durMs = durationMinutes * 60_000;
  const safeStepMinutes =
    Number.isFinite(stepMinutes) && stepMinutes > 0
      ? Math.max(1, Math.floor(stepMinutes))
      : GRID_STEP_MINUTES;
  const options: MeetingOption[] = [];

  for (const iv of overlap) {
    const start = iv.start;
    const endLimit = iv.end;
    if (!start || !endLimit) continue;
    let cursor = start;
    while (cursor.plus({ milliseconds: durMs }) <= endLimit) {
      const slotEnd = cursor.plus({ milliseconds: durMs });
      options.push({
        start: cursor.toUTC().toISO()!,
        end: slotEnd.toUTC().toISO()!,
      });
      cursor = cursor.plus({ minutes: safeStepMinutes });
      if (options.length >= limit) return options;
    }
  }

  return options;
}

export function findBestMeetingTimes(
  participantSlotJson: unknown[],
  durationMinutes: number,
  limit = 20,
  stepMinutes = GRID_STEP_MINUTES,
): MeetingOption[] {
  const allIntervals = participantSlotJson.map((raw) =>
    intervalsToLuxon(parseUtcIntervals(raw)),
  );

  if (allIntervals.length === 0) return [];
  if (allIntervals.some((arr) => arr.length === 0)) return [];

  const overlap = intersectAll(allIntervals);
  return findMeetingOptions(overlap, durationMinutes, limit, stepMinutes);
}
