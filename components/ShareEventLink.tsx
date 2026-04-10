"use client";

import { useState } from "react";
import { Check, Link2 } from "lucide-react";

type Props = { href: string };

export function ShareEventLink({ href }: Props) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900">
      <Link2 className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-600 dark:text-zinc-300">
        {href}
      </span>
      <button
        type="button"
        onClick={copy}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
      >
        {done ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : null}
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
