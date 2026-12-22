"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Save } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Bill } from "@/models/bill";
import { Connection, MeterReading } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import { peso } from "../../components/dashboard-utils";
import { round } from "../../bills/components/bill-math";
import { previousKnown } from "./readings";
import { quantity } from "./utility-list";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

export default function ReadingsForm({
  connection,
  utility,
  houses,
  bills,
  readings,
  rate,
  defaultFrom,
  onSave,
  onClose,
}: {
  connection: Connection;
  utility?: Utility;
  houses: Property[];
  bills: Bill[];
  readings: MeterReading[];
  /** The meter's current rate, to show what each house will cost */
  rate: number | null;
  /** First day of the period being read, when the schedule knows it */
  defaultFrom?: Date | null;
  onSave: (data: {
    dateKey: string;
    date: string;
    periodFrom?: string;
    readings: { propertyId: string; value: number; previousValue?: number }[];
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [dateKey, setDateKey] = useState(() => dayKey(new Date()));
  const [fromKey, setFromKey] = useState(() => (defaultFrom ? dayKey(defaultFrom) : ""));
  const when = new Date(`${dateKey || dayKey(new Date())}T00:00:00`);
  const dateError = !dateKey ? "Pick the day you read the meters." : fromKey && fromKey > dateKey ? "From is after To." : null;

  // A reading already saved for the chosen day is shown, so it can be corrected
  const savedOn = (propertyId: string) =>
    readings.find(
      (r) =>
        r.propertyId === propertyId &&
        r.utilityId === connection.utilityId &&
        dayKey(new Date(r.date)) === dateKey,
    )?.value;

  const [typed, setTyped] = useState<Record<string, string>>({});
  // The From reading starts as the last known one, and can be changed
  const [typedFrom, setTypedFrom] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const unit = utility?.unit || "unit";

  const rows = houses.map((house) => {
    const text = typed[house.id] ?? (savedOn(house.id)?.toString() ?? "");
    const value = text.trim() === "" ? null : Number(text);
    const previous = previousKnown(bills, readings, house.id, connection.utilityId, when);
    const saved = readings.find(
      (r) =>
        r.propertyId === house.id &&
        r.utilityId === connection.utilityId &&
        dayKey(new Date(r.date)) === dateKey,
    )?.previousValue;
    const fromText = typedFrom[house.id] ?? (saved ?? previous?.value)?.toString() ?? "";
    const from = fromText.trim() === "" ? null : Number(fromText);

    let error: string | null = null;
    if (from !== null && (!Number.isFinite(from) || from < 0)) error = "From reading is not valid.";
    else if (value !== null && (!Number.isFinite(value) || value < 0)) error = "Enter a valid number.";
    else if (value !== null && from !== null && value < from) {
      error = "To is lower than From. If the meter was replaced, set From to 0.";
    }
    const used = value !== null && from !== null && !error ? round(value - from) : null;
    return { house, text, fromText, value, from, previous, error, used };
  });

  const totalUsed = round(rows.reduce((sum, row) => sum + (row.used ?? 0), 0));
  const entries = rows.filter((row) => row.value !== null);
  const invalid = rows.some((row) => row.error) || !!dateError;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (invalid || entries.length === 0) return;
    setSaving(true);
    await onSave({
      dateKey,
      date: when.toISOString(),
      ...(fromKey && { periodFrom: new Date(`${fromKey}T00:00:00`).toISOString() }),
      readings: entries.map((row) => ({
        propertyId: row.house.id,
        value: row.value!,
        ...(row.from !== null && { previousValue: row.from }),
      })),
    });
    setSaving(false);
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[460px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">Enter readings</SheetTitle>
          <SheetDescription>
            {connection.name}: the sub-meter of each house. Leave a house&apos;s To reading blank to skip it.
          </SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-bold text-zinc-700">
                <span>From</span>
                <Input
                  className={input}
                  type="date"
                  value={fromKey}
                  max={dateKey || undefined}
                  onChange={(e) => setFromKey(e.target.value)}
                />
              </label>
              <label className="block space-y-1 text-xs font-bold text-zinc-700">
                <span>To (day read)</span>
                <Input
                  className={input}
                  type="date"
                  value={dateKey}
                  min={fromKey || undefined}
                  max={dayKey(new Date())}
                  onChange={(e) => setDateKey(e.target.value)}
                />
              </label>
              {dateError ? (
                <p className="col-span-2 text-[11px] font-bold text-red-600">{dateError}</p>
              ) : (
                <p className="col-span-2 -mt-1 text-[11px] text-zinc-500">
                  The period these readings cover. From is filled in from the last billing paper.
                </p>
              )}
            </div>

            {houses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-200 py-4 text-center text-xs text-zinc-500">
                No houses are on this meter. Edit the meter to choose some.
              </p>
            ) : (
              <ul className="space-y-2">
                {rows.map(({ house, text, fromText, previous, error, used }) => (
                  <li key={house.id} className="rounded-xl bg-zinc-50 p-2.5">
                    <p className="truncate text-xs font-bold">{house.name}</p>
                    <p className="mb-1.5 truncate text-[11px] text-zinc-500">
                      {previous
                        ? `Last known: ${previous.value} on ${format(previous.date, "MMM d")} (${previous.from === "bill" ? "bill" : "reading"})`
                        : "No earlier reading. Type the From reading if you know it."}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                        From reading
                        <Input
                          className="h-8 rounded-lg border-zinc-200 bg-white px-2 text-base tabular-nums sm:text-xs"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          placeholder="—"
                          aria-label={`${house.name} from reading`}
                          value={fromText}
                          onChange={(e) => setTypedFrom((t) => ({ ...t, [house.id]: e.target.value }))}
                        />
                      </label>
                      <label className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                        To reading
                        <Input
                          className="h-8 rounded-lg border-zinc-200 bg-white px-2 text-base tabular-nums sm:text-xs"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          placeholder="Reading"
                          aria-label={`${house.name} to reading`}
                          value={text}
                          onChange={(e) => setTyped((t) => ({ ...t, [house.id]: e.target.value }))}
                        />
                      </label>
                      <div className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                        Consumed{utility?.unit && ` (${utility.unit})`}
                        <output
                          aria-label={`${house.name} consumed`}
                          className="flex h-8 items-center rounded-lg bg-zinc-100 px-2 text-xs font-black tabular-nums text-zinc-900"
                        >
                          {used !== null ? quantity(used) : "—"}
                        </output>
                      </div>
                    </div>
                    {error ? (
                      <p className="mt-1 text-[11px] font-bold text-red-600">{error}</p>
                    ) : (
                      used !== null && (
                        <p className="mt-1 text-[11px] text-zinc-500">
                          {rate !== null
                            ? `≈ ${peso(round(used * rate))} at ${peso(rate)} per ${unit}`
                            : "Add a billing paper to see the cost."}
                        </p>
                      )
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-zinc-100 p-4">
            <p className="mr-auto text-[11px] font-medium text-zinc-500">
              {entries.length} of {houses.length} to save
              {totalUsed > 0 && ` · total consumed ${quantity(totalUsed, utility?.unit)}`}
            </p>
            <button
              type="submit"
              disabled={saving || invalid || entries.length === 0}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              <Save className="size-3.5" aria-hidden />
              {saving ? "Saving..." : "Save readings"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
