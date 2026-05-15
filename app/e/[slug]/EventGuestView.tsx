"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SchedulingMode } from "@prisma/client";
import { CalendarClock, RotateCcw, Sparkles } from "lucide-react";
import { saveResponse } from "@/app/actions";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { ResponseAvailabilityGrid } from "@/components/ResponseAvailabilityGrid";
import { ShareEventLink } from "@/components/ShareEventLink";
import { TimezoneCombobox } from "@/components/TimezoneCombobox";
import { formatWeeklyMeetingOption } from "@/lib/format-weekly";
import type { GridCell } from "@/lib/grid";
import { GRID_STEP_MINUTES } from "@/lib/grid";
import {
  cellStartsToIntervals,
  cellCoveredByIntervals,
  intervalsToCellStarts,
  intervalsToLuxon,
  parseUtcIntervals,
} from "@/lib/intervals";
import { findBestMeetingTimes } from "@/lib/matching";

export type GuestResponseDTO = {
  id: string;
  userName: string;
  userTz: string;
  slots: unknown;
};

type Props = {
  eventId: string;
  slug: string;
  title: string;
  description: string | null;
  duration: number;
  schedulingMode: SchedulingMode;
  creatorTz: string;
  cells: GridCell[];
  responses: GuestResponseDTO[];
  shareUrl: string;
};

