import { DateTime } from "luxon";

/** Grid is always 30-minute cells (e.g. 9:00, 9:30). Meeting length is separate. */
export const GRID_STEP_MINUTES = 30;
export const MAX_GRID_RANGE_DAYS = 14;

/** Allowed meeting lengths when creating an event (minutes). */
export const ALLOWED_EVENT_DURATIONS_MINUTES = [30, 60, 90, 120, 150, 180] as const;

export function isAllowedEventDuration(minutes: number): boolean {
  return (ALLOWED_EVENT_DURATIONS_MINUTES as readonly number[]).includes(minutes);
}

/** How many 30-minute grid cells a meeting of `eventDurationMinutes` covers. */
export function blockHalfHourSteps(eventDurationMinutes: number): number {
  if (!Number.isFinite(eventDurationMinutes) || eventDurationMinutes <= 0) return 1;
  const n = Math.round(eventDurationMinutes / GRID_STEP_MINUTES);
  return Math.max(1, n);
}

/**
 * Half-hour grid cells starting at `anchorStartUtc` for `steps` consecutive steps.
 * `full` is set only when every step exists on the grid; otherwise `full` is null and `partial`
 * lists cells found before the first gap (for edge-aware removal).
 */
export function cellStartsInAnchoredBlock(
  anchorStartUtc: string,
  cells: GridCell[],
  steps: number,
): { full: string[] | null; partial: string[] } {
  if (steps < 1) return { full: null, partial: [] };
  const stepMs = GRID_STEP_MINUTES * 60_000;
  const byMs = new Map<number, string>();
  for (const c of cells) {
    byMs.set(Date.parse(c.startUtc), c.startUtc);
  }
  const anchorMs = Date.parse(anchorStartUtc);
  if (!Number.isFinite(anchorMs)) return { full: null, partial: [] };

  const partial: string[] = [];
  for (let i = 0; i < steps; i++) {
    const ms = anchorMs + i * stepMs;
    const start = byMs.get(ms);
    if (start === undefined) {
      return { full: null, partial };
    }
    partial.push(start);
  }
  return { full: partial, partial };
}

export type GridCell = {
  startUtc: string;
  endUtc: string;
};

/** Organizer slot bounds as epoch ms (UTC). */
export type OrganizerBounds = { startMs: number; endMs: number };

function toMs(d: Date): number {
  return d.getTime();
}

function normalizeSlotMinutes(slotMinutes: number): number {
  if (!Number.isFinite(slotMinutes) || slotMinutes <= 0) return GRID_STEP_MINUTES;
  return Math.max(1, Math.floor(slotMinutes));
}

function inferSlotMinutes(cells: GridCell[]): number {
  const first = cells[0];
  if (!first) return GRID_STEP_MINUTES;
  const ms = Date.parse(first.endUtc) - Date.parse(first.startUtc);
  if (!Number.isFinite(ms) || ms <= 0) return GRID_STEP_MINUTES;
  return Math.max(1, Math.round(ms / 60_000));
}

/** Discrete cells fully contained in at least one organizer window. */
export function buildGridCells(
  organizerSlots: { startTime: Date; endTime: Date }[],
  slotMinutes = GRID_STEP_MINUTES,
): GridCell[] {
  if (organizerSlots.length === 0) return [];
  const stepMinutes = normalizeSlotMinutes(slotMinutes);

  const bounds: OrganizerBounds[] = organizerSlots.map((s) => ({
    startMs: toMs(s.startTime),
    endMs: toMs(s.endTime),
  }));

  const minTs = Math.min(...bounds.map((b) => b.startMs));
  const maxTs = Math.max(...bounds.map((b) => b.endMs));
  const capEnd = Math.min(maxTs, minTs + MAX_GRID_RANGE_DAYS * 86_400_000);

  const cells: GridCell[] = [];

  const stepMs = stepMinutes * 60_000;
  for (let t = minTs; t < capEnd; t += stepMs) {
    const cellEnd = t + stepMs;
    const fullyInside = bounds.some((b) => t >= b.startMs && cellEnd <= b.endMs);
    if (fullyInside) {
      cells.push({
        startUtc: new Date(t).toISOString(),
        endUtc: new Date(cellEnd).toISOString(),
      });
    }
  }

  return cells;
}

