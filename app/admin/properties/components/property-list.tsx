"use client";

import Link from "next/link";
import { ChevronDown, Copy, MoreHorizontal, Pencil, Trash2, TriangleAlert, UsersRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Property } from "@/models/property";
import { Renter } from "@/models/renter";
import { cn } from "@/lib/utils";
import { card, peso } from "../../components/dashboard-utils";
import { PROPERTY_STATUSES } from "./property-form";

export const STATUS_COLORS: Record<string, string> = {
  Occupied: "#10b981",
  Available: "#3b82f6",
  Maintenance: "#f59e0b",
  "No status": "#a1a1aa",
};

export const statusName = (property: Property) => property.status || "No status";

/** Why the status disagrees with the renters assigned to the unit, if it does */
export const statusProblem = (property: Property, renters: Renter[]) => {
  if (property.status === "Occupied" && renters.length === 0)
    return "Marked occupied, but has no renter";
  if (property.status !== "Occupied" && renters.length > 0)
    return `Has a renter, but is marked ${statusName(property).toLowerCase()}`;
  return null;
};

export type PropertyRow = {
  property: Property;
  /** Active renters assigned to the unit; null while still loading */
  renters: Renter[] | null;
};

type Actions = {
  onEdit: (property: Property) => void;
  onDuplicate: (property: Property) => void;
  onDelete: (property: Property) => void;
  onStatusChange: (property: Property, status: NonNullable<Property["status"]>) => void;
};

const details = (p: Property) =>
  [p.group, p.type, p.bedrooms ? `${p.bedrooms} bed` : null, p.bathrooms ? `${p.bathrooms} bath` : null, p.address]
    .filter(Boolean)
    .join(" · ") || "No details";

function StatusMenu({ property, onStatusChange }: { property: Property } & Pick<Actions, "onStatusChange">) {
  const name = statusName(property);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Status of ${property.name}: ${name}. Change`}
        className="flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2 text-[11px] font-bold outline-none hover:bg-zinc-50 focus-visible:ring-[3px] focus-visible:ring-primary/50"
      >
        <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_COLORS[name] }} aria-hidden />
        {name}
        <ChevronDown className="size-3 text-zinc-400" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={property.status}
          onValueChange={(value) => onStatusChange(property, value as NonNullable<Property["status"]>)}
        >
          {PROPERTY_STATUSES.map((status) => (
            <DropdownMenuRadioItem key={status} value={status} className="text-xs">
              {status}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ActionMenu({ property, onEdit, onDuplicate, onDelete }: { property: Property } & Actions) {
  return (
    // Not modal: the dialog or drawer an item opens has to be able to take focus
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`Actions for ${property.name}`}
        className="flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 outline-none hover:bg-zinc-100 focus-visible:ring-[3px] focus-visible:ring-primary/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onEdit(property)}>
          <Pencil className="size-3.5" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDuplicate(property)}>
          <Copy className="size-3.5" /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(property)}>
          <Trash2 className="size-3.5" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RenterNames({ renters }: { renters: Renter[] | null }) {
  if (!renters) return <span className="text-zinc-400">…</span>;
  if (renters.length === 0) return <span className="text-zinc-400">No renter</span>;
  return (
    <Link href="/admin/renters" className="flex min-w-0 items-center gap-1 hover:underline">
      <UsersRound className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{renters.map((r) => r.name).join(", ")}</span>
    </Link>
  );
}

function Problem({ property, renters }: PropertyRow) {
  const problem = renters && statusProblem(property, renters);
  if (!problem) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-amber-700">
      <TriangleAlert className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{problem}</span>
    </p>
  );
}

export function PropertyGrid({ rows, ...actions }: { rows: PropertyRow[] } & Actions) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {rows.map(({ property, renters }) => (
        <li key={property.id} className={cn(card, "min-w-0 p-3")}>
          <div className="flex items-start gap-1">
            <button
              type="button"
              onClick={() => actions.onEdit(property)}
              className="min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50"
            >
              <h3 className="truncate text-sm font-bold">{property.name}</h3>
              <p className="truncate text-[11px] text-zinc-500">{details(property)}</p>
            </button>
            <ActionMenu property={property} {...actions} />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="truncate text-base font-black tabular-nums">
              {peso(property.monthly || 0)}
              <span className="text-xs font-medium text-zinc-500">/mo</span>
            </p>
            <StatusMenu property={property} onStatusChange={actions.onStatusChange} />
          </div>

          <div className="mt-2 border-t border-zinc-100 pt-2 text-xs text-zinc-600">
            <RenterNames renters={renters} />
            <Problem property={property} renters={renters} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PropertyTable({ rows, ...actions }: { rows: PropertyRow[] } & Actions) {
  return (
    <div className={cn(card, "p-2")}>
      <table className="w-full text-xs">
        <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-2 py-1.5 font-bold">Property</th>
            <th className="hidden px-2 py-1.5 font-bold md:table-cell">Renter</th>
            <th className="px-2 py-1.5 text-right font-bold">Rent</th>
            <th className="hidden px-2 py-1.5 font-bold sm:table-cell">Status</th>
            <th className="w-8">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-50">
          {rows.map(({ property, renters }) => (
            <tr key={property.id} className="hover:bg-zinc-50">
              {/* w-full + max-w-0 lets long names truncate */}
              <td className="w-full max-w-0 px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => actions.onEdit(property)}
                  className="block w-full truncate text-left font-bold hover:underline"
                >
                  {property.name}
                </button>
                <p className="truncate text-[11px] text-zinc-500">{details(property)}</p>
                <Problem property={property} renters={renters} />
              </td>
              <td className="hidden max-w-48 px-2 text-zinc-600 md:table-cell">
                <RenterNames renters={renters} />
              </td>
              <td className="whitespace-nowrap px-2 text-right font-bold tabular-nums">
                {peso(property.monthly || 0)}
                <div className="mt-0.5 flex justify-end sm:hidden">
                  <StatusMenu property={property} onStatusChange={actions.onStatusChange} />
                </div>
              </td>
              <td className="hidden px-2 sm:table-cell">
                <StatusMenu property={property} onStatusChange={actions.onStatusChange} />
              </td>
              <td className="pr-1">
                <ActionMenu property={property} {...actions} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
