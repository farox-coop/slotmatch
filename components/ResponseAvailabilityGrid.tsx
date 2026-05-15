"use client";

import { useMemo } from "react";
import { DateTime } from "luxon";
import type { GridCell } from "@/lib/grid";
import { buildAvailabilityMatrix, buildWeeklyAvailabilityMatrix } from "@/lib/grid";
import type { GridMatrixMode } from "@/components/AvailabilityGrid";
import {
  cellCoveredByIntervals,
  intervalsToLuxon,
  parseUtcIntervals,
} from "@/lib/intervals";
import type { MeetingOption } from "@/lib/matching";

type Participant = {
  id: string;
  name: string;
  slots: unknown;
};

type Props = {
  userTz: string;
  cells: GridCell[];
  participants: Participant[];
  bestOptions?: MeetingOption[];
  matrixMode?: GridMatrixMode;
  organizerTz?: string;
  displayTz?: string;
};

const PERSON_COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#ef4444",
  "#84cc16",
];

export function ResponseAvailabilityGrid({
  userTz,
  cells,
  participants,
  bestOptions = [],
  matrixMode = "dates",
  organizerTz,
  displayTz,
}: Props) {
  const isWeekly = matrixMode === "weekly";
  const rowZone = displayTz ?? userTz;
  const orgZone = organizerTz ?? userTz;

  const matrix = useMemo(() => {
    if (isWeekly) {
      return buildWeeklyAvailabilityMatrix(cells, orgZone, rowZone);
    }
    return buildAvailabilityMatrix(cells, userTz);
  }, [cells, isWeekly, orgZone, rowZone, userTz]);

  const participantAvailability = useMemo(
    () =>
      participants.map((participant, index) => ({
        ...participant,
        color: PERSON_COLORS[index % PERSON_COLORS.length],
        intervals: intervalsToLuxon(parseUtcIntervals(participant.slots)),
      })),
    [participants],
  );

  const cellsByStart = useMemo(
    () => new Map(cells.map((cell) => [cell.startUtc, cell])),
    [cells],
  );

  const tzOffset = useMemo(
    () => DateTime.now().setZone(rowZone).toFormat("ZZ"),
    [rowZone],
  );

  const bestStarts = useMemo(
    () => new Set(bestOptions.map((option) => option.start)),
    [bestOptions],
  );

  if (matrix.dayColumns.length === 0 || matrix.rows.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {participantAvailability.map((participant) => (
          <span
            key={participant.id}
            className="inline-flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: participant.color }}
            />
            {participant.name}
          </span>
        ))}
      </div>

      <div className="max-h-[min(62vh,540px)] overflow-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-950">
        {matrix.monthHeading ? (
          <div className="border-b border-zinc-200 bg-white px-3 py-2 text-xs font-semibold tracking-wide text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
            {matrix.monthHeading}
          </div>
        ) : null}
        <table className="w-full min-w-[280px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 w-14 min-w-[3.5rem] border-b border-r border-zinc-200 bg-white p-0 dark:border-zinc-700 dark:bg-zinc-950" />
              {matrix.dayColumns.map((col) => (
                <th
                  key={col.dayKey}
                  className="sticky top-0 z-20 min-w-[4.5rem] border-b border-zinc-200 bg-white px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-tight text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  {col.dayLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row) => (
              <tr key={row.minuteOfDay}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 w-14 min-w-[3.5rem] border-b border-r border-zinc-200 bg-zinc-50/90 py-0 pr-1 text-right align-middle text-xs font-normal text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-400"
                >
                  {row.labelPrimary ? (
                    <span className="block font-medium text-zinc-800 dark:text-zinc-200">
                      {row.labelPrimary}
                    </span>
                  ) : null}
                  {row.labelSecondary ? (
                    <span className="block text-[10px] leading-tight text-zinc-400">
                      {row.labelSecondary}
                    </span>
                  ) : null}
                </th>
                {matrix.dayColumns.map((col) => {
                  const startUtc = row.slotStartsByDay.get(col.dayKey) ?? null;
                  const cell = startUtc ? cellsByStart.get(startUtc) : null;
                  if (!startUtc || !cell) {
                    return (
                      <td
                        key={col.dayKey}
                        className="border-b border-l border-zinc-100 bg-zinc-100/80 p-0 dark:border-zinc-800 dark:bg-zinc-900/50"
                      >
                        <div className="h-9 w-full min-w-[3rem]" />
                      </td>
                    );
                  }

                  const available = participantAvailability.filter((participant) =>
                    cellCoveredByIntervals(
                      cell.startUtc,
                      cell.endUtc,
                      participant.intervals,
                    ),
                  );
                  const isFullOverlap =
                    available.length === participantAvailability.length;
                  const isBestSlot = isFullOverlap && bestStarts.has(cell.startUtc);
                  const shouldDim = bestStarts.size > 0 && !isBestSlot;

                  return (
                    <td
                      key={col.dayKey}
                      className="border-b border-l border-zinc-200 p-0 dark:border-zinc-700"
                    >
                      <div
                        className={`flex h-9 min-w-[3rem] items-stretch gap-0.5 p-1 transition-colors ${
                          isBestSlot
                            ? "bg-emerald-50 shadow-[inset_0_0_0_2px_rgba(16,185,129,0.95)] dark:bg-emerald-950/70 dark:shadow-[inset_0_0_0_2px_rgba(52,211,153,0.95)]"
                            : isFullOverlap
                              ? "bg-emerald-50/40 dark:bg-emerald-950/20"
                              : "bg-white dark:bg-zinc-950"
                        }`}
                        title={`${available.length}/${participantAvailability.length} available`}
                      >
                        {available.map((participant) => (
                          <span
                            key={participant.id}
                            aria-hidden="true"
                            className={`min-w-1 flex-1 rounded-sm ${
                              shouldDim ? "opacity-25" : "opacity-100"
                            }`}
                            style={{ backgroundColor: participant.color }}
                          />
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-zinc-200 px-3 py-2 text-center text-[11px] text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          {isWeekly
            ? `Row times in ${rowZone} (${tzOffset}) · Columns are ${orgZone} weekdays`
            : `Shown in local time (${tzOffset}) · ${userTz}`}
        </p>
      </div>
    </div>
  );
}