export type DayColumn = {
  dayKey: string;
  dayLabel: string;
  cells: GridCell[];
};

/** Group cells into day columns for the viewer's timezone. */
export function groupCellsByDay(cells: GridCell[], zone: string): DayColumn[] {
  const byDay = new Map<string, GridCell[]>();
  for (const c of cells) {
    const key = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(zone).toISODate();
    if (!key) continue;
    const list = byDay.get(key) ?? [];
    list.push(c);
    byDay.set(key, list);
  }
  const keys = Array.from(byDay.keys()).sort();
  return keys.map((dayKey) => {
    const list = byDay.get(dayKey) ?? [];
    list.sort((a, b) => a.startUtc.localeCompare(b.startUtc));
    const label = DateTime.fromISO(dayKey, { zone }).toFormat("ccc LLL d");
    return { dayKey, dayLabel: label, cells: list };
  });
}

export function timeLabelInZone(isoUtc: string, zone: string): string {
  return DateTime.fromISO(isoUtc, { zone: "utc" }).setZone(zone).toFormat("HH:mm");
}

function floorToStepMinutes(minutes: number, step: number): number {
  return Math.floor(minutes / step) * step;
}

function lastSlotStartMinuteBeforeEnd(endMinute: number, step: number): number {
  const ceilBlock = Math.ceil(endMinute / step) * step;
  return ceilBlock - step;
}

export type MatrixRow = {
  minuteOfDay: number;
  /** e.g. "9 AM" on the hour row; empty on :30 rows */
  labelPrimary: string;
  /** e.g. "30" for the bottom half of an hour */
  labelSecondary: string;
  /** dayKey (yyyy-MM-dd) -> cell startUtc if selectable, else null */
  slotStartsByDay: Map<string, string | null>;
};

export type AvailabilityMatrix = {
  monthHeading: string;
  dayColumns: { dayKey: string; dayLabel: string }[];
  rows: MatrixRow[];
};

/**
 * LettuceMeet-style matrix: shared local time rows, one column per calendar day in `zone`.
 */
export function buildAvailabilityMatrix(cells: GridCell[], zone: string): AvailabilityMatrix {
  const stepMinutes = inferSlotMinutes(cells);
  const dayColumns = groupCellsByDay(cells, zone).map(({ dayKey }) => ({
    dayKey,
    dayLabel: DateTime.fromISO(dayKey, { zone }).toFormat("ccc d").toUpperCase(),
  }));

  if (dayColumns.length === 0 || cells.length === 0) {
    return { monthHeading: "", dayColumns, rows: [] };
  }

  const msToStartUtc = new Map<number, string>();
  for (const c of cells) {
    const ms = DateTime.fromISO(c.startUtc, { zone: "utc" }).toMillis();
    if (!msToStartUtc.has(ms)) msToStartUtc.set(ms, c.startUtc);
  }

  let globalMinM = 24 * 60;
  let globalMaxLastStart = -1;

  for (const c of cells) {
    const ls = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(zone);
    const le = DateTime.fromISO(c.endUtc, { zone: "utc" }).setZone(zone);
    if (!ls.isValid || !le.isValid) continue;
    const startMin = ls.hour * 60 + ls.minute;
    const endMin = le.hour * 60 + le.minute;
    globalMinM = Math.min(globalMinM, floorToStepMinutes(startMin, stepMinutes));
    globalMaxLastStart = Math.max(
      globalMaxLastStart,
      lastSlotStartMinuteBeforeEnd(endMin, stepMinutes),
    );
  }

  if (globalMinM > globalMaxLastStart) {
    return { monthHeading: "", dayColumns, rows: [] };
  }

  const firstDay = DateTime.fromISO(dayColumns[0].dayKey, { zone });
  const monthHeading = firstDay.isValid ? firstDay.toFormat("LLL yyyy") : "";

  const rows: MatrixRow[] = [];
  for (let m = globalMinM; m <= globalMaxLastStart; m += stepMinutes) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    const isHourStart = min === 0;
    const t = DateTime.fromObject({ hour: h, minute: min }, { zone });
    const labelPrimary = isHourStart ? t.toFormat("h a") : "";
    const labelSecondary = isHourStart ? "" : t.toFormat(":mm");

    const slotStartsByDay = new Map<string, string | null>();
    for (const { dayKey } of dayColumns) {
      const dt = DateTime.fromISO(dayKey, { zone }).set({
        hour: h,
        minute: min,
        second: 0,
        millisecond: 0,
      });
      if (!dt.isValid) {
        slotStartsByDay.set(dayKey, null);
        continue;
      }
      const ms = dt.toUTC().toMillis();
      slotStartsByDay.set(dayKey, msToStartUtc.get(ms) ?? null);
    }
    rows.push({ minuteOfDay: m, labelPrimary, labelSecondary, slotStartsByDay });
  }

  return { monthHeading, dayColumns, rows };
}

