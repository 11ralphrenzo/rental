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
import { format } from "date-fns";
import {
  DeleteRenter,
  GetAllRenters,
  SaveRenter,
  UpdateRenter,
} from "@/services/renter-service";
import { GetAllProperties, UpdateProperty } from "@/services/property-service";
import { GetAllBills } from "@/services/bills-service";
import { Renter } from "@/models/renter";
import { Property } from "@/models/property";
import { Bill } from "@/models/bill";
import { cn, handleAxiosError } from "@/lib/utils";
import { useAlertDialog } from "@/context/AlertDialogContext";
import { card, peso, plural, saveCsv, toDate } from "../components/dashboard-utils";
import { Chip, Filter, Empty, Placeholder, Section, StatTile } from "../components/shared";
import { unique } from "../components/grouping";
import RenterForm, { RenterValues } from "./components/renter-form";
import { RenterGrid, RenterTable } from "./components/renter-list";
import { describeRenter, RenterRow } from "./components/renter-info";

const VIEW_KEY = "renters_view";
const GROUP_KEY = "renters_group_by";

const GROUPINGS = [
  { value: "none", label: "No grouping" },
  { value: "group", label: "By group" },
  { value: "unit", label: "By unit" },
  { value: "status", label: "By status" },
];

const SORTS = [
  { value: "name", label: "Name" },
  { value: "billing", label: "Next billing" },
  { value: "balance", label: "Most unpaid" },
  { value: "newest", label: "Newest first" },
];

const byName = (a: RenterRow, b: RenterRow) =>
  (a.renter.name || "").localeCompare(b.renter.name || "", undefined, { numeric: true });

const compare: Record<string, (a: RenterRow, b: RenterRow) => number> = {
  name: byName,
  billing: (a, b) =>
    (a.nextBilling?.getTime() ?? Infinity) - (b.nextBilling?.getTime() ?? Infinity) || byName(a, b),
  balance: (a, b) => (b.balance ?? 0) - (a.balance ?? 0) || byName(a, b),
  newest: (a, b) => (b.start?.getTime() ?? 0) - (a.start?.getTime() ?? 0) || byName(a, b),
};

const FILTERS: { value: string; label: string; matches: (row: RenterRow) => boolean }[] = [
  { value: "all", label: "All", matches: () => true },
  { value: "active", label: "Active", matches: (r) => r.active },
  { value: "inactive", label: "Inactive", matches: (r) => !r.active },
  { value: "owing", label: "Unpaid", matches: (r) => (r.balance ?? 0) > 0 },
  { value: "unbilled", label: "Not billed", matches: (r) => r.active && r.billedThisMonth === false },
  { value: "lease", label: "Lease ending", matches: (r) => !!r.lease },
];

// The section a renter belongs under
const sectionOf = (row: RenterRow, groupBy: string) => {
  if (groupBy === "group") return row.unit?.group || "Ungrouped";
  if (groupBy === "unit") return row.unit?.name || "No unit";
  return row.active ? "Active" : "Inactive";
};
const LAST = ["Ungrouped", "No unit", "Inactive"];

const saved = (key: string) =>
  // This page only renders in the browser (the admin layout sees to that)
  typeof window === "undefined" ? null : localStorage.getItem(key);

