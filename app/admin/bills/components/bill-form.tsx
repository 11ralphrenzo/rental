"use client";

import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { Download, Eye, Plus, Save, Trash2, TriangleAlert, X, Zap } from "lucide-react";
import { format } from "date-fns";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { Utility } from "@/models/utility";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { rateFor } from "../../utilities/components/connections";
import { readingsOf } from "../../utilities/components/readings";
import { BillStatus } from "@/lib/enum";
import { BillStatusOptions } from "@/lib/utils";
import {
  billingDate,
  monthKey,
  peso,
  statusOf,
  toDate,
} from "../../components/dashboard-utils";
import { lastReading, lineTotal, round } from "./bill-math";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const small = "h-8 rounded-lg border-zinc-200 bg-white px-2 text-base sm:text-xs";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

type Line = {
  utilityId: string;
  name: string;
  unit: string;
  /** Blank number fields are null: undefined would bring the old value back */
  rate: number | null;
  prev: number | null;
  curr: number | null;
  total: number;
  /** Set when Current came from a saved reading, which is the day it was read */
  readOn?: string;
  readValue?: number;
};

type Values = {
  renterId: string;
  /** yyyy-MM-dd, as the date input gives it */
  month: string;
  status: BillStatus;
  rent: number | null;
  utilities: Line[];
  customCharges: { name: string; amount: number | null }[];
};

const toInput = (value: unknown) => {
  const date = toDate(value);
  return date ? format(date, "yyyy-MM-dd") : "";
};

const number = { setValueAs: (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v)) };

const statusName = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();

