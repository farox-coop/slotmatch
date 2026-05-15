"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { DateTime } from "luxon";
import type { GridCell } from "@/lib/grid";
import {
  blockHalfHourSteps,
  buildAvailabilityMatrix,
  buildWeeklyAvailabilityMatrix,
  cellStartsInAnchoredBlock,
} from "@/lib/grid";

export type GridMatrixMode = "dates" | "weekly";

type Props = {
  userTz: string;
  cells: GridCell[];
  matrixMode?: GridMatrixMode;
  organizerTz?: string;
  displayTz?: string;
  /** Meeting length in minutes; each click toggles this many contiguous 30-minute cells. */
  blockDurationMinutes: number;
  selectedStarts: string[];
  onSelectedChange: (starts: string[]) => void;
  heatmapCount?: Map<string, number>;
  totalForHeatmap: number;
  readOnly?: boolean;
};

function findSlotStartFromElement(
  root: Element | null,
  el: Element | null,
): string | null {
  let n: Element | null = el;
  while (n && n !== root) {
    if (n instanceof HTMLElement && n.dataset.slotStart) {
      return n.dataset.slotStart;
    }
    n = n.parentElement;
  }
  return null;
}

function togglePlan(
  anchorStartUtc: string,
  cells: GridCell[],
  steps: number,
  selectedSet: Set<string>,
): { mode: "add" | "remove"; targets: string[] } | null {
  const { full, partial } = cellStartsInAnchoredBlock(anchorStartUtc, cells, steps);
  if (full) {
    const allOn = full.every((s) => selectedSet.has(s));
    return { mode: allOn ? "remove" : "add", targets: full };
  }
  if (partial.length === 0) return null;
  const allOn = partial.every((s) => selectedSet.has(s));
  if (allOn) return { mode: "remove", targets: partial };
  return null;
}

