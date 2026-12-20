"use client";

import { Fragment, useState } from "react";
import { format } from "date-fns";
import { Check, ChevronRight, Copy, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Utility } from "@/models/utility";
import { cn } from "@/lib/utils";
import { card, peso, plural } from "../../components/dashboard-utils";
import { Usage } from "./usage";

export type UtilityRow = {
  utility: Utility;
  /** null while bills are loading, or if they couldn't be loaded */
  usage: Usage | null;
};

type Actions = {
  onEdit: (utility: Utility) => void;
  onDuplicate: (utility: Utility) => void;
  onDelete: (utility: Utility) => void;
  onRateChange: (utility: Utility, rate: number) => Promise<void>;
};

export const quantity = (amount: number, unit?: string) =>
  `${amount.toLocaleString("en-PH", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50";

function RateCell({ utility, onRateChange }: { utility: Utility } & Pick<Actions, "onRateChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const rate = Number(draft);
    if (!draft?.trim() || !Number.isFinite(rate) || rate < 0) return;
    setSaving(true);
    await onRateChange(utility, rate);
    setSaving(false);
    setDraft(null);
  };

  if (draft === null) {
    return (
      <button
        type="button"
        onClick={() => setDraft(String(utility.rate ?? ""))}
        aria-label={`Rate of ${utility.name}: ${peso(utility.rate || 0)}. Change`}
        title="Change rate"
        className={cn("group/rate inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-black tabular-nums hover:bg-zinc-100", focus)}
      >
        <Pencil className="size-3 text-zinc-400 sm:opacity-0 sm:group-hover/rate:opacity-100 sm:group-focus-visible/rate:opacity-100" aria-hidden />
        {peso(utility.rate || 0)}
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
      className="inline-flex items-center gap-1"
    >
      <input
        autoFocus
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        required
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        aria-label={`New rate for ${utility.name}`}
        className="h-7 w-20 rounded-lg border border-zinc-300 px-2 text-right text-base font-bold tabular-nums outline-none focus:border-zinc-900 sm:text-xs"
      />
      <button type="submit" disabled={saving} aria-label="Save rate" className={cn("flex size-7 items-center justify-center rounded-lg bg-zinc-900 text-white disabled:opacity-50", focus)}>
        <Check className="size-3.5" />
      </button>
      <button type="button" onClick={() => setDraft(null)} aria-label="Keep the old rate" className={cn("flex size-7 items-center justify-center rounded-lg bg-zinc-100", focus)}>
        <X className="size-3.5" />
      </button>
    </form>
  );
}

function Readings({ utility, usage }: { utility: Utility; usage: Usage }) {
  if (usage.readings.length === 0) {
    return <p className="py-2 text-center text-xs text-zinc-500">No readings on any bill yet.</p>;
  }
  return (
    <div className="rounded-xl bg-zinc-50 p-2">
      <p className="mb-1 px-1 text-[11px] font-bold text-zinc-500">Latest reading per renter</p>
      <ul className="grid grid-cols-1 gap-1.5 md:grid-cols-2 xl:grid-cols-3">
        {usage.readings.map((reading) => (
          <li key={reading.renterId} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1.5">
            <div className="min-w-0">
              <p className="truncate font-bold">{reading.renter}</p>
              <p className="truncate text-[11px] text-zinc-500">
                {[reading.unitName, reading.date && format(reading.date, "MMM yyyy")].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-bold">
                {reading.prev ?? 0} → {reading.curr}
              </p>
              <p className="text-[11px] text-zinc-500">
                {quantity(reading.used, utility.unit)} · {peso(reading.total || 0)}
                {reading.rate !== utility.rate && ` at ${peso(reading.rate || 0)}`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UtilityTable({ rows, ...actions }: { rows: UtilityRow[] } & Actions) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className={cn(card, "p-2")}>
      <table className="w-full text-xs">
        <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-2 py-1.5 font-bold">Utility</th>
            <th className="px-2 py-1.5 text-right font-bold">Rate</th>
            <th className="hidden px-2 py-1.5 text-right font-bold md:table-cell">Used</th>
            <th className="px-2 py-1.5 text-right font-bold">Billed</th>
            <th className="hidden px-2 py-1.5 font-bold lg:table-cell">Last billed</th>
            <th className="w-8">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-50">
          {rows.map(({ utility, usage }) => {
            const expanded = open === utility.id && !!usage;
            return (
              <Fragment key={utility.id}>
                <tr className="hover:bg-zinc-50/70">
                  {/* w-full + max-w-0 lets long names truncate */}
                  <td className="w-full max-w-0 py-1.5 pr-2">
                    <button
                      type="button"
                      onClick={() => setOpen(expanded ? null : utility.id)}
                      disabled={!usage}
                      aria-expanded={expanded}
                      title="Show readings"
                      className={cn("flex w-full items-center gap-1.5 rounded-lg px-1 text-left", focus)}
                    >
                      <ChevronRight className={cn("size-4 shrink-0 text-zinc-400 transition-transform", expanded && "rotate-90")} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{utility.name}</span>
                        <span className="block truncate text-[11px] text-zinc-500">
                          per {utility.unit || "unit"}
                          {usage && ` · ${plural(usage.bills, "bill")}`}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-1 text-right">
                    <RateCell utility={utility} onRateChange={actions.onRateChange} />
                  </td>
                  <td className="hidden whitespace-nowrap px-2 text-right tabular-nums text-zinc-600 md:table-cell">
                    {usage?.used ? quantity(usage.used, utility.unit) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-2 text-right font-bold tabular-nums">
                    {usage ? peso(usage.amount) : "—"}
                  </td>
                  <td className="hidden whitespace-nowrap px-2 text-zinc-600 lg:table-cell">
                    {!usage ? "—" : usage.lastBilled ? format(usage.lastBilled, "MMM yyyy") : "Never"}
                  </td>
                  <td className="pr-1">
                    {/* Not modal: the dialog or drawer an item opens has to be able to take focus */}
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger aria-label={`Actions for ${utility.name}`} className={cn("flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100", focus)}>
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => actions.onEdit(utility)}>
                          <Pencil className="size-3.5" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => actions.onDuplicate(utility)}>
                          <Copy className="size-3.5" /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(utility)}>
                          <Trash2 className="size-3.5" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={6} className="pb-2">
                      <Readings utility={utility} usage={usage} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
