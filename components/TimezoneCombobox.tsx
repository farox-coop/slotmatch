"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

const ZONES: string[] =
  typeof Intl !== "undefined" && "supportedValuesOf" in Intl
    ? Intl.supportedValuesOf("timeZone")
    : ["UTC"];

type Props = {
  id?: string;
  value: string;
  onChange: (tz: string) => void;
  className?: string;
};

export function TimezoneCombobox({ id, value, onChange, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return ZONES.slice(0, 400);
    return ZONES.filter((z) => z.toLowerCase().includes(n)).slice(0, 200);
  }, [q]);

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        id={id}
        className="flex w-full items-center justify-between rounded-lg border border-zinc-300 bg-white px-3 py-2 text-left text-sm text-zinc-900 shadow-sm dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="truncate">{value || "Select timezone"}</span>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
      </button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default bg-transparent"
            aria-label="Close"
            onClick={() => setOpen(false)}
          />
          <div className="absolute z-50 mt-1 max-h-72 w-full overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-600 dark:bg-zinc-900">
            <input
              type="search"
              autoFocus
              placeholder="Search IANA timezone…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full border-b border-zinc-200 px-3 py-2 text-sm text-zinc-900 outline-none dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <ul
              role="listbox"
              className="max-h-56 overflow-y-auto py-1 text-sm"
            >
              {filtered.map((z) => (
                <li key={z} role="option" aria-selected={z === value}>
                  <button
                    type="button"
                    className="w-full px-3 py-1.5 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800"
                    onClick={() => {
                      onChange(z);
                      setOpen(false);
                      setQ("");
                    }}
                  >
                    {z}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