export function AvailabilityGrid({
  userTz,
  cells,
  matrixMode = "dates",
  organizerTz,
  displayTz,
  blockDurationMinutes,
  selectedStarts,
  onSelectedChange,
  heatmapCount,
  totalForHeatmap,
  readOnly = false,
}: Props) {
  const isWeekly = matrixMode === "weekly";
  const rowZone = displayTz ?? userTz;
  const orgZone = organizerTz ?? userTz;

  const steps = useMemo(
    () => blockHalfHourSteps(blockDurationMinutes),
    [blockDurationMinutes],
  );

  const matrix = useMemo(() => {
    if (isWeekly) {
      return buildWeeklyAvailabilityMatrix(cells, orgZone, rowZone);
    }
    return buildAvailabilityMatrix(cells, userTz);
  }, [cells, isWeekly, orgZone, rowZone, userTz]);

  const tzOffset = useMemo(
    () => DateTime.now().setZone(rowZone).toFormat("ZZ"),
    [rowZone],
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const selected = useRef(new Set(selectedStarts));
  const sessionRef = useRef<null | { mode: "add" | "remove" }>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastHitRef = useRef<string | null>(null);

  useEffect(() => {
    selected.current = new Set(selectedStarts);
  }, [selectedStarts]);

  const applyMany = useCallback(
    (starts: string[], add: boolean) => {
      if (readOnly || starts.length === 0) return;
      const next = new Set(selected.current);
      for (const s of starts) {
        if (add) next.add(s);
        else next.delete(s);
      }
      selected.current = next;
      onSelectedChange(Array.from(next).sort());
    },
    [onSelectedChange, readOnly],
  );

  const endStroke = useCallback(() => {
    const wrap = wrapperRef.current;
    const pid = activePointerIdRef.current;
    if (wrap != null && pid != null) {
      try {
        if (wrap.hasPointerCapture(pid)) {
          wrap.releasePointerCapture(pid);
        }
      } catch {
        /* ignore */
      }
    }
    activePointerIdRef.current = null;
    sessionRef.current = null;
    lastHitRef.current = null;
  }, []);

  const paintAt = useCallback(
    (clientX: number, clientY: number) => {
      if (!sessionRef.current || readOnly) return;
      const wrap = wrapperRef.current;
      if (!wrap) return;
      const el = document.elementFromPoint(clientX, clientY);
      const start = findSlotStartFromElement(wrap, el);
      if (!start || start === lastHitRef.current) return;
      lastHitRef.current = start;
      const add = sessionRef.current.mode === "add";
      if (add) {
        const { full } = cellStartsInAnchoredBlock(start, cells, steps);
        if (full) applyMany(full, true);
      } else {
        const { full, partial } = cellStartsInAnchoredBlock(start, cells, steps);
        const targets = full ?? partial;
        if (targets.length > 0) applyMany(targets, false);
      }
    },
    [applyMany, cells, readOnly, steps],
  );

  useEffect(() => {
    const onWinEnd = () => {
      endStroke();
    };
    window.addEventListener("pointerup", onWinEnd);
    window.addEventListener("pointercancel", onWinEnd);
    return () => {
      window.removeEventListener("pointerup", onWinEnd);
      window.removeEventListener("pointercancel", onWinEnd);
    };
  }, [endStroke]);

  const onWrapperPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (readOnly || e.button !== 0) return;
    const wrap = wrapperRef.current;
    if (!wrap) return;
    const start = findSlotStartFromElement(
      wrap,
      document.elementFromPoint(e.clientX, e.clientY),
    );
    if (!start) return;
    const plan = togglePlan(start, cells, steps, selected.current);
    if (!plan) return;
    e.preventDefault();
    wrap.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    lastHitRef.current = null;
    sessionRef.current = { mode: plan.mode };
    lastHitRef.current = start;
    applyMany(plan.targets, plan.mode === "add");
  };

  const onWrapperPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sessionRef.current || activePointerIdRef.current !== e.pointerId) {
      return;
    }
    if ((e.buttons & 1) === 0) return;
    paintAt(e.clientX, e.clientY);
  };

  const onWrapperPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      endStroke();
    }
  };

  if (matrix.dayColumns.length === 0 || matrix.rows.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        No availability windows defined for this event.
      </p>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className="touch-none max-h-[min(70vh,620px)] overflow-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-950"
      style={{ touchAction: "none" }}
      onPointerDown={onWrapperPointerDown}
      onPointerMove={onWrapperPointerMove}
      onPointerUp={onWrapperPointerUp}
      onPointerCancel={onWrapperPointerUp}
    >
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
                if (!startUtc) {
                  return (
                    <td
                      key={col.dayKey}
                      className="border-b border-l border-zinc-100 bg-zinc-100/80 p-0 dark:border-zinc-800 dark:bg-zinc-900/50"
                    >
                      <div className="h-9 w-full min-w-[3rem]" />
                    </td>
                  );
                }
                const isOn = selectedStarts.includes(startUtc);
                const h = heatmapCount?.get(startUtc) ?? 0;
                const ratio =
                  totalForHeatmap <= 0 ? 0 : Math.min(1, h / totalForHeatmap);
                const showOthersHeat = totalForHeatmap > 0 && h > 0;
                const heatBg = showOthersHeat
                  ? `rgba(74, 222, 128, ${0.12 + 0.42 * ratio})`
                  : null;

                return (
                  <td
                    key={col.dayKey}
                    className="border-b border-l border-zinc-200 p-0 dark:border-zinc-700"
                  >
                    <button
                      type="button"
                      disabled={readOnly}
                      data-slot-start={startUtc}
                      className={`h-9 w-full min-w-[3rem] select-none border-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-inset ${
                        isOn
                          ? "bg-emerald-500 shadow-[inset_0_0_0_2px_rgba(6,78,59,0.75)] hover:bg-emerald-400 dark:bg-emerald-500 dark:shadow-[inset_0_0_0_2px_rgba(209,250,229,0.55)] dark:hover:bg-emerald-400"
                          : showOthersHeat
                            ? ""
                            : "bg-white hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900"
                      } ${readOnly ? "cursor-default" : "cursor-pointer"}`}
                      style={
                        isOn || !showOthersHeat
                          ? undefined
                          : { backgroundColor: heatBg! }
                      }
                      aria-pressed={isOn}
                      aria-label={`Slot ${startUtc}`}
                      onKeyDown={(ke) => {
                        if (readOnly) return;
                        if (ke.key === " " || ke.key === "Enter") {
                          ke.preventDefault();
                          const plan = togglePlan(startUtc, cells, steps, selected.current);
                          if (plan) applyMany(plan.targets, plan.mode === "add");
                        }
                      }}
                    />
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
  );
}
