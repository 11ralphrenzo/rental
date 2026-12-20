"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  CirclePlus,
  Download,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  DeleteProperty,
  GetAllProperties,
  SaveProperty,
  UpdateProperty,
} from "@/services/property-service";
import { GetAllRenters } from "@/services/renter-service";
import { Property } from "@/models/property";
import { Renter } from "@/models/renter";
import { cn, handleAxiosError } from "@/lib/utils";
import { useAlertDialog } from "@/context/AlertDialogContext";
import { card, peso, plural, saveCsv } from "../components/dashboard-utils";
import { Chip, Filter, Empty, Placeholder, Section, StatTile } from "../components/shared";
import { GROUPINGS, groupUnits, rentedTotal, unique, useGroupBy } from "../components/grouping";
import PropertyForm, { PROPERTY_STATUSES, PROPERTY_TYPES } from "./components/property-form";
import {
  PropertyGrid,
  PropertyTable,
  STATUS_COLORS,
  statusName,
  statusProblem,
} from "./components/property-list";

const VIEW_KEY = "properties_view";

const SORTS = [
  { value: "name", label: "Name" },
  { value: "rent-desc", label: "Rent: high to low" },
  { value: "rent-asc", label: "Rent: low to high" },
];

const byName = (a: Property, b: Property) =>
  (a.name || "").localeCompare(b.name || "", undefined, { numeric: true });

const compare: Record<string, (a: Property, b: Property) => number> = {
  name: byName,
  "rent-desc": (a, b) => (b.monthly || 0) - (a.monthly || 0) || byName(a, b),
  "rent-asc": (a, b) => (a.monthly || 0) - (b.monthly || 0) || byName(a, b),
};

const totalRent = (list: Property[]) =>
  list.reduce((sum, p) => sum + (p.monthly || 0), 0);

