"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DateTime } from "luxon";
import { CalendarClock, RotateCcw, Sparkles } from "lucide-react";
import { saveResponse } from "@/app/actions";
import { AvailabilityGrid } from "@/components/AvailabilityGrid";
import { ShareEventLink } from "@/components/ShareEventLink";
import { TimezoneCombobox } from "@/components/TimezoneCombobox";
import type { GridCell } from "@/lib/grid";
import {
  cellCoveredByIntervals,
  intervalsToCellStarts,
  intervalsToLuxon,
  parseUtcIntervals,
} from "@/lib/intervals";
import { findBestMeetingTimes, type MeetingOption } from "@/lib/matching";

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
  cells,
  responses,
  shareUrl,
}: Props) {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [userTz, setUserTz] = useState("UTC");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [best, setBest] = useState<MeetingOption[] | null>(null);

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

  const onFindBest = useCallback(() => {
    const slotsList = responses.map((r) => r.slots);
    const opts = findBestMeetingTimes(slotsList, duration, 24);
    setBest(opts);
  }, [responses, duration]);

  const formatOption = (o: MeetingOption) => {
    const s = DateTime.fromISO(o.start, { zone: "utc" }).setZone(userTz);
    const e = DateTime.fromISO(o.end, { zone: "utc" }).setZone(userTz);
    return `${s.toFormat("ccc LLL d, HH:mm")} – ${e.toFormat("HH:mm")}`;
  };

  const canFindBest = responses.length > 0;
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
          Meeting length: <strong>{duration} min</strong> · Paint when you&apos;re free. Green
          intensity shows how many others picked that slot (excluding the name you typed).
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
        <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          <CalendarClock className="h-4 w-4" />
          Availability
        </h2>
        <AvailabilityGrid
          userTz={userTz}
          cells={cells}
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

      {best && best.length > 0 && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
          <h3 className="mb-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            Times that work for everyone ({best.length} options, 30-min steps)
          </h3>
          <ul className="list-inside list-disc space-y-1 text-sm text-emerald-900 dark:text-emerald-100">
            {best.slice(0, 12).map((o) => (
              <li key={o.start}>{formatOption(o)}</li>
            ))}
          </ul>
        </section>
      )}
      {best && best.length === 0 && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No single block fits everyone for {duration} minutes. Try widening windows or nudging
          availability.
        </p>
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