export function EventGuestView({
  eventId,
  slug,
  title,
  description,
  duration,
  schedulingMode,
  creatorTz,
  cells,
  responses,
  shareUrl,
}: Props) {
  const router = useRouter();
  const isWeekly = schedulingMode === "WEEKLY_TEMPLATE";
  const matrixMode = isWeekly ? "weekly" : "dates";
  const [userName, setUserName] = useState("");
  const [userTz, setUserTz] = useState("UTC");
  const [rowTimesInGuestTz, setRowTimesInGuestTz] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showBest, setShowBest] = useState(false);
  const loadedResponseName = useRef<string | null>(null);

  const displayTz = isWeekly && rowTimesInGuestTz ? userTz : creatorTz;

  useEffect(() => {
    try {
      const z = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
      setUserTz(z);
    } catch {
      /* ignore */
    }
  }, []);

  const trimmedName = userName.trim();

  useEffect(() => {
    const match = responses.find((r) => r.userName === trimmedName);
    if (match) {
      const starts = intervalsToCellStarts(parseUtcIntervals(match.slots), cells);
      setSelected(starts);
      loadedResponseName.current = trimmedName;
      return;
    }

    if (loadedResponseName.current && loadedResponseName.current !== trimmedName) {
      loadedResponseName.current = null;
      setSelected([]);
    }
  }, [trimmedName, responses, cells]);

  const heatmap = useMemo(() => {
    const others = responses.filter((r) => r.userName !== trimmedName);
    const map = new Map<string, number>();
    for (const c of cells) {
      let n = 0;
      for (const r of others) {
        const lux = intervalsToLuxon(parseUtcIntervals(r.slots));
        if (cellCoveredByIntervals(c.startUtc, c.endUtc, lux)) n += 1;
      }
      map.set(c.startUtc, n);
    }
    return { map, total: others.length };
  }, [cells, responses, trimmedName]);

  const onSave = async () => {
    setError(null);
    setPending(true);
    try {
      await saveResponse({
        eventId,
        slug,
        userName: trimmedName,
        userTz,
        cellStartsUtc: selected,
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setPending(false);
    }
  };

  const participantsForBest = useMemo(() => {
    const draftSlots = cellStartsToIntervals(selected, GRID_STEP_MINUTES);
    const existing = trimmedName
      ? responses.find((response) => response.userName === trimmedName)
      : null;

    const participants = responses.map((response) => ({
      id: response.id,
      name: response.userName,
      slots: response.userName === trimmedName ? draftSlots : response.slots,
    }));

    if (trimmedName && !existing && selected.length > 0) {
      participants.push({
        id: `draft-${trimmedName}`,
        name: trimmedName,
        slots: draftSlots,
      });
    }

    return participants;
  }, [responses, selected, trimmedName]);

  const best = useMemo(() => {
    if (!showBest) return null;
    return findBestMeetingTimes(
      participantsForBest.map((participant) => participant.slots),
      duration,
      24,
      GRID_STEP_MINUTES,
    );
  }, [duration, participantsForBest, showBest]);

  const fullOverlapCellCount = useMemo(() => {
    if (!showBest || participantsForBest.length === 0) return 0;
    const participantIntervals = participantsForBest.map((participant) =>
      intervalsToLuxon(parseUtcIntervals(participant.slots)),
    );
    return cells.filter((cell) =>
      participantIntervals.every((intervals) =>
        cellCoveredByIntervals(cell.startUtc, cell.endUtc, intervals),
      ),
    ).length;
  }, [cells, participantsForBest, showBest]);

  const onFindBest = useCallback(() => {
    setShowBest(true);
  }, []);

  const canFindBest = participantsForBest.length > 0;
  const canClearSelection = selected.length > 0;

  const onClearSelection = useCallback(() => {
    setSelected([]);
  }, []);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          {title}
        </h1>
        {description && (
          <p className="text-zinc-600 dark:text-zinc-400">{description}</p>
        )}
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Meeting length: <strong>{duration} min</strong>
          {isWeekly ? (
            <>
              {" "}
              · Pick when you&apos;re generally free each week (columns are{" "}
              <strong>{creatorTz}</strong> weekdays). Green intensity shows how many others overlap.
            </>
          ) : (
            <>
              {" "}
              · The grid uses 30-minute steps; each tap selects a contiguous block that fits the
              meeting length. Green intensity shows how many others overlap that half-hour cell
              (excluding the name you typed).
            </>
          )}
        </p>
        <div className="pt-2">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Share
          </p>
          <ShareEventLink href={shareUrl} />
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="guest-name" className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Your name
          </label>
          <input
            id="guest-name"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder="Alex"
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Your timezone
          </span>
          <TimezoneCombobox value={userTz} onChange={setUserTz} />
        </div>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            <CalendarClock className="h-4 w-4" />
            Availability
          </h2>
          {isWeekly && (
            <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              <span>Show row times in:</span>
              <div className="inline-flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-600">
                <button
                  type="button"
                  onClick={() => setRowTimesInGuestTz(false)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors ${
                    !rowTimesInGuestTz
                      ? "bg-emerald-600 text-white"
                      : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  Event timezone
                </button>
                <button
                  type="button"
                  onClick={() => setRowTimesInGuestTz(true)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors ${
                    rowTimesInGuestTz
                      ? "bg-emerald-600 text-white"
                      : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  }`}
                >
                  My timezone
                </button>
              </div>
            </div>
          )}
        </div>
        <AvailabilityGrid
          userTz={userTz}
          cells={cells}
          matrixMode={matrixMode}
          organizerTz={creatorTz}
          displayTz={displayTz}
          blockDurationMinutes={duration}
          selectedStarts={selected}
          onSelectedChange={setSelected}
          heatmapCount={heatmap.map}
          totalForHeatmap={heatmap.total}
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={pending || !trimmedName}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save availability"}
        </button>
        <button
          type="button"
          onClick={onClearSelection}
          disabled={!canClearSelection}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 px-5 py-2.5 font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800"
          title="Remove all slots you've painted for this session (does not save until you click Save)"
        >
          <RotateCcw className="h-4 w-4" />
          Clear selection
        </button>
        <button
          type="button"
          onClick={onFindBest}
          disabled={!canFindBest}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 px-5 py-2.5 font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500 dark:text-emerald-400 dark:hover:bg-emerald-950"
        >
          <Sparkles className="h-4 w-4" />
          Find best time
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {best && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Best times
          </h3>
          {isWeekly && best.length > 0 && (
            <ul className="mb-4 space-y-2">
              {best.map((option) => {
                const label = formatWeeklyMeetingOption(option, creatorTz);
                return (
                  <li
                    key={option.start}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-900 dark:bg-emerald-950/50"
                  >
                    <p className="font-semibold text-emerald-900 dark:text-emerald-100">
                      {label.primary}
                    </p>
                    <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
                      {label.secondary}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <ResponseAvailabilityGrid
            userTz={userTz}
            cells={cells}
            matrixMode={matrixMode}
            organizerTz={creatorTz}
            displayTz={displayTz}
            participants={participantsForBest}
            bestOptions={best}
          />
          {best.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
              {fullOverlapCellCount > 0
                ? `Everyone overlaps in ${fullOverlapCellCount} slot${fullOverlapCellCount === 1 ? "" : "s"}, but not in a continuous ${duration}-minute block.`
                : `No shared availability fits everyone for ${duration} minutes.`}
            </p>
          ) : null}
        </section>
      )}

      <section>
        <h3 className="mb-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          Who responded ({responses.length})
        </h3>
        <ul className="flex flex-wrap gap-2 text-sm">
          {responses.map((r) => (
            <li
              key={r.id}
              className="rounded-full bg-zinc-200 px-3 py-1 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {r.userName}
            </li>
          ))}
          {responses.length === 0 && (
            <li className="text-zinc-500 dark:text-zinc-400">No responses yet.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
