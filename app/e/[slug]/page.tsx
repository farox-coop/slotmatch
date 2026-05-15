import { notFound } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { buildGridCells, GRID_STEP_MINUTES } from "@/lib/grid";
import { EventGuestView } from "./EventGuestView";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props) {
  const { slug } = params;
  const event = await prisma.event.findUnique({
    where: { slug },
    select: { title: true },
  });
  return { title: event ? `${event.title} · SlotMatch` : "Event · SlotMatch" };
}

export default async function EventPage({ params }: Props) {
  const { slug } = params;
  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      slots: true,
      responses: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!event) notFound();

  const cells = buildGridCells(
    event.slots.map((s) => ({ startTime: s.startTime, endTime: s.endTime })),
    GRID_STEP_MINUTES,
  );

  const initialResponses = event.responses.map((r) => ({
    id: r.id,
    userName: r.userName,
    userTz: r.userTz,
    slots: r.slots,
  }));

  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const fallbackOrigin = `${proto}://${host}`;
  const origin = (process.env.NEXT_PUBLIC_APP_URL || fallbackOrigin).replace(/\/$/, "");
  const shareUrl = `${origin}/e/${event.slug}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link
        href="/"
        className="text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
      >
        ← Home
      </Link>
      <div className="mt-6">
        <EventGuestView
          eventId={event.id}
          slug={event.slug}
          title={event.title}
          description={event.description}
          duration={event.duration}
          schedulingMode={event.schedulingMode}
          creatorTz={event.creatorTz}
          cells={cells}
          responses={initialResponses}
          shareUrl={shareUrl}
        />
      </div>
    </div>
  );
}
