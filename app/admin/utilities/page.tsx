"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CirclePlus, Download, RefreshCw, Search, X } from "lucide-react";
import { format } from "date-fns";
import {
  DeleteUtility,
  GetAllUtilities,
  SaveUtility,
  UpdateUtility,
} from "@/services/utility-service";
import { GetAllBills } from "@/services/bills-service";
import { GetAllProperties } from "@/services/property-service";
import { GetAllConnections, GetAllMainBills, GetAllReadings } from "@/services/connection-service";
import { Utility } from "@/models/utility";
import { Bill } from "@/models/bill";
import { Property } from "@/models/property";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { cn, handleAxiosError } from "@/lib/utils";
import { useAlertDialog } from "@/context/AlertDialogContext";
import { card, peso, PERIODS, plural, saveCsv } from "../components/dashboard-utils";
import { Filter, Empty, Placeholder, StatTile } from "../components/shared";
import UtilityForm from "./components/utility-form";
import { UtilityRow } from "./components/utility-list";
import { noUsage, usageByUtility } from "./components/usage";
import { meterStats } from "./components/connections";
import MetersTab from "./components/meters-tab";

const GROUPS = [
  { value: "utility", label: "Utility" },
  { value: "place", label: "Place" },
];

const PRESETS = [
  { name: "Electricity", unit: "kWh" },
  { name: "Water", unit: "cu.m" },
  { name: "Internet", unit: "month" },
];

