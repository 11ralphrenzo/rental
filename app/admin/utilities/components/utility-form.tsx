"use client";

import { useForm } from "react-hook-form";
import { Save, Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Utility } from "@/models/utility";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

export default function UtilityForm({
  initial,
  takenNames,
  onSave,
  onDelete,
  onClose,
}: {
  /** A utility with an id is being edited; without one it is being added */
  initial: Partial<Utility>;
  /** Names of the other utilities, to stop two looking the same on a bill */
  takenNames: string[];
  onSave: (data: Utility) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const isEditing = !!initial.id;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Utility>({ defaultValues: initial });

  const submit = (data: Utility) =>
    onSave({ ...data, name: data.name.trim(), unit: data.unit?.trim() ?? "" });

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {isEditing ? `Edit ${initial.name}` : "Add utility"}
          </SheetTitle>
          <SheetDescription>
            {isEditing
              ? "Changes apply to new bills. Bills already made keep their old name and rate."
              : "It will be listed on every new bill."}
          </SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            <label className={`${label} col-span-2`}>
              <span>Name</span>
              <Input
                className={input}
                placeholder="e.g. Electricity"
                {...register("name", {
                  validate: (value) => {
                    const name = value?.trim().toLowerCase();
                    if (!name) return "Name is required.";
                    return (
                      !takenNames.some((taken) => taken.trim().toLowerCase() === name) ||
                      "You already have a utility with this name."
                    );
                  },
                })}
              />
              {errors.name && <span className="text-red-600">{errors.name.message}</span>}
            </label>

            <label className={label}>
              <span>Rate (₱)</span>
              <Input
                className={input}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                {...register("rate", {
                  required: "Rate is required.",
                  min: { value: 0, message: "Cannot be negative" },
                  setValueAs: (v) => (v === "" || v === undefined ? undefined : Number(v)),
                })}
              />
              {errors.rate && <span className="text-red-600">{errors.rate.message}</span>}
            </label>

            <label className={label}>
              <span>Per (optional)</span>
              <Input className={input} list="utility-units" maxLength={20} placeholder="e.g. kWh" {...register("unit")} />
              <datalist id="utility-units">
                {["kWh", "cu.m", "month"].map((unit) => (
                  <option key={unit} value={unit} />
                ))}
              </datalist>
            </label>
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
              {isSubmitting ? "Saving..." : isEditing ? "Update utility" : "Save utility"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
