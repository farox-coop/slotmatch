"use server";

import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import type { Prisma, SchedulingMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GRID_STEP_MINUTES, isAllowedEventDuration } from "@/lib/grid";
import { cellStartsToIntervals } from "@/lib/intervals";
import {
  type TimeParts,
  weekdayWindowsToUtc,
} from "@/lib/reference-week";
import type { UtcInterval } from "@/lib/types";

export type CreateEventInput = {
  title: string;
  description: string | null;
  duration: number;
  creatorTz: string;
  schedulingMode: SchedulingMode;
  /** Each window already in UTC ISO (date-specific mode). */
  windows?: { start: string; end: string }[];
  /** Luxon weekdays 1–7 (weekly template mode). */
  weekdays?: number[];
  timeStart?: TimeParts;
  timeEnd?: TimeParts;
};

export async function createEvent(input: CreateEventInput) {
  const title = input.title.trim();
  if (!title) throw new Error("Title is required");
  if (!input.creatorTz?.trim()) throw new Error("Timezone is required");
  if (!Number.isFinite(input.duration) || !isAllowedEventDuration(Math.floor(input.duration))) {
    throw new Error("Duration must be 30, 60, 90, 120, 150, or 180 minutes");
  }
  const mode = input.schedulingMode ?? "DATE_SPECIFIC";
  let utcWindows: { start: string; end: string }[] = [];

  if (mode === "WEEKLY_TEMPLATE") {
    const weekdays = input.weekdays ?? [];
    if (weekdays.length === 0) throw new Error("Choose at least one day of the week.");
    if (!input.timeStart || !input.timeEnd) {
      throw new Error("Enter valid start and end times (HH:MM).");
    }
    utcWindows = weekdayWindowsToUtc(
      input.creatorTz.trim(),
      weekdays,
      input.timeStart,
      input.timeEnd,
    );
  } else {
    if (!input.windows?.length) throw new Error("Add at least one availability window");
    utcWindows = input.windows;
  }

  const slots: { startTime: Date; endTime: Date }[] = [];
  for (const w of utcWindows) {
    const start = new Date(w.start);
    const end = new Date(w.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new Error("Invalid window range");
    }
    slots.push({ startTime: start, endTime: end });
  }

  const slug = nanoid(10);

  const event = await prisma.event.create({
    data: {
      title,
      description: input.description?.trim() || null,
      duration: Math.floor(input.duration),
      creatorTz: input.creatorTz.trim(),
      schedulingMode: mode,
      slug,
      slots: {
        create: slots.map((s) => ({
          startTime: s.startTime,
          endTime: s.endTime,
        })),
      },
    },
  });

  revalidatePath("/");
  return { slug: event.slug };
}

export type SaveResponseInput = {
  eventId: string;
  slug: string;
  userName: string;
  userTz: string;
  cellStartsUtc: string[];
};

export async function saveResponse(input: SaveResponseInput) {
  const name = input.userName.trim();
  if (!name) throw new Error("Name is required");
  if (!input.userTz?.trim()) throw new Error("Timezone is required");

  const event = await prisma.event.findUnique({
    where: { id: input.eventId },
    select: { id: true, slug: true, duration: true },
  });
  if (!event || event.slug !== input.slug) throw new Error("Event not found");

  const slots: UtcInterval[] = cellStartsToIntervals(input.cellStartsUtc, GRID_STEP_MINUTES);

  await prisma.response.upsert({
    where: {
      eventId_userName: { eventId: event.id, userName: name },
    },
    create: {
      eventId: event.id,
      userName: name,
      userTz: input.userTz.trim(),
      slots: slots as Prisma.InputJsonValue,
    },
    update: {
      userTz: input.userTz.trim(),
      slots: slots as Prisma.InputJsonValue,
    },
  });

  revalidatePath(`/e/${input.slug}`);
}
