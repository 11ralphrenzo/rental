"use client";

import { useState } from "react";
import { Property } from "@/models/property";
import { cn } from "@/lib/utils";
import { card, peso } from "./dashboard-utils";
import { Chip, Empty, PanelHeader, Placeholder, Section } from "./shared";
import { GROUPINGS, groupUnits, rentedTotal, useGroupBy } from "./grouping";

const STATUSES = [
  { name: "Occupied", color: "#10b981" },
  { name: "Available", color: "#3b82f6" },
  { name: "Maintenance", color: "#f59e0b" },
  { name: "No status", color: "#a1a1aa" },
];

const statusName = (property: Property) => property.status || "No status";

export default function UnitsPanel({
  properties,
  failed,
  selected,
  onSelect,
}: {
  properties: Property[] | null;
  failed: boolean;
  selected: string;
  onSelect: (propertyId: string) => void;
}) {
  const [filter, setFilter] = useState("all");
  const [groupBy, setGroupBy] = useGroupBy();

  const visible = properties?.filter(
    (p) => filter === "all" || statusName(p) === filter,
  );

  const unitList = (units: Property[]) => (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
      {units.map((property) => {
        const status = STATUSES.find((s) => s.name === statusName(property)) ?? STATUSES[3];
        const active = selected === property.id;
        return (
          <li key={property.id} className="min-w-0">
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? "all" : property.id)}
              title={`${property.name} · ${status.name}. Click to filter the dashboard`}
              className={cn(
                "w-full rounded-xl border px-2.5 py-1.5 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-primary/50",
                active
                  ? "border-zinc-900 bg-zinc-100"
                  : "border-zinc-200/70 hover:bg-zinc-50",
              )}
            >
              <span className="flex items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: status.color }} aria-hidden />
                <span className="truncate text-xs font-bold">{property.name}</span>
                <span className="sr-only">{status.name}</span>
              </span>
              <span className="block pl-3.5 text-[11px] tabular-nums text-zinc-500">
                {peso(property.monthly || 0)}/mo
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section className={cn(card, "p-3")}>
      <PanelHeader title="Units" href="/admin/properties" action="Manage">
        <select
          value={groupBy}
          onChange={(e) => setGroupBy(e.target.value)}
          aria-label="Group units by"
          className="ml-auto h-7 rounded-lg border border-zinc-200 bg-white px-1.5 text-xs font-bold"
        >
          {GROUPINGS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        {properties && (
          <div className="order-last flex w-full gap-1.5 overflow-x-auto sm:order-none sm:ml-3 sm:w-auto">
            <Chip active={filter === "all"} count={properties.length} onClick={() => setFilter("all")}>
              All
            </Chip>
            {STATUSES.map((status) => {
              const count = properties.filter((p) => statusName(p) === status.name).length;
              if (count === 0 && filter !== status.name) return null;
              return (
                <Chip
                  key={status.name}
                  active={filter === status.name}
                  count={count}
                  onClick={() => setFilter(status.name)}
                >
                  <span className="size-2 rounded-full" style={{ backgroundColor: status.color }} aria-hidden />
                  {status.name}
                </Chip>
              );
            })}
          </div>
        )}
      </PanelHeader>

      {!visible ? (
        <Placeholder failed={failed} className="h-14" />
      ) : visible.length === 0 ? (
        <Empty>{filter === "all" ? "No properties yet." : "No units with this status."}</Empty>
      ) : (
        groupBy === "none" ? (
          unitList(visible)
        ) : (
          <div className="space-y-2">
            {groupUnits(visible, (p) => p, groupBy).map((section) => (
              <Section
                key={`${groupBy}:${section.name}`}
                name={section.name}
                summary={`${section.items.length} · ${peso(rentedTotal(section.items))}/mo`}
                action={
                  groupBy === "group" &&
                  section.items[0].group && (
                    <button
                      type="button"
                      aria-pressed={selected === `group:${section.name}`}
                      onClick={() => onSelect(selected === `group:${section.name}` ? "all" : `group:${section.name}`)}
                      className="text-xs font-bold text-zinc-500 underline hover:text-zinc-900 aria-pressed:text-zinc-900"
                    >
                      {selected === `group:${section.name}` ? "Show all" : "Filter"}
                    </button>
                  )
                }
              >
                {unitList(section.items)}
              </Section>
            ))}
          </div>
        )
      )}
    </section>
  );
}