export default function Page() {
  const { show } = useAlertDialog();

  // null = not loaded yet, which is not the same as "none"
  const [utilities, setUtilities] = useState<Utility[] | null>(null);
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [papers, setPapers] = useState<MainBill[] | null>(null);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [form, setForm] = useState<Partial<Utility> | null>(null);

  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("all");
  const [group, setGroup] = useState<"utility" | "place">("utility");

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllUtilities().then((res) => setUtilities(res.data)),
      GetAllBills().then((res) => setBills(res.data)),
      GetAllProperties().then((res) => setProperties(res.data)),
      GetAllConnections().then((res) => setConnections(res.data)),
      GetAllMainBills().then((res) => setPapers(res.data)),
      GetAllReadings().then((res) => setReadings(res.data)),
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

  const usage = useMemo(() => bills && usageByUtility(bills, period), [bills, period]);

  // Saved changes are applied to the list directly instead of downloading it again
  const replace = (saved: Utility) =>
    setUtilities((list) => list?.map((u) => (u.id === saved.id ? saved : u)) ?? null);

  const save = async (data: Utility) => {
    const id = form?.id;
    try {
      if (id) {
        const res = await UpdateUtility({ ...data, id });
        replace(res.data);
      } else {
        const res = await SaveUtility(data);
        setUtilities((list) => [...(list ?? []), res.data]);
      }
      setForm(null);
      toast.success(`Utility ${id ? "updated" : "saved"} successfully.`);
    } catch (err) {
      handleAxiosError(err, `Failed to ${id ? "update" : "save"} utility.`);
    }
  };

  const changeRate = async (utility: Utility, rate: number, canUndo = true) => {
    const previous = utility.rate;
    if (rate === previous) return;
    try {
      // The server leaves every field that isn't sent as it was
      const res = await UpdateUtility({ id: utility.id, rate } as Utility);
      replace(res.data);
      toast.success(
        `${utility.name} is now ${peso(rate)} per ${utility.unit || "unit"} on new bills.`,
        {
          duration: 8000,
          action: canUndo
            ? { label: "Undo", onClick: () => changeRate(res.data, previous, false) }
            : undefined,
        },
      );
    } catch (err) {
      handleAxiosError(err, "Failed to change the rate.");
    }
  };

  const confirmDelete = (utility: Utility) => {
    const onBills = bills?.filter((b) => b.utilities?.some((u) => u.utilityId === utility.id)).length;
    show({
      title: `Delete ${utility.name}?`,
      description: [
        onBills === undefined
          ? "Bills already made keep their charges."
          : onBills === 1
            ? "The bill that includes it keeps its charge."
            : onBills > 1 && `The ${onBills} bills that include it keep their charges.`,
        "New bills won't list it, and its meter readings won't carry over if you add it again. This cannot be undone.",
      ]
        .filter(Boolean)
        .join(" "),
      actionLabel: "Delete utility",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteUtility(utility.id);
          setUtilities((list) => list?.filter((u) => u.id !== utility.id) ?? null);
          toast.success("Utility deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete utility.");
        }
      },
    });
  };

  const duplicate = ({ name, rate, unit }: Utility) =>
    setForm({ name: `${name} (copy)`, rate, unit });

  const all: UtilityRow[] = (utilities ?? []).map((utility) => ({
    utility,
    usage: usage ? usage.get(utility.id) ?? noUsage() : null,
  }));
  const totalBilled = all.reduce((sum, row) => sum + (row.usage?.amount ?? 0), 0);

  const periodName = PERIODS.find((p) => p.value === period)?.label.toLowerCase() ?? period;

  const needle = search.trim().toLowerCase();
  const rows = all.filter(({ utility }) => `${utility.name} ${utility.unit ?? ""}`.toLowerCase().includes(needle));
  const stats = connections && papers && properties ? meterStats(connections, papers, properties) : null;

  const filtered = !!needle || period !== "all" || group !== "utility";
  const clearFilters = () => {
    setSearch("");
    setPeriod("all");
    setGroup("utility");
  };

  const exportCsv = () =>
    saveCsv("utilities", [
      ["Name", "Unit", "Rate", `Bills (${periodName})`, `Used (${periodName})`, `Billed (${periodName})`, "Last billed"],
      ...rows.map(({ utility: u, usage }) => [
        u.name,
        u.unit ?? "",
        u.rate ?? 0,
        usage?.bills ?? "",
        usage?.used ?? "",
        usage?.amount ?? "",
        usage?.lastBilled ? format(usage.lastBilled, "yyyy-MM") : "",
      ]),
    ]);

  const ready = utilities && usage;

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">Utilities</h1>
          <p className="text-xs font-medium text-zinc-500">
            Standard rates, main meters and the utility companies&apos; billing papers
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
          aria-label="Export these utilities as CSV"
          title="Export these utilities as CSV"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40"
        >
          <Download className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setForm({})}
          disabled={!utilities}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          <CirclePlus className="size-3.5" aria-hidden />
          Add utility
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
          label="Billed to renters"
          value={ready ? peso(totalBilled) : null}
          detail={ready ? `${periodName}, excl. cancelled` : null}
          failed={failed}
          dark
        />
        <StatTile
          label="Unpaid to utility companies"
          value={stats ? peso(stats.unpaidTotal) : null}
          detail={
            stats
              ? `${plural(stats.unpaidCount, "paper")}${stats.overdueCount ? `, ${stats.overdueCount} overdue` : ""}`
              : null
          }
          failed={failed}
        />
        <StatTile
          label="Readings to take"
          value={stats ? String(stats.toRead.length) : null}
          detail={stats ? (stats.toRead.some((r) => r.days < 0) ? "some are late" : "due within 7 days") : null}
          failed={failed}
        />
        <StatTile
          label="Houses with no meter"
          value={stats ? String(stats.unlinked) : null}
          detail={stats ? "billed the standard rate" : null}
          failed={failed}
        />
      </div>

      <div className={cn(card, "flex flex-wrap items-center gap-2 p-2")}>
        <label className="flex h-8 min-w-40 flex-1 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400 sm:max-w-64">
          <Search className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Utility, meter, provider"
            aria-label="Search utilities and main meters"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X className="size-3.5 text-zinc-400" />
            </button>
          )}
        </label>

        <Filter label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        <Filter label="Group by" value={group} onChange={(v) => setGroup(v as "utility" | "place")} options={GROUPS} />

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

      {!utilities ? (
        <Placeholder failed={failed} className="h-48" />
      ) : utilities.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>No utilities yet. Start with a common one, or add your own.</Empty>
          <div className="flex flex-wrap justify-center gap-2 px-3">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => setForm(preset)}
                className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-bold hover:bg-zinc-200"
              >
                + {preset.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <MetersTab
          utilities={utilities}
          properties={properties ?? []}
          bills={bills}
          connections={properties ? connections : null}
          papers={papers}
          readings={readings}
          setReadings={setReadings}
          setConnections={setConnections}
          setPapers={setPapers}
          failed={failed}
          rows={all}
          group={group}
          search={search}
          usageLabel={periodName}
          onEdit={setForm}
          onDuplicate={duplicate}
          onDelete={confirmDelete}
          onRateChange={changeRate}
        />
      )}

      {form && (
        <UtilityForm
          key={form.id ?? form.name ?? "new"}
          initial={form}
          takenNames={(utilities ?? []).filter((u) => u.id !== form.id).map((u) => u.name)}
          onSave={save}
          onDelete={() => {
            const utility = utilities?.find((u) => u.id === form.id);
            setForm(null);
            if (utility) confirmDelete(utility);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}
