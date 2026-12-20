"use client";

import { Controller, useForm } from "react-hook-form";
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
import { Property } from "@/models/property";
import { MAX_LABEL_LENGTH } from "@/lib/property-labels";

export const PROPERTY_TYPES = ["Apartment", "House", "Commercial", "Room"] as const;
export const PROPERTY_STATUSES = ["Available", "Occupied", "Maintenance"] as const;

const input = "h-9 rounded-lg border-zinc-200 text-sm";
const label = "block space-y-1 text-xs font-bold text-zinc-700";

export default function PropertyForm({
  initial,
  groups,
  onSave,
  onDelete,
  onClose,
}: {
  /** A property with an id is being edited; without one it is being added */
  initial: Partial<Property>;
  /** Groups already in use, offered as suggestions */
  groups: string[];
  onSave: (data: Property) => Promise<void>;
  onDelete: () => void;
  onClose: () => void;
}) {
  const isEditing = !!initial.id;
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Property>({ defaultValues: initial });

  // A cleared field has to be sent as 0, or the server keeps the old number
  const count = {
    min: { value: 0, message: "Cannot be negative" },
    setValueAs: (v: unknown) => (v === "" ? 0 : v === undefined ? v : Number(v)),
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="truncate pr-8">
            {isEditing ? `Edit ${initial.name}` : "Add property"}
          </SheetTitle>
          <SheetDescription>Fill out the property details below.</SheetDescription>
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit(onSave)}>
          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4">
            <label className={`${label} col-span-2`}>
              <span>Name</span>
              <Input
                className={input}
                placeholder="e.g. Unit 101"
                {...register("name", { required: "Name is required." })}
              />
              {errors.name && <span className="text-red-600">{errors.name.message}</span>}
            </label>

            {(
              [
                ["type", "Type", PROPERTY_TYPES],
                ["status", "Status", PROPERTY_STATUSES],
              ] as const
            ).map(([name, title, options]) => (
              <div key={name} className={label}>
                <span>{title}</span>
                <Controller
                  control={control}
                  name={name}
                  render={({ field }) => (
                    <Select value={field.value ?? ""} onValueChange={field.onChange}>
                      <SelectTrigger size="sm" aria-label={title} className="w-full rounded-lg">
                        <SelectValue placeholder="Not set" />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            ))}

            <label className={`${label} col-span-2`}>
              <span>Monthly rent (₱)</span>
              <Input
                className={input}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                {...register("monthly", {
                  required: "Monthly rent is required.",
                  min: { value: 0, message: "Cannot be negative" },
                  setValueAs: (v) => (v === "" ? undefined : Number(v)),
                })}
              />
              {errors.monthly && <span className="text-red-600">{errors.monthly.message}</span>}
            </label>

            <label className={label}>
              <span>Bedrooms</span>
              <Input className={input} type="number" min={0} placeholder="0" {...register("bedrooms", count)} />
              {errors.bedrooms && <span className="text-red-600">{errors.bedrooms.message}</span>}
            </label>
            <label className={label}>
              <span>Bathrooms</span>
              <Input className={input} type="number" min={0} placeholder="0" {...register("bathrooms", count)} />
              {errors.bathrooms && <span className="text-red-600">{errors.bathrooms.message}</span>}
            </label>

          <label className={`${label} col-span-2`}>
            <span>Group (optional)</span>
            <Input
              className={input}
              list="property-groups"
              maxLength={MAX_LABEL_LENGTH}
              placeholder="e.g. Building A"
              {...register("group")}
            />
            <datalist id="property-groups">
              {groups.map((group) => (
                <option key={group} value={group} />
              ))}
            </datalist>
          </label>

            <label className={`${label} col-span-2`}>
              <span>Address (optional)</span>
              <Input className={input} placeholder="123 Main St." {...register("address")} />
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
              {isSubmitting ? "Saving..." : isEditing ? "Update property" : "Save property"}
            </button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
