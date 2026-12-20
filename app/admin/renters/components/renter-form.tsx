"use client";

import { Controller, useForm } from "react-hook-form";
import { RefreshCw, Save, Trash2 } from "lucide-react";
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
import { Renter } from "@/models/renter";
import { Property } from "@/models/property";
import { toDate } from "../../components/dashboard-utils";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

export type RenterValues = {
  name: string;
  propertyId: string;
  pin_hash: string;
  active: boolean;
  billing_day: number;
  /** ISO timestamps; an empty end date means the lease is ongoing */
  start_date: string;
  end_date: string;
};

// Not from the "crypto" module: that ships a large polyfill to the browser
const newPin = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(2)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();

// Date inputs work in yyyy-MM-dd, the database in ISO timestamps
const toInput = (value: unknown) => {
  const date = toDate(value);
  return date ? format(date, "yyyy-MM-dd") : "";
};
const fromInput = (value: string) => (value ? new Date(`${value}T00:00:00`).toISOString() : "");

export default function RenterForm({
  initial,
  properties,
  occupants,
  onSave,
  onDelete,
  onClose,
}: {
  /** A renter with an id is being edited; without one they are being added */
  initial: Partial<Renter>;
  properties: Property[];
  /** Names of the active renters in each unit */
  occupants: Map<string, string[]>;
  onSave: (values: RenterValues) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const isEditing = !!initial.id;
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RenterValues>({
    defaultValues: {
      name: initial.name ?? "",
      // A unit that has since been deleted has to be picked again
      propertyId: properties.some((p) => p.id === initial.propertyId) ? initial.propertyId! : "",
      pin_hash: initial.pin_hash || newPin(),
      active: initial.active !== false,
      billing_day: initial.billing_day as number,
      start_date: toInput(initial.start_date),
      end_date: toInput(initial.end_date),
    },
  });

  const submit = (values: RenterValues) =>
    onSave({
      ...values,
      name: values.name.trim(),
      pin_hash: values.pin_hash.trim().toUpperCase(),
      start_date: fromInput(values.start_date),
      end_date: fromInput(values.end_date),
    });

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {isEditing ? `Edit ${initial.name}` : "Add renter"}
          </SheetTitle>
          <SheetDescription>Fill out the renter details below.</SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            <label className={`${label} col-span-2`}>
              <span>Name</span>
              <Input
                className={input}
                placeholder="e.g. John Doe"
                {...register("name", { validate: (v) => !!v?.trim() || "Name is required." })}
              />
              {errors.name && <span className="text-red-600">{errors.name.message}</span>}
            </label>

            <div className={`${label} col-span-2`}>
              <span>Unit</span>
              <Controller
                control={control}
                name="propertyId"
                rules={{ required: "Unit is required." }}
                render={({ field }) => (
                  // The hidden native select reports "" before its options exist
                  <Select value={field.value ?? ""} onValueChange={(v) => v && field.onChange(v)}>
                    <SelectTrigger size="sm" aria-label="Unit" className="w-full rounded-lg">
                      <SelectValue placeholder="Select unit" />
                    </SelectTrigger>
                    <SelectContent>
                      {properties.map((property) => (
                        <SelectItem key={property.id} value={property.id}>
                          {property.name}
                          <span className="text-xs text-zinc-500">
                            {occupants.get(property.id)?.join(", ") ?? "vacant"}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.propertyId && <span className="text-red-600">{errors.propertyId.message}</span>}
            </div>

            <label className={label}>
              <span>Billing day (1–31)</span>
              <Input
                className={input}
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                placeholder="1"
                {...register("billing_day", {
                  required: "Billing day is required.",
                  min: { value: 1, message: "Minimum 1" },
                  max: { value: 31, message: "Maximum 31" },
                  setValueAs: (v) => (v === "" || v === undefined ? undefined : Number(v)),
                })}
              />
              {errors.billing_day && <span className="text-red-600">{errors.billing_day.message}</span>}
            </label>

            <div className={label}>
              <span>Status</span>
              <Controller
                control={control}
                name="active"
                render={({ field }) => (
                  <Select
                    value={field.value === undefined ? "" : String(field.value)}
                    onValueChange={(v) => v && field.onChange(v === "true")}
                  >
                    <SelectTrigger size="sm" aria-label="Status" className="w-full rounded-lg">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Active</SelectItem>
                      <SelectItem value="false">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <label className={label}>
              <span>Start date</span>
              <Input className={input} type="date" {...register("start_date", { required: "Start date is required." })} />
              {errors.start_date && <span className="text-red-600">{errors.start_date.message}</span>}
            </label>

            <div className={label}>
              <span className="flex justify-between">
                <label htmlFor="end_date">End date</label>
                <button
                  type="button"
                  onClick={() => setValue("end_date", "", { shouldValidate: true })}
                  className="font-medium text-zinc-500 underline hover:text-zinc-900"
                >
                  Clear
                </button>
              </span>
              <Input
                id="end_date"
                className={input}
                type="date"
                {...register("end_date", {
                  validate: (v) =>
                    !v || !getValues("start_date") || v >= getValues("start_date") || "Ends before it starts.",
                })}
              />
              {errors.end_date && <span className="text-red-600">{errors.end_date.message}</span>}
            </div>

            <div className={`${label} col-span-2`}>
              <label htmlFor="pin_hash">PIN</label>
              <div className="flex gap-2">
                <Input
                  id="pin_hash"
                  className={`${input} font-mono uppercase tracking-widest`}
                  maxLength={12}
                  {...register("pin_hash", { validate: (v) => !!v?.trim() || "PIN is required." })}
                />
                <button
                  type="button"
                  onClick={() => setValue("pin_hash", newPin(), { shouldValidate: true })}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 font-bold hover:bg-zinc-50"
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  New
                </button>
              </div>
              {errors.pin_hash && <span className="text-red-600">{errors.pin_hash.message}</span>}
            </div>
          </div>

          <div className="flex gap-2 border-t border-zinc-100 p-4">
            {isEditing && (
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
              {isSubmitting ? "Saving..." : isEditing ? "Update renter" : "Save renter"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