/**
 * Weekday columns in organizer zone; row labels in display zone.
 * dayKey is Luxon weekday 1–7 (Mon–Sun).
 */
export function buildWeeklyAvailabilityMatrix(
  cells: GridCell[],
  organizerZone: string,
  displayZone: string,
): AvailabilityMatrix {
  const stepMinutes = inferSlotMinutes(cells);

  const byWeekday = new Map<number, GridCell[]>();
  for (const c of cells) {
    const org = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(organizerZone);
    if (!org.isValid) continue;
    const list = byWeekday.get(org.weekday) ?? [];
    list.push(c);
    byWeekday.set(org.weekday, list);
  }

  const weekdays = Array.from(byWeekday.keys()).sort((a, b) => a - b);
  const dayColumns = weekdays.map((w) => ({
    dayKey: String(w),
    dayLabel: DateTime.fromObject({ weekday: w as 1 | 2 | 3 | 4 | 5 | 6 | 7 }, { zone: organizerZone })
      .toFormat("ccc")
      .toUpperCase(),
  }));

  if (dayColumns.length === 0 || cells.length === 0) {
    return { monthHeading: "", dayColumns, rows: [] };
  }

  const slotIndex = new Map<string, string>();
  for (const c of cells) {
    const org = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(organizerZone);
    const disp = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(displayZone);
    if (!org.isValid || !disp.isValid) continue;
    const dispMin = disp.hour * 60 + disp.minute;
    slotIndex.set(`${org.weekday}:${dispMin}`, c.startUtc);
  }

  let globalMinM = 24 * 60;
  let globalMaxLastStart = -1;

  for (const c of cells) {
    const ls = DateTime.fromISO(c.startUtc, { zone: "utc" }).setZone(displayZone);
    const le = DateTime.fromISO(c.endUtc, { zone: "utc" }).setZone(displayZone);
    if (!ls.isValid || !le.isValid) continue;
    const startMin = ls.hour * 60 + ls.minute;
    const endMin = le.hour * 60 + le.minute;
    globalMinM = Math.min(globalMinM, floorToStepMinutes(startMin, stepMinutes));
    globalMaxLastStart = Math.max(
      globalMaxLastStart,
      lastSlotStartMinuteBeforeEnd(endMin, stepMinutes),
    );
  }

  if (globalMinM > globalMaxLastStart) {
    return { monthHeading: "", dayColumns, rows: [] };
  }

  const rows: MatrixRow[] = [];
  for (let m = globalMinM; m <= globalMaxLastStart; m += stepMinutes) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    const isHourStart = min === 0;
    const t = DateTime.fromObject({ hour: h, minute: min }, { zone: displayZone });
    const labelPrimary = isHourStart ? t.toFormat("h a") : "";
    const labelSecondary = isHourStart ? "" : t.toFormat(":mm");

    const slotStartsByDay = new Map<string, string | null>();
    for (const { dayKey } of dayColumns) {
      const w = Number(dayKey);
      slotStartsByDay.set(dayKey, slotIndex.get(`${w}:${m}`) ?? null);
    }
    rows.push({ minuteOfDay: m, labelPrimary, labelSecondary, slotStartsByDay });
  }

  return { monthHeading: "", dayColumns, rows };
}