export default function Page() {
  const { show } = useAlertDialog();

  // null = not loaded yet, which is not the same as "none"
  const [renters, setRenters] = useState<Renter[] | null>(null);
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [form, setForm] = useState<Partial<Renter> | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [unitId, setUnitId] = useState("all");
  const [sort, setSort] = useState("name");
  const [view, setView] = useState(() => (saved(VIEW_KEY) === "table" ? "table" : "grid"));
  const [groupBy, setGroupBy] = useState(() =>
    GROUPINGS.some((g) => g.value === saved(GROUP_KEY)) ? saved(GROUP_KEY)! : "group",
  );

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllRenters().then((res) => setRenters(res.data)),
      GetAllProperties().then((res) => setProperties(res.data)),
      GetAllBills().then((res) => setBills(res.data)),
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
  const changeGroupBy = (next: string) => {
    setGroupBy(next);
    localStorage.setItem(GROUP_KEY, next);
  };

  const setUnitStatus = async (unit: Property, status: NonNullable<Property["status"]>) => {
    try {
      // The server leaves every field that isn't sent as it was
      const res = await UpdateProperty({ id: unit.id, status } as Property);
      setProperties((list) => list?.map((p) => (p.id === res.data.id ? res.data : p)) ?? null);
      toast.success(`${unit.name} marked ${status.toLowerCase()}.`);
    } catch (err) {
      handleAxiosError(err, "Failed to change the unit's status.");
    }
  };

  /** After a change to who lives where, offer to bring the units' status in line */
  const offerUnitStatus = (list: Renter[], ...unitIds: (string | undefined)[]) => {
    for (const id of new Set(unitIds)) {
      const unit = properties?.find((p) => p.id === id);
      if (!unit) continue;
      const lived = list.some((r) => r.propertyId === id && r.active !== false);
      const next = lived && unit.status !== "Occupied" ? "Occupied"
        : !lived && unit.status === "Occupied" ? "Available"
        : null;
      if (!next) continue;
      toast(`${unit.name} ${lived ? "now has a renter" : "has no renter"}.`, {
        duration: 10000,
        action: { label: `Mark ${next.toLowerCase()}`, onClick: () => setUnitStatus(unit, next) },
      });
    }
  };

  // Saved changes are applied to the list directly instead of downloading it again
  const update = async (renter: Renter, changes: Partial<Renter>) => {
    const res = await UpdateRenter({ ...changes, id: renter.id } as Renter);
    const next = (renters ?? []).map((r) => (r.id === renter.id ? { ...r, ...res.data } : r));
    setRenters(next);
    return next;
  };

  const save = async (values: RenterValues) => {
    const existing = renters?.find((r) => r.id === form?.id);
    try {
      const data = values as unknown as Renter;
      let next: Renter[];
      if (existing) {
        next = await update(existing, data);
      } else {
        const res = await SaveRenter(data);
        next = [...(renters ?? []), res.data];
        setRenters(next);
      }
      setForm(null);
      toast.success(`Renter ${existing ? "updated" : "saved"} successfully.`);
      offerUnitStatus(next, values.propertyId, existing?.propertyId);
    } catch (err) {
      handleAxiosError(err, `Failed to ${existing ? "update" : "save"} renter.`);
    }
  };

  const moveOut = ({ renter, balance, end }: RenterRow) => {
    // Keep an end date that has already passed; otherwise it ends today
    const endDate = end && end < new Date() ? end : new Date();
    show({
      title: `Move out ${renter.name}?`,
      description: [
        `They will be marked inactive with a lease end of ${format(endDate, "MMM d, yyyy")}. Their bills are kept.`,
        !!balance && `They still have ${peso(balance)} unpaid.`,
      ]
        .filter(Boolean)
        .join(" "),
      actionLabel: "Move out",
      onConfirm: async () => {
        try {
          const next = await update(renter, { active: false, end_date: endDate.toISOString() as unknown as Date });
          toast.success(`${renter.name} moved out.`);
          offerUnitStatus(next, renter.propertyId);
        } catch (err) {
          handleAxiosError(err, "Failed to move the renter out.");
        }
      },
    });
  };

  const reactivate = async ({ renter, end }: RenterRow) => {
    try {
      // An end date in the past would immediately flag the lease as over
      const clearEnd = end && end < new Date();
      const next = await update(renter, {
        active: true,
        ...(clearEnd && { end_date: "" as unknown as Date }),
      });
      toast.success(`${renter.name} is active again.`);
      offerUnitStatus(next, renter.propertyId);
    } catch (err) {
      handleAxiosError(err, "Failed to reactivate the renter.");
    }
  };

  const confirmDelete = ({ renter, active, balance, billCount }: RenterRow) => {
    show({
      title: `Delete ${renter.name}?`,
      description: [
        billCount === null
          ? "Any bills they have will show as “Unknown renter”."
          : billCount > 0 &&
            `Their ${plural(billCount, "bill")} will stay, but show as “Unknown renter”${balance ? `, including ${peso(balance)} unpaid` : ""}.`,
        active && billCount !== 0 && "To keep the history, use Move out instead.",
        "Their portal link will stop working. This cannot be undone.",
      ]
        .filter(Boolean)
        .join(" "),
      actionLabel: "Delete renter",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteRenter(renter.id);
          const next = (renters ?? []).filter((r) => r.id !== renter.id);
          setRenters(next);
          toast.success("Renter deleted successfully.");
          offerUnitStatus(next, renter.propertyId);
        } catch (err) {
          handleAxiosError(err, "Failed to delete renter.");
        }
      },
    });
  };

  const copyLink = async (renter: Renter) => {
    const url = `${window.location.origin}/r/${renter.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Portal link copied to clipboard!");
    } catch {
      toast.error(`Couldn't copy. The link is ${url}`, { duration: 15000 });
    }
  };

  const all = (renters ?? []).map((renter) => describeRenter(renter, properties, bills));
  const active = all.filter((r) => r.active);
  const owing = all.filter((r) => (r.balance ?? 0) > 0);
  const unpaidTotal = owing.reduce((sum, r) => sum + r.balance!, 0);
  const unbilled = all.filter((r) => r.active && r.billedThisMonth === false);
  const ending = all.filter((r) => r.lease);

  const needle = search.trim().toLowerCase();
  // Search and unit narrow the list first, so the chip counts reflect them
  const searched = all.filter((row) => {
    if (unitId !== "all" && (unitId === "none" ? !!row.unit : row.renter.propertyId !== unitId)) return false;
    return `${row.renter.name} ${row.unit?.name ?? ""} ${row.unit?.group ?? ""}`.toLowerCase().includes(needle);
  });
  const activeFilter = FILTERS.find((f) => f.value === filter)!;
  const rows = searched.filter(activeFilter.matches).sort(compare[sort]);

  const sections =
    groupBy === "none"
      ? []
      : unique(rows.map((row) => sectionOf(row, groupBy)))
          .sort((a, b) => Number(LAST.includes(a)) - Number(LAST.includes(b)))
          .map((name) => ({ name, items: rows.filter((row) => sectionOf(row, groupBy) === name) }));

  const occupants = new Map<string, string[]>();
  for (const { renter, active: isActive } of all) {
    if (!isActive) continue;
    occupants.set(renter.propertyId, [...(occupants.get(renter.propertyId) ?? []), renter.name]);
  }

  const filtered = !!needle || unitId !== "all" || filter !== "all";
  const clearFilters = () => {
    setSearch("");
    setUnitId("all");
    setFilter("all");
  };
  const toggle = (next: string) => setFilter(filter === next ? "all" : next);

  const exportCsv = () =>
    saveCsv("renters", [
      ["Name", "Unit", "Group", "Status", "Billing day", "Start date", "End date", "Unpaid", "Portal link"],
      ...rows.map(({ renter, unit, active: isActive, balance }) => {
        const date = (value: unknown) => {
          const parsed = toDate(value);
          return parsed ? format(parsed, "yyyy-MM-dd") : "";
        };
        return [
          renter.name,
          unit?.name ?? "",
          unit?.group ?? "",
          isActive ? "Active" : "Inactive",
          renter.billing_day ?? "",
          date(renter.start_date),
          date(renter.end_date),
          balance ?? "",
          `${window.location.origin}/r/${renter.id}`,
        ];
      }),
    ]);

  const actions = {
    onEdit: setForm,
    onCopyLink: copyLink,
    onMoveOut: moveOut,
    onReactivate: reactivate,
    onDelete: confirmDelete,
  };

  const ListView = view === "table" ? RenterTable : RenterGrid;
  const ready = renters && bills;

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">Renters</h1>
          <p className="text-xs font-medium text-zinc-500">
            {renters ? plural(renters.length, "renter") : "Your tenants"}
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
          aria-label="Export these renters as CSV"
          title="Export these renters as CSV"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40"
        >
          <Download className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setForm({})}
          disabled={!renters || !properties}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          <CirclePlus className="size-3.5" aria-hidden />
          Add renter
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
          label="Unpaid balance"
          value={ready ? peso(unpaidTotal) : null}
          detail={ready ? `from ${plural(owing.length, "renter")}` : null}
          failed={failed}
          active={filter === "owing"}
          onClick={() => toggle("owing")}
          dark
        />
        <StatTile
          label="Active renters"
          value={renters && String(active.length)}
          detail={renters && `${all.length - active.length} inactive`}
          failed={failed}
          active={filter === "active"}
          onClick={() => toggle("active")}
        />
        <StatTile
          label="Not billed this month"
          value={ready ? String(unbilled.length) : null}
          detail={ready ? "active renters" : null}
          failed={failed}
          active={filter === "unbilled"}
          onClick={() => toggle("unbilled")}
        />
        <StatTile
          label="Leases ending"
          value={renters && String(ending.length)}
          detail={renters && "ended, or within 60 days"}
          failed={failed}
          active={filter === "lease"}
          onClick={() => toggle("lease")}
        />
      </div>

      <div className={cn(card, "flex flex-wrap items-center gap-2 p-2")}>
        <label className="flex h-8 min-w-40 flex-1 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400 sm:max-w-64">
          <Search className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, unit or group"
            aria-label="Search renters"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X className="size-3.5 text-zinc-400" />
            </button>
          )}
        </label>

        <Filter
          label="Unit"
          value={unitId}
          onChange={setUnitId}
          options={[
            { value: "all", label: "All units" },
            ...(properties ?? []).map((p) => ({ value: p.id, label: p.name })),
            { value: "none", label: "No unit" },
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
          {FILTERS.map((option) => {
            const count = searched.filter(option.matches).length;
            const always = ["all", "active", "inactive"].includes(option.value);
            if (!always && count === 0 && filter !== option.value) return null;
            return (
              <Chip key={option.value} active={filter === option.value} count={count} onClick={() => toggle(option.value)}>
                {option.label}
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

      {!renters ? (
        <Placeholder failed={failed} className="h-48" />
      ) : rows.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>
            {renters.length === 0
              ? "No renters yet. Add a tenant to a unit to start tracking."
              : "No renters match these filters."}
          </Empty>
          <button
            type="button"
            onClick={renters.length === 0 ? () => setForm({}) : clearFilters}
            disabled={!properties}
            className="mx-auto block rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {renters.length === 0 ? "Add renter" : "Clear filters"}
          </button>
        </div>
      ) : groupBy === "none" ? (
        <ListView rows={rows} {...actions} />
      ) : (
        sections.map((section) => {
          const due = section.items.reduce((sum, r) => sum + (r.balance ?? 0), 0);
          return (
            <Section
              key={`${groupBy}:${section.name}`}
              name={section.name}
              summary={`${plural(section.items.length, "renter")}${due > 0 ? ` · ${peso(due)} unpaid` : ""}`}
            >
              <ListView rows={section.items} {...actions} />
            </Section>
          );
        })
      )}

      {form && properties && (
        <RenterForm
          key={form.id ?? "new"}
          initial={form}
          properties={properties}
          occupants={occupants}
          onSave={save}
          onDelete={() => {
            const row = all.find((r) => r.renter.id === form.id);
            setForm(null);
            if (row) confirmDelete(row);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
