"use client";

import { useForm, useWatch } from "react-hook-form";
import { format } from "date-fns";
import { Save, Trash2, TriangleAlert } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Connection, MainBill } from "@/models/connection";
import { Utility } from "@/models/utility";
import { peso, toDate } from "../../components/dashboard-utils";
import { newestFirst, nextPeriodStart, paperRate } from "./connections";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

type Values = {
  periodStart: string;
  periodEnd: string;
  units: number | null;
  amount: number | null;
  dueDate: string;
  paid: boolean;
  notes: string;
};

const toInput = (value: unknown) => {
  const date = toDate(value);
  return date ? format(date, "yyyy-MM-dd") : "";
};
const toIso = (value: string) => new Date(`${value}T00:00:00`).toISOString();
const number = { setValueAs: (v: unknown) => (v === "" || v == null ? null : Number(v)) };

export default function PaperForm({
  connection,
  utility,
  paper,
  papers,
  onSave,
  onDelete,
  onClose,
}: {
  connection: Connection;
  utility?: Utility;
  /** The paper being edited, if any */
  paper?: MainBill;
  /** Every paper of this meter, to start the period where the last one ended */
  papers: MainBill[];
  onSave: (data: Partial<MainBill>) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const unit = utility?.unit || "unit";
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: paper
      ? {
          periodStart: toInput(paper.periodStart),
          periodEnd: toInput(paper.periodEnd),
          units: paper.units,
          amount: paper.amount,
          dueDate: toInput(paper.dueDate),
          paid: paper.paid,
          notes: paper.notes ?? "",
        }
      : {
          periodStart: toInput(nextPeriodStart(papers)),
          periodEnd: "",
          units: null,
          amount: null,
          dueDate: "",
          paid: false,
          notes: "",
        },
  });
  const values = useWatch({ control });

  const rate = paperRate({ units: values.units ?? 0, amount: values.amount ?? 0 });
  const overlaps = newestFirst(papers).find((other) => {
    if (other.id === paper?.id || !values.periodStart || !values.periodEnd) return false;
    const start = toInput(other.periodStart);
    const end = toInput(other.periodEnd);
    return values.periodStart <= end && values.periodEnd >= start;
  });

  const submit = (data: Values) =>
    onSave({
      ...(paper && { id: paper.id }),
      connectionId: connection.id,
      periodStart: toIso(data.periodStart),
      periodEnd: toIso(data.periodEnd),
      units: data.units ?? 0,
      amount: data.amount ?? 0,
      ...(data.dueDate && { dueDate: toIso(data.dueDate) }),
      paid: data.paid,
      notes: data.notes,
    });

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {paper ? "Edit billing paper" : "Add billing paper"}
          </SheetTitle>
          <SheetDescription>
            {[connection.name, connection.provider].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            <label className={label}>
              <span>Period from</span>
              <Input className={input} type="date" {...register("periodStart", { required: "Required." })} />
              {errors.periodStart && <span className="text-red-600">{errors.periodStart.message}</span>}
            </label>
            <label className={label}>
              <span>Period to</span>
              <Input
                className={input}
                type="date"
                {...register("periodEnd", {
                  required: "Required.",
                  validate: (v, form) => !form.periodStart || v >= form.periodStart || "Before the start.",
                })}
              />
              {errors.periodEnd && <span className="text-red-600">{errors.periodEnd.message}</span>}
            </label>

            {overlaps && (
              <p className="col-span-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-800">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                Overlaps the paper for {toInput(overlaps.periodStart)} to {toInput(overlaps.periodEnd)}.
              </p>
            )}

            <label className={label}>
              <span>Consumption ({unit})</span>
              <Input
                className={input}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0"
                {...register("units", {
                  ...number,
                  required: "Required.",
                  min: { value: 0.01, message: "Must be above 0." },
                })}
              />
              {errors.units && <span className="text-red-600">{errors.units.message}</span>}
            </label>
            <label className={label}>
              <span>Amount due (₱)</span>
              <Input
                className={input}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                {...register("amount", {
                  ...number,
                  required: "Required.",
                  min: { value: 0, message: "Cannot be negative." },
                })}
              />
              {errors.amount && <span className="text-red-600">{errors.amount.message}</span>}
            </label>

            <p className="col-span-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs">
              <span className="font-medium text-zinc-500">Rate for renters </span>
              <span className="font-black tabular-nums">
                {rate !== null ? `${peso(rate)} per ${unit}` : "—"}
              </span>
              <span className="block text-[11px] text-zinc-500">
                Amount divided by consumption. New bills for the houses on this meter use it.
              </span>
            </p>

            <label className={label}>
              <span>Due date (optional)</span>
              <Input className={input} type="date" {...register("dueDate")} />
            </label>
            <label className="flex items-end gap-2 pb-2 text-xs font-bold text-zinc-700">
              <input type="checkbox" className="size-4 accent-zinc-900" {...register("paid")} />
              Already paid
            </label>

            <label className={`${label} col-span-2`}>
              <span>Notes (optional)</span>
              <Input className={input} maxLength={200} placeholder="e.g. Reference no." {...register("notes")} />
            </label>
          </div>

          <div className="flex gap-2 border-t border-zinc-100 p-4">
            {paper && (
              <button
                type="button"
                onClick={onDelete}
                disabled={isSubmitting}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" aria-hidden />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              <Save className="size-3.5" aria-hidden />
              {isSubmitting ? "Saving..." : paper ? "Update paper" : "Save paper"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
