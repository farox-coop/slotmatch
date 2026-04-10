import Link from "next/link";
import { NewEventForm } from "./NewEventForm";

export const metadata = {
  title: "New event · SlotMatch",
};

export default function NewEventPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link
        href="/"
        className="text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
      >
        ← Back
      </Link>
      <h1 className="mt-6 text-3xl font-bold text-zinc-900 dark:text-zinc-50">New event</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Pick the dates guests can choose from, then set the hours that repeat on each of those days.
      </p>
      <div className="mt-10">
        <NewEventForm />
      </div>
    </div>
  );
}