export default function Page() {
  const { show } = useAlertDialog();

  // null = not loaded yet, which is not the same as "none"
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [renters, setRenters] = useState<Renter[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [groupBy, changeGroupBy] = useGroupBy();
  const [form, setForm] = useState<Partial<Property> | null>(null);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [sort, setSort] = useState("name");
  // This page only renders in the browser (the admin layout sees to that)
  const [view, setView] = useState(() =>
    typeof window !== "undefined" && localStorage.getItem(VIEW_KEY) === "table"
      ? "table"
      : "grid",
  );

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllProperties().then((res) => setProperties(res.data)),
      GetAllRenters().then((res) => setRenters(res.data)),
    ]);
    setFailed(results.some((r) => r.status === "rejected"));
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // State is only set once the requests answer, not during the effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = () => {
    setRefreshing(true);
    load();
  };

  const changeView = (next: string) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  // Saved changes are applied to the list directly instead of downloading it again
  const replace = (saved: Property) =>
    setProperties((list) => list?.map((p) => (p.id === saved.id ? saved : p)) ?? null);

  const save = async (data: Property) => {
    const id = form?.id;
    try {
      if (id) {
        const res = await UpdateProperty({ ...data, id });
        replace(res.data);
      } else {
        const res = await SaveProperty(data);
        setProperties((list) => [...(list ?? []), res.data]);
      }
      setForm(null);
      toast.success(`Property ${id ? "updated" : "saved"} successfully.`);
    } catch (err) {
      handleAxiosError(err, `Failed to ${id ? "update" : "save"} property.`);
    }
  };

  const changeStatus = async (
    property: Property,
    next: NonNullable<Property["status"]>,
    canUndo = true,
  ) => {
    const previous = property.status;
    if (next === previous) return;
    try {
      // The server leaves every field that isn't sent as it was
      const res = await UpdateProperty({ id: property.id, status: next } as Property);
      replace(res.data);
      toast.success(`${property.name} marked ${next.toLowerCase()}.`, {
        duration: 8000,
        action:
          canUndo && previous
            ? {
                label: "Undo",
                onClick: () => changeStatus(res.data, previous, false),
              }
            : undefined,
      });
    } catch (err) {
      handleAxiosError(err, "Failed to change the status.");
    }
  };

  const rentersOf = (propertyId: string) =>
    renters?.filter((r) => r.propertyId === propertyId && r.active !== false) ?? null;

  const confirmDelete = (property: Property) => {
    const assigned = rentersOf(property.id) ?? [];
    show({
      title: `Delete ${property.name}?`,
      description: [
        assigned.length > 0 &&
          `${assigned.map((r) => r.name).join(", ")} ${assigned.length === 1 ? "is" : "are"} still assigned to it and will be left without a unit.`,
        "This cannot be undone.",
      ]
        .filter(Boolean)
        .join(" "),
      actionLabel: "Delete property",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteProperty(property.id);
          setProperties((list) => list?.filter((p) => p.id !== property.id) ?? null);
          toast.success("Property deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete property.");
        }
      },
    });
  };

  const duplicate = ({ name, monthly, type, address, bedrooms, bathrooms, group }: Property) =>
    setForm({
      name: `${name} (copy)`,
      monthly,
      type,
      address,
      bedrooms,
      bathrooms,
      status: "Available",
      group,
    });

  const add = () => setForm({ type: "Apartment", status: "Available" });

  const all = properties ?? [];
  const allGroups = unique(all.map((p) => p.group));
  const occupied = all.filter((p) => p.status === "Occupied");
  const available = all.filter((p) => p.status === "Available");
  const needsCheck = renters
    ? all.filter((p) => statusProblem(p, rentersOf(p.id)!))
    : [];

  // Search and type narrow the list first, so the status counts reflect them
  const needle = search.trim().toLowerCase();
  const searched = all.filter((p) => {
    if (type !== "all" && p.type !== type) return false;
    if (!needle) return true;
    const names = rentersOf(p.id)?.map((r) => r.name).join(" ") ?? "";
    return `${p.name} ${p.address ?? ""} ${p.group ?? ""} ${names}`.toLowerCase().includes(needle);
  });
  const matchesStatus = (p: Property, filter: string) =>
    filter === "all" ||
    (filter === "check" ? needsCheck.includes(p) : statusName(p) === filter);

  const rows = searched
    .filter((p) => matchesStatus(p, status))
    .sort(compare[sort])
    .map((property) => ({ property, renters: rentersOf(property.id) }));

  const sections =
    groupBy === "none" ? [] : groupUnits(rows, (row) => row.property, groupBy);

  const filtered = !!needle || type !== "all" || status !== "all";
  const clearFilters = () => {
    setSearch("");
    setType("all");
    setStatus("all");
  };
  const toggleStatus = (next: string) => setStatus(status === next ? "all" : next);

  const exportCsv = () =>
    saveCsv("properties", [
      ["Name", "Group", "Type", "Status", "Monthly rent", "Bedrooms", "Bathrooms", "Address", "Renters"],
      ...rows.map(({ property: p, renters }) => [
        p.name,
        p.group ?? "",
        p.type ?? "",
        p.status ?? "",
        p.monthly ?? 0,
        p.bedrooms ?? 0,
        p.bathrooms ?? 0,
        p.address ?? "",
        renters?.map((r) => r.name).join(", ") ?? "",
      ]),
    ]);

  const actions = {
    onEdit: setForm,
    onDuplicate: duplicate,
    onDelete: confirmDelete,
    onStatusChange: changeStatus,
  };

  const ListView = view === "table" ? PropertyTable : PropertyGrid;

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">Properties</h1>
          <p className="text-xs font-medium text-zinc-500">
            {properties ? plural(properties.length, "unit") : "Your rental units"}
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          aria-label="Refresh"
          title="Refresh"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-60"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
        </button>
        <button
          type="button"
          onClick={exportCsv}
          disabled={rows.length === 0}
          aria-label="Export these properties as CSV"
          title="Export these properties as CSV"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40"
        >
          <Download className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={add}
          disabled={!properties}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          <CirclePlus className="size-3.5" aria-hidden />
          Add property
        </button>
      </div>

      {failed && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4" aria-hidden />
            Some data couldn&apos;t be loaded.
          </span>
          <button
            type="button"
            onClick={refresh}
            className="rounded-lg bg-red-800 px-3 py-1 font-bold text-white hover:bg-red-900"
          >
            Try again
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Monthly rent"
          value={properties && peso(totalRent(occupied))}
          detail={properties && `of ${peso(totalRent(all))} if every unit were let`}
          failed={failed}
          dark
        />
        <StatTile
          label="Occupied"
          value={properties && String(occupied.length)}
          detail={
            properties &&
            `${all.length ? Math.round((occupied.length / all.length) * 100) : 0}% of units`
          }
          failed={failed}
          active={status === "Occupied"}
          onClick={() => toggleStatus("Occupied")}
        />
        <StatTile
          label="Available"
          value={properties && String(available.length)}
          detail={properties && `${peso(totalRent(available))}/mo not earning`}
          failed={failed}
          active={status === "Available"}
          onClick={() => toggleStatus("Available")}
        />
        <StatTile
          label="Status to check"
          value={properties && renters ? String(needsCheck.length) : null}
          detail={properties && renters ? "Status and renters disagree" : null}
          failed={failed}
          active={status === "check"}
          onClick={() => toggleStatus("check")}
        />
      </div>

      <div className={cn(card, "flex flex-wrap items-center gap-2 p-2")}>
        <label className="flex h-8 min-w-40 flex-1 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400 sm:max-w-64">
          <Search className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, group or renter"
            aria-label="Search properties"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X className="size-3.5 text-zinc-400" />
            </button>
          )}
        </label>

        <Filter
          label="Type"
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: "All types" },
            ...PROPERTY_TYPES.map((t) => ({ value: t, label: t })),
          ]}
        />
        <Filter label="Sort by" value={sort} onChange={setSort} options={SORTS} />
        <Filter label="Group by" value={groupBy} onChange={changeGroupBy} options={GROUPINGS} />

        <div className="ml-auto flex rounded-lg bg-zinc-100 p-0.5">
          {(
            [
              ["grid", "Card view", LayoutGrid],
              ["table", "Table view", List],
            ] as const
          ).map(([value, title, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => changeView(value)}
              aria-label={title}
              aria-pressed={view === value}
              title={title}
              className={cn(
                "flex size-7 items-center justify-center rounded-md",
                view === value ? "bg-white shadow-sm" : "text-zinc-500",
              )}
            >
              <Icon className="size-3.5" />
            </button>
          ))}
        </div>

        <div className="flex w-full gap-1.5 overflow-x-auto">
          <Chip active={status === "all"} count={searched.length} onClick={() => setStatus("all")}>
            All
          </Chip>
          {[...PROPERTY_STATUSES, "No status", "check"].map((value) => {
            const count = searched.filter((p) => matchesStatus(p, value)).length;
            const optional = value === "No status" || value === "check";
            if (optional && count === 0 && status !== value) return null;
            return (
              <Chip key={value} active={status === value} count={count} onClick={() => toggleStatus(value)}>
                {value !== "check" && (
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: STATUS_COLORS[value] }}
                    aria-hidden
                  />
                )}
                {value === "check" ? "Status to check" : value}
              </Chip>
            );
          })}
          {filtered && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-7 shrink-0 px-2 text-xs font-bold text-zinc-500 underline hover:text-zinc-900"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {!properties ? (
        <Placeholder failed={failed} className="h-48" />
      ) : rows.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>
            {properties.length === 0
              ? "No properties yet. Add your first one to get started."
              : "No properties match these filters."}
          </Empty>
          <button
            type="button"
            onClick={properties.length === 0 ? add : clearFilters}
            className="mx-auto block rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700"
          >
            {properties.length === 0 ? "Add property" : "Clear filters"}
          </button>
        </div>
      ) : (
        groupBy === "none" ? (
          <ListView rows={rows} {...actions} />
        ) : (
          sections.map((section) => (
            <Section
              key={`${groupBy}:${section.name}`}
              name={section.name}
              summary={`${plural(section.items.length, "unit")} · ${peso(rentedTotal(section.items.map((r) => r.property)))}/mo rented`}
            >
              <ListView rows={section.items} {...actions} />
            </Section>
          ))
        )
      )}

      {form && (
        <PropertyForm
          key={form.id ?? "new"}
          initial={form}
          groups={allGroups}
          onSave={save}
          onDelete={() => {
            const property = all.find((p) => p.id === form.id);
            setForm(null);
            if (property) confirmDelete(property);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