export default function BillForm({
  bill,
  renterId,
  renters,
  utilities,
  bills,
  connections = [],
  papers = [],
  readings = [],
  onSave,
  onDelete,
  onPdf,
  onClose,
}: {
  /** The bill being edited, if any */
  bill?: Bill;
  /** For a new bill: who it is for, when that is already known */
  renterId?: string;
  renters: Renter[];
  utilities: Utility[];
  bills: Bill[];
  /** Main meters and their papers: a house on one is billed at that meter's rate */
  connections?: Connection[];
  papers?: MainBill[];
  /** Sub-meter readings entered on the Utilities page, used to fill in a new bill */
  readings?: MeterReading[];
  onSave: (data: Bill) => Promise<void>;
  onDelete: () => void;
  onPdf: (action: "view" | "download") => void;
  onClose: () => void;
}) {
  const lineFor = (utility: Utility, renter: string, options?: { before?: Date; excludeId?: string }): Line => {
    const house = renters.find((r) => r.id === renter)?.propertyId;
    let prev = lastReading(bills, renter, utility.id, options);
    let curr: number | null = null;
    let readOn: string | undefined;
    let readValue: number | undefined;

    // A new bill picks up the readings taken on the Utilities page
    if (!options && house) {
      const [latest, before] = readingsOf(readings, house, utility.id).filter(
        (r) => (toDate(r.date)?.getTime() ?? 0) <= Date.now(),
      );
      if (latest && latest.previousValue != null) {
        // The From and To readings were entered together, so use them as they are
        prev = latest.previousValue;
        if (lastReading(bills, renter, utility.id, options) !== latest.value) {
          curr = latest.value;
          readOn = toInput(latest.date);
          readValue = latest.value;
        }
      } else if (latest && prev > 0 && latest.value > prev) {
        curr = latest.value;
        readOn = toInput(latest.date);
        readValue = latest.value;
      } else if (latest && prev === 0) {
        // With no earlier bill, one reading is only a starting point
        prev = before ? before.value : latest.value;
        if (before) {
          curr = latest.value;
          readOn = toInput(latest.date);
          readValue = latest.value;
        }
      }
    }

    return {
      utilityId: utility.id,
      name: utility.name,
      unit: utility.unit ?? "",
      rate:
        rateFor(connections, papers, utility.id, house) ??
        utility.rate,
      prev,
      curr,
      total: 0,
      readOn,
      readValue,
    };
  };

  // What a new bill starts with once the renter is known
  const startFor = (id: string) => {
    const renter = renters.find((r) => r.id === id);
    const today = new Date();
    return {
      rent: renter?.property?.monthly ?? null,
      month: toInput(renter?.billing_day ? billingDate(today, renter.billing_day) : today),
      utilities: renter ? utilities.map((u) => lineFor(u, id)) : [],
    };
  };

  // Worked out once, when the form opens
  const [defaults] = useState((): Values => {
    if (bill) {
      return {
        renterId: bill.renterId,
        month: toInput(bill.month),
        status: statusOf(bill),
        rent: bill.rent ?? null,
        utilities: (bill.utilities ?? []).map((u) => ({
          utilityId: u.utilityId,
          name: u.name,
          unit: u.unit ?? "",
          rate: u.rate ?? null,
          prev: u.prev ?? null,
          curr: u.curr || null,
          total: u.total || 0,
        })),
        customCharges: bill.customCharges ?? [],
      };
    }
    const id = renters.some((r) => r.id === renterId) ? renterId! : "";
    return { renterId: id, status: BillStatus.PENDING, customCharges: [], ...startFor(id) };
  });
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ defaultValues: defaults });

  const lines = useFieldArray({ control, name: "utilities" });
  const charges = useFieldArray({ control, name: "customCharges" });
  const values = useWatch({ control });

  // Totals are worked out from what is typed, rather than stored in the form
  const lineTotals = (values.utilities ?? []).map((line) => lineTotal(line));
  const grandTotal = round(
    (values.rent || 0) +
      lineTotals.reduce((sum, total) => sum + total, 0) +
      (values.customCharges ?? []).reduce((sum, c) => sum + (c.amount || 0), 0),
  );

  const chooseRenter = (id: string) => {
    const next = startFor(id);
    setValue("rent", next.rent);
    setValue("month", next.month);
    lines.replace(next.utilities);
  };

  const renter = renters.find((r) => r.id === values.renterId);
  const chosen = toDate(values.month ? `${values.month}T00:00:00` : null);
  const duplicate =
    !!chosen &&
    bills.some((other) => {
      const date = toDate(other.month);
      return (
        other.id !== bill?.id &&
        other.renterId === values.renterId &&
        statusOf(other) !== BillStatus.CANCELLED &&
        !!date &&
        monthKey(date) === monthKey(chosen)
      );
    });

  const missing = utilities.filter(
    (u) => !values.utilities?.some((line) => line.utilityId === u.id),
  );
  const chargeNames = [...new Set(bills.flatMap((b) => b.customCharges?.map((c) => c.name) ?? []))];

  const submit = (data: Values) => {
    const items = data.utilities.map((line) => {
      // Carry an unread meter's reading forward to the next bill
      const curr = line.curr || line.prev || 0;
      return {
        utilityId: line.utilityId,
        name: line.name,
        unit: line.unit,
        rate: line.rate ?? 0,
        prev: line.prev ?? 0,
        curr,
        total: lineTotal(line),
      };
    });
    const customCharges = data.customCharges.map((c) => ({ name: c.name.trim(), amount: c.amount ?? 0 }));
    // Leave the saved time alone unless the date itself was changed
    const month =
      bill && data.month === toInput(bill.month)
        ? bill.month
        : new Date(`${data.month}T00:00:00`).toISOString();

    return onSave({
      ...(bill && { id: bill.id }),
      renterId: data.renterId,
      month,
      status: data.status,
      rent: data.rent ?? 0,
      utilities: items,
      customCharges,
      total: round(
        (data.rent ?? 0) +
          items.reduce((sum, u) => sum + u.total, 0) +
          customCharges.reduce((sum, c) => sum + c.amount, 0),
      ),
    } as Bill);
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {bill ? `Edit ${bill.renter?.name ?? "bill"}` : "New bill"}
          </SheetTitle>
          <SheetDescription>
            {renter?.property?.name ?? bill?.renter?.property?.name ?? "Fill out the bill details below."}
          </SheetDescription>
          {bill && (
            <div className="flex gap-2 pt-1">
              {(
                [
                  ["view", "View PDF", Eye],
                  ["download", "Download PDF", Download],
                ] as const
              ).map(([action, title, Icon]) => (
                <button
                  key={action}
                  type="button"
                  onClick={() => onPdf(action)}
                  className="flex h-7 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-bold hover:bg-zinc-50"
                >
                  <Icon className="size-3.5" aria-hidden />
                  {title}
                </button>
              ))}
            </div>
          )}
        </SheetHeader>

        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <div className="grid grid-cols-2 gap-3">
              <div className={`${label} col-span-2`}>
                <span>Renter</span>
                <Controller
                  control={control}
                  name="renterId"
                  rules={{ required: "Renter is required." }}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      // The hidden native select reports "" before its options exist
                      onValueChange={(id) => {
                        if (!id) return;
                        field.onChange(id);
                        chooseRenter(id);
                      }}
                      disabled={!!bill}
                    >
                      <SelectTrigger size="sm" aria-label="Renter" className="w-full rounded-lg">
                        <SelectValue placeholder={bill ? bill.renter?.name ?? "Unknown renter" : "Select renter"} />
                      </SelectTrigger>
                      <SelectContent>
                        {[...renters]
                          .sort((a, b) => Number(a.active === false) - Number(b.active === false))
                          .map((r) => (
                            <SelectItem key={r.id} value={r.id}>
                              {r.name}
                              <span className="text-xs text-zinc-500">
                                {r.active === false ? "inactive" : r.property?.name}
                              </span>
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.renterId && <span className="text-red-600">{errors.renterId.message}</span>}
              </div>

              <label className={label}>
                <span>Bill date</span>
                <Input className={input} type="date" {...register("month", { required: "Date is required." })} />
                {errors.month && <span className="text-red-600">{errors.month.message}</span>}
              </label>

              <div className={label}>
                <span>Status</span>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                      <SelectTrigger size="sm" aria-label="Status" className="w-full rounded-lg">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BillStatusOptions.map((status) => (
                          <SelectItem key={status} value={status}>
                            {statusName(status)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <label className={`${label} col-span-2`}>
                <span>Rent (₱)</span>
                <Input
                  className={input}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  {...register("rent", { ...number, required: "Rent is required." })}
                />
                {errors.rent && <span className="text-red-600">{errors.rent.message}</span>}
              </label>
            </div>

            {duplicate && (
              <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-800">
                <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                There is already a bill for {renter?.name ?? "this renter"} in {format(chosen!, "MMMM yyyy")}.
              </p>
            )}

            {!values.renterId ? (
              <p className="rounded-lg border border-dashed border-zinc-200 py-4 text-center text-xs text-zinc-500">
                Pick a renter to fill in the rent and meter readings.
              </p>
            ) : (
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-zinc-700">Utilities</h3>
                {lines.fields.map((field, index) => {
                  const error = errors.utilities?.[index];
                  const unread = !values.utilities?.[index]?.curr && !!values.utilities?.[index]?.prev;
                  return (
                    <fieldset key={field.id} className="rounded-xl bg-zinc-50 p-2.5">
                      <div className="mb-1.5 flex items-center gap-1.5">
                        <Zap className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
                        <legend className="min-w-0 flex-1 truncate text-xs font-bold">
                          {field.name}
                          {field.unit && <span className="font-medium text-zinc-500"> per {field.unit}</span>}
                        </legend>
                        <span className="text-sm font-black tabular-nums">{peso(lineTotals[index] ?? 0)}</span>
                        <button
                          type="button"
                          onClick={() => lines.remove(index)}
                          aria-label={`Remove ${field.name} from this bill`}
                          title="Remove from this bill"
                          className="flex size-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white hover:text-red-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                          Rate
                          <Input
                            className={small}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            aria-label={`${field.name} rate`}
                            {...register(`utilities.${index}.rate`, { ...number, required: "Rate is required." })}
                          />
                        </label>
                        <label className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                          Previous
                          <Input
                            className={small}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            aria-label={`${field.name} previous reading`}
                            {...register(`utilities.${index}.prev`, {
                              ...number,
                              validate: (v) =>
                                v !== null || !getValues(`utilities.${index}.curr`) || "Previous reading is required.",
                            })}
                          />
                        </label>
                        <label className="space-y-0.5 text-[10px] font-bold text-zinc-500">
                          Current
                          <Input
                            className={small}
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            placeholder="—"
                            aria-label={`${field.name} current reading`}
                            {...register(`utilities.${index}.curr`, {
                              ...number,
                              validate: (v) =>
                                !v ||
                                v >= (getValues(`utilities.${index}.prev`) || 0) ||
                                "Lower than the previous reading. If the meter was replaced, set Previous to 0.",
                            })}
                          />
                        </label>
                      </div>
                      {error ? (
                        <p className="mt-1 text-[11px] font-bold text-red-600">
                          {error.curr?.message ?? error.prev?.message ?? error.rate?.message}
                        </p>
                      ) : values.utilities?.[index]?.readOn && values.utilities?.[index]?.curr === values.utilities?.[index]?.readValue ? (
                        <p className="mt-1 text-[11px] text-zinc-500">
                          Current is the reading taken on {values.utilities[index].readOn}.
                        </p>
                      ) : (
                        unread && <p className="mt-1 text-[11px] text-zinc-500">No current reading: nothing charged.</p>
                      )}
                    </fieldset>
                  );
                })}
                {missing.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {missing.map((utility) => (
                      <button
                        key={utility.id}
                        type="button"
                        onClick={() =>
                          lines.append(
                            lineFor(utility, values.renterId!, bill && { before: chosen ?? undefined, excludeId: bill.id }),
                          )
                        }
                        className="flex h-7 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-xs font-bold hover:bg-zinc-50"
                      >
                        <Plus className="size-3" aria-hidden />
                        {utility.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700">Other charges</h3>
                <button
                  type="button"
                  onClick={() => charges.append({ name: "", amount: null })}
                  className="flex h-7 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-xs font-bold hover:bg-zinc-50"
                >
                  <Plus className="size-3" aria-hidden />
                  Add charge
                </button>
              </div>
              {charges.fields.map((field, index) => (
                <div key={field.id} className="space-y-1">
                  <div className="flex gap-2">
                    <Input
                      className={`${small} flex-1`}
                      list="charge-names"
                      placeholder="e.g. Late fee"
                      aria-label="Charge name"
                      {...register(`customCharges.${index}.name`, {
                        validate: (v) => !!v?.trim() || "Name the charge.",
                      })}
                    />
                    <Input
                      className={`${small} w-28`}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      placeholder="₱0.00"
                      aria-label="Charge amount"
                      {...register(`customCharges.${index}.amount`, { ...number, required: "Enter an amount." })}
                    />
                    <button
                      type="button"
                      onClick={() => charges.remove(index)}
                      aria-label="Remove charge"
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  {errors.customCharges?.[index] && (
                    <p className="text-[11px] font-bold text-red-600">
                      {errors.customCharges[index]?.name?.message ?? errors.customCharges[index]?.amount?.message}
                    </p>
                  )}
                </div>
              ))}
              <datalist id="charge-names">
                {chargeNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex items-center gap-2 border-t border-zinc-100 p-4">
            <div className="mr-auto min-w-0">
              <span className="block text-[11px] font-bold text-zinc-500">Total</span>
              <span data-testid="bill-total" className="block truncate text-lg font-black tabular-nums leading-6">
                {peso(grandTotal)}
              </span>
            </div>
            {bill && (
              <button
                type="button"
                onClick={onDelete}
                disabled={isSubmitting}
                aria-label="Delete bill"
                title="Delete bill"
                className="flex size-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="size-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting || !values.renterId}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              <Save className="size-3.5" aria-hidden />
              {isSubmitting ? "Saving..." : bill ? "Update bill" : "Save bill"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
