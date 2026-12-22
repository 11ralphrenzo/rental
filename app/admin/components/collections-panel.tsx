"use client";

import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Bill } from "@/models/bill";
import { cn } from "@/lib/utils";
import { card, peso, plural } from "./dashboard-utils";
import { Chip, Empty, PanelHeader, Placeholder } from "./shared";
import { BUCKETS, BucketKey, Grouping, HABITS, collections, reminderText } from "./collections";

const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: "renter", label: "Renter" },
  { value: "house", label: "House" },
  { value: "place", label: "Place" },
];
const SHOWN = 8;

const ageText = (age: number) => (age < 0 ? "not yet" : age === 0 ? "today" : plural(age, "day"));

export default function CollectionsPanel({ bills, failed }: { bills: Bill[] | null; failed: boolean }) {
  const [grouping, setGrouping] = useState<Grouping>("renter");
  const [bucket, setBucket] = useState<BucketKey | null>(null);
  const [all, setAll] = useState(false);

  const data = useMemo(() => bills && collections(bills, grouping), [bills, grouping]);

  const copy = async (text: string, name: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Reminder for ${name} copied.`);
    } catch {
      toast.error("Couldn't copy the reminder.");
    }
  };

  const debts = data?.debts.filter((d) => !bucket || d.buckets[bucket] > 0) ?? [];
  const visible = all ? debts : debts.slice(0, SHOWN);

  return (
    <section className={cn(card, "p-3")} aria-label="Collections">
      <PanelHeader title="Collections">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-zinc-500">Group by</span>
          {GROUPINGS.map((g) => (
            <button
              key={g.value}
              type="button"
              aria-pressed={grouping === g.value}
              onClick={() => setGrouping(g.value)}
              className={cn(
                "h-7 rounded-lg px-2.5 text-xs font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50",
                grouping === g.value ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      </PanelHeader>

      {!data ? (
        <Placeholder failed={failed} className="h-32" />
      ) : data.count === 0 ? (
        <Empty>Nothing outstanding. Every bill is paid.</Empty>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-[11px] text-zinc-500">
              <b className="text-sm text-zinc-900">{peso(data.total)}</b> unpaid across {plural(data.count, "bill")}, by how old
              the bill is
            </p>
            <div className="flex h-2 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
              {BUCKETS.map((b) => (
                <span
                  key={b.key}
                  className={cn("h-full", b.bar)}
                  style={{ width: `${(data.buckets[b.key].amount / data.total) * 100}%` }}
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {BUCKETS.filter((b) => data.buckets[b.key].count > 0).map((b) => (
                <Chip
                  key={b.key}
                  active={bucket === b.key}
                  count={data.buckets[b.key].count}
                  onClick={() => setBucket(bucket === b.key ? null : b.key)}
                >
                  <span className={cn("size-2 rounded-full", b.bar)} aria-hidden />
                  {b.label} · {peso(data.buckets[b.key].amount)}
                </Chip>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-xs">
              <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-2 py-1.5 font-bold">{GROUPINGS.find((g) => g.value === grouping)?.label}</th>
                  <th className="px-2 py-1.5 text-right font-bold">Oldest</th>
                  <th className="px-2 py-1.5 text-right font-bold">Owes</th>
                  {grouping === "renter" && <th className="px-2 py-1.5 font-bold">Pays</th>}
                  {grouping === "renter" && (
                    <th className="w-8">
                      <span className="sr-only">Reminder</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50">
                {visible.map((debt) => (
                  <tr key={debt.id} className="hover:bg-zinc-50/70">
                    <td className="max-w-0 px-2 py-1.5 sm:max-w-none">
                      <span className="block truncate font-bold">{debt.name}</span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {[debt.detail, plural(debt.bills.length, "bill")].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td
                      className={cn(
                        "whitespace-nowrap px-2 text-right tabular-nums",
                        debt.oldest > 60 ? "font-bold text-red-600" : debt.oldest > 30 && "font-bold text-orange-600",
                      )}
                    >
                      {ageText(debt.oldest)}
                    </td>
                    <td className="whitespace-nowrap px-2 text-right font-black tabular-nums">{peso(debt.outstanding)}</td>
                    {grouping === "renter" && (
                      <td className="whitespace-nowrap px-2">
                        {debt.habit && (
                          <span
                            title={
                              debt.habit.kind === "unknown"
                                ? "Needs at least 3 recent bills with a recorded payment day."
                                : `${debt.habit.onTime} on time, ${debt.habit.late} late in the last bills${
                                    debt.habit.avgDays !== null ? `; pays about ${debt.habit.avgDays} days after the bill date` : ""
                                  }`
                            }
                            className={cn("rounded-md px-1.5 py-px text-[10px] font-bold", HABITS[debt.habit.kind].chip)}
                          >
                            {debt.habit.label}
                          </span>
                        )}
                      </td>
                    )}
                    {grouping === "renter" && (
                      <td className="pr-1">
                        <button
                          type="button"
                          onClick={() => copy(reminderText(debt), debt.name)}
                          aria-label={`Copy a payment reminder for ${debt.name}`}
                          title="Copy a payment reminder"
                          className="flex size-7 items-center justify-center rounded-lg text-zinc-500 outline-none hover:bg-zinc-100 focus-visible:ring-[3px] focus-visible:ring-primary/50"
                        >
                          <Copy className="size-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {debts.length > SHOWN && (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="text-xs font-bold text-zinc-500 underline hover:text-zinc-900"
            >
              {all ? "Show fewer" : `Show all ${debts.length}`}
            </button>
          )}
          <p className="text-[10px] text-zinc-400">
            Age counts from the bill&apos;s date. Partial bills count in full. &ldquo;Pays&rdquo; looks at the last 6 bills; on time means
            paid within 3 days, and only payments marked from now on record their day.
          </p>
        </div>
      )}
    </section>
  );
}
