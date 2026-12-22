"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BellRing, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { card, plural } from "./dashboard-utils";
import { Alert, AlertData, Severity, buildAlerts } from "./alerts";

const STORAGE_KEY = "dismissed_alerts";
const SHOWN = 5;

const DOT: Record<Severity, string> = {
  high: "bg-red-500",
  medium: "bg-amber-500",
  low: "bg-zinc-400",
};
const LABEL: Record<Severity, string> = { high: "Urgent", medium: "Check", low: "Heads up" };

const readDismissed = () => {
  if (typeof window === "undefined") return [] as string[];
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as string[]) : [];
  } catch {
    return [];
  }
};

type Props = {
  /** null while anything is still loading, so nothing is judged from half the data */
  data: AlertData | null;
  inUnit: (propertyId?: string) => boolean;
};

export default function AlertsPanel({ data, inUnit }: Props) {
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [all, setAll] = useState(false);

  const alerts = useMemo(() => (data ? buildAlerts(data) : []), [data]);
  // Alerts about houses outside the unit filter are left out
  const mine = alerts.filter((a) => a.propertyIds.length === 0 || a.propertyIds.some((id) => inUnit(id)));
  const open = mine.filter((a) => !dismissed.includes(a.id));
  const hidden = mine.length - open.length;

  if (!data || mine.length === 0) return null;

  const save = (next: string[]) => {
    setDismissed(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };
  // Only keep ids that still exist, so the saved list doesn't grow forever
  const dismiss = (alert: Alert) =>
    save([...dismissed.filter((id) => alerts.some((a) => a.id === id)), alert.id]);

  const visible = all ? open : open.slice(0, SHOWN);
  const urgent = open.filter((a) => a.severity === "high").length;

  return (
    <section className={cn(card, "p-3")} aria-label="Needs attention">
      <div className="mb-2 flex min-h-7 flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold tracking-tight">
          <BellRing className="size-3.5 text-zinc-500" aria-hidden />
          Needs attention
          {open.length > 0 && <span className="tabular-nums text-zinc-500">({open.length})</span>}
        </h2>
        {urgent > 0 && (
          <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800">{urgent} urgent</span>
        )}
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => save(dismissed.filter((id) => !mine.some((a) => a.id === id)))}
            className="ml-auto text-[11px] font-bold text-zinc-500 underline hover:text-zinc-900"
          >
            Show {hidden} dismissed
          </button>
        )}
      </div>

      {open.length === 0 ? (
        <p className="py-3 text-center text-xs font-medium text-zinc-500">All clear. Dismissed alerts come back if the problem changes.</p>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {visible.map((alert) => (
            <li key={alert.id} className="flex items-start gap-2.5 py-2">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", DOT[alert.severity])} title={LABEL[alert.severity]} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold">
                  <span className="sr-only">{LABEL[alert.severity]}: </span>
                  {alert.title}
                </p>
                <p className="text-[11px] leading-4 text-zinc-500">{alert.detail}</p>
              </div>
              <Link
                href={alert.href}
                className="flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-[11px] font-bold text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
              >
                Open
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={() => dismiss(alert)}
                aria-label={`Dismiss: ${alert.title}`}
                title="Dismiss"
                className="flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-400 outline-none hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-[3px] focus-visible:ring-primary/50"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {open.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-1 text-xs font-bold text-zinc-500 underline hover:text-zinc-900"
        >
          {all ? "Show fewer" : `Show all ${plural(open.length, "alert")}`}
        </button>
      )}
    </section>
  );
}
