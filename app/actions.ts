"use server";

import { revalidatePath } from "next/cache";
import { nanoid } from "nanoid";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GRID_STEP_MINUTES, isAllowedEventDuration } from "@/lib/grid";
import { cellStartsToIntervals } from "@/lib/intervals";
import type { UtcInterval } from "@/lib/types";

export type CreateEventInput = {
  title: string;
  description: string | null;
  duration: number;
  creatorTz: string;
  /** Each window already in UTC ISO (client converts from local). */
  windows: { start: string; end: string }[];
};

export async function createEvent(input: CreateEventInput) {
  const title = input.title.trim();
  if (!title) throw new Error("Title is required");
  if (!input.creatorTz?.trim()) throw new Error("Timezone is required");
  if (!Number.isFinite(input.duration) || !isAllowedEventDuration(Math.floor(input.duration))) {
    throw new Error("Duration must be 30, 60, 90, 120, 150, or 180 minutes");
  }
  if (!input.windows?.length) throw new Error("Add at least one availability window");

  const slots: { startTime: Date; endTime: Date }[] = [];
  for (const w of input.windows) {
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
