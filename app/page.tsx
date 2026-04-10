import Link from "next/link";
import { ArrowRight, Clock, Globe2, Users } from "lucide-react";

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
        Open scheduling
      </p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
        SlotMatch
      </h1>
      <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
        Group scheduling with timezones and mobile-friendly availability painting. No accounts —
        just share a link.
      </p>
      <Link
        href="/new"
        className="mt-10 inline-flex w-fit items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-lg font-semibold text-white hover:bg-emerald-700"
      >
        Create an event
        <ArrowRight className="h-5 w-5" />
      </Link>
      <ul className="mt-16 grid gap-6 sm:grid-cols-3">
        <li className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <Globe2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 font-semibold text-zinc-900 dark:text-zinc-100">Timezones</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            IANA zones, auto-detected for guests, stored in UTC.
          </p>
        </li>
        <li className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <Clock className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 font-semibold text-zinc-900 dark:text-zinc-100">Paint slots</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Drag on the grid with touch or mouse; heatmap shows group overlap.
          </p>
        </li>
        <li className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <Users className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 font-semibold text-zinc-900 dark:text-zinc-100">Best time</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Find a continuous window where everyone is free for your meeting length.
          </p>
        </li>
      </ul>
    </div>
  );
}
