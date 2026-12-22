"use client";

import { Controller, useForm, useWatch } from "react-hook-form";
import { Save, Trash2 } from "lucide-react";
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
import { Connection } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import { cn } from "@/lib/utils";
import { colorOf, freeColor, METER_COLORS } from "./meter-colors";

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

type Values = Pick<Connection, "name" | "utilityId" | "provider" | "accountNo" | "propertyIds"> & { color: string };

export default function ConnectionForm({
  initial,
  utilities,
  properties,
  connections,
  onSave,
  onDelete,
  onClose,
}: {
  /** A meter with an id is being edited; without one it is being added */
  initial: Partial<Connection>;
  utilities: Utility[];
  properties: Property[];
  connections: Connection[];
  onSave: (data: Values) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const isEditing = !!initial.id;
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: {
      name: initial.name ?? "",
      utilityId: initial.utilityId ?? "",
      provider: initial.provider ?? "",
      accountNo: initial.accountNo ?? "",
      color: initial.id ? colorOf({ id: initial.id, color: initial.color }).key : freeColor(connections),
      propertyIds: initial.propertyIds ?? [],
    },
  });
  const utilityId = useWatch({ control, name: "utilityId" });

  // A house takes its rate for a utility from one meter only
  const takenBy = new Map<string, string>();
  for (const other of connections) {
    if (other.id === initial.id || other.utilityId !== utilityId) continue;
    other.propertyIds?.forEach((id) => takenBy.set(id, other.name));
  }

  const submit = (data: Values) =>
    onSave({
      ...data,
      name: data.name.trim(),
      provider: data.provider?.trim() ?? "",
      accountNo: data.accountNo?.trim() ?? "",
      propertyIds: data.propertyIds.filter((id) => !takenBy.has(id)),
    });

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {isEditing ? `Edit ${initial.name}` : "Add main meter"}
          </SheetTitle>
          <SheetDescription>
            The utility company&apos;s meter that the houses&apos; sub-meters are connected to.
          </SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(submit)}>
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            <label className={`${label} col-span-2`}>
              <span>Name</span>
              <Input
                className={input}
                placeholder="e.g. Place A – Electricity"
                {...register("name", { validate: (v) => !!v?.trim() || "Name is required." })}
              />
              {errors.name && <span className="text-red-600">{errors.name.message}</span>}
            </label>

            <div className={`${label} col-span-2`}>
              <span>Utility</span>
              <Controller
                control={control}
                name="utilityId"
                rules={{ required: "Pick the utility this meter supplies." }}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={(v) => v && field.onChange(v)}>
                    <SelectTrigger size="sm" aria-label="Utility" className="w-full rounded-lg">
                      <SelectValue placeholder="Select utility" />
                    </SelectTrigger>
                    <SelectContent>
                      {utilities.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {utilities.length === 0 && (
                <span className="font-medium text-zinc-500">Add a utility such as Electricity first.</span>
              )}
              {errors.utilityId && <span className="text-red-600">{errors.utilityId.message}</span>}
            </div>

            <label className={label}>
              <span>Provider (optional)</span>
              <Input className={input} placeholder="e.g. VECO" {...register("provider")} />
            </label>
            <label className={label}>
              <span>Account no. (optional)</span>
              <Input className={input} inputMode="numeric" {...register("accountNo")} />
            </label>

            <div className={`${label} col-span-2`}>
              <span>Colour tag</span>
              <Controller
                control={control}
                name="color"
                render={({ field }) => (
                  <div role="radiogroup" aria-label="Colour tag" className="flex flex-wrap gap-2">
                    {METER_COLORS.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        role="radio"
                        aria-checked={field.value === c.key}
                        aria-label={c.label}
                        title={c.label}
                        onClick={() => field.onChange(c.key)}
                        className={cn(
                          "size-7 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50",
                          c.bar,
                          field.value === c.key ? "ring-2 ring-zinc-900 ring-offset-2" : "opacity-70 hover:opacity-100",
                        )}
                      />
                    ))}
                  </div>
                )}
              />
            </div>

            <div className={`${label} col-span-2`}>
              <span>Houses on this meter</span>
              <Controller
                control={control}
                name="propertyIds"
                render={({ field }) => (
                  <ul className="max-h-64 space-y-1 overflow-y-auto rounded-xl bg-zinc-50 p-2">
                    {properties.length === 0 && (
                      <li className="py-2 text-center font-medium text-zinc-500">No houses yet.</li>
                    )}
                    {properties.map((p) => {
                      const other = takenBy.get(p.id);
                      const checked = !other && field.value.includes(p.id);
                      return (
                        <li key={p.id}>
                          <label className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5 font-medium has-[:disabled]:opacity-50">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!!other}
                              onChange={() =>
                                field.onChange(
                                  checked ? field.value.filter((id) => id !== p.id) : [...field.value, p.id],
                                )
                              }
                              className="size-4 accent-zinc-900"
                            />
                            <span className="min-w-0 flex-1 truncate">{p.name}</span>
                            <span className="shrink-0 text-[11px] text-zinc-500">
                              {other ? `on ${other}` : p.group}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              />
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
              {isSubmitting ? "Saving..." : isEditing ? "Update meter" : "Save meter"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
