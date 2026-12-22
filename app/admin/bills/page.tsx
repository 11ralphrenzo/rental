"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  DeleteBill,
  GetAllBills,
  SaveBill,
  UpdateBill,
  UpdateBillStatus,
} from "@/services/bills-service";
import { GetAllRenters } from "@/services/renter-service";
import { GetAllUtilities } from "@/services/utility-service";
import { GetAllConnections, GetAllMainBills, GetAllReadings } from "@/services/connection-service";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { Utility } from "@/models/utility";
import { BillStatus } from "@/lib/enum";
import { cn, handleAxiosError } from "@/lib/utils";
import { useAlertDialog } from "@/context/AlertDialogContext";
import {
  card,
  downloadCsv,
  inPeriod,
  isPaid,
  isUnpaid,
  monthKey,
  peso,
  PERIODS,
  plural,
  statusOf,
  sumTotals,
  toDate,
} from "../components/dashboard-utils";
import { Chip, Empty, Filter, Placeholder, Section, StatTile } from "../components/shared";
import BillForm from "./components/bill-form";
import { BillGrid, billName, BillTable } from "./components/bill-list";

const VIEW_KEY = "bills_view";
const GROUP_KEY = "bills_group_by";
const PAGE_SIZE = 48;

const GROUPINGS = [
  { value: "month", label: "By month" },
  { value: "renter", label: "By renter" },
  { value: "status", label: "By status" },
  { value: "none", label: "No grouping" },
];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "amount", label: "Largest first" },
  { value: "name", label: "Renter name" },
];

const time = (bill: Bill) => toDate(bill.month)?.getTime() ?? 0;
const byNewest = (a: Bill, b: Bill) => time(b) - time(a);

const compare: Record<string, (a: Bill, b: Bill) => number> = {
  newest: byNewest,
  oldest: (a, b) => time(a) - time(b),
  amount: (a, b) => (b.total || 0) - (a.total || 0) || byNewest(a, b),
  name: (a, b) => billName(a).localeCompare(billName(b)) || byNewest(a, b),
};

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "unpaid", label: "Unpaid" },
  { value: BillStatus.OVERDUE, label: "Overdue" },
  { value: BillStatus.PENDING, label: "Pending" },
  { value: BillStatus.PARTIAL, label: "Partial" },
  { value: BillStatus.PAID, label: "Paid" },
  { value: BillStatus.CANCELLED, label: "Cancelled" },
];

const matchesStatus = (bill: Bill, filter: string) =>
  filter === "all" || (filter === "unpaid" ? isUnpaid(bill) : statusOf(bill) === filter);

// Sections in the order they should appear
const sectionsOf = (bills: Bill[], groupBy: string, sort: string) => {
  const sections = new Map<string, { name: string; rank: string | number; items: Bill[] }>();
  for (const bill of bills) {
    const date = toDate(bill.month);
    const status = statusOf(bill);
    const [name, rank] =
      groupBy === "month"
        ? date
          ? [format(date, "MMMM yyyy"), (sort === "oldest" ? 1 : -1) * Number(format(date, "yyyyMM"))]
          : ["No date", Infinity]
        : groupBy === "renter"
          ? [billName(bill), billName(bill).toLowerCase()]
          : [status.charAt(0) + status.slice(1).toLowerCase(), STATUS_FILTERS.findIndex((f) => f.value === status)];
    const section = sections.get(name) ?? { name, rank, items: [] };
    section.items.push(bill);
    sections.set(name, section);
  }
  return [...sections.values()].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
};

const saved = (key: string) =>
  // This page only renders in the browser (the admin layout sees to that)
  typeof window === "undefined" ? null : localStorage.getItem(key);

export default function Page() {
  const router = useRouter();
  const params = useSearchParams();
  const { show } = useAlertDialog();

  // null = not loaded yet, which is not the same as "none"
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [renters, setRenters] = useState<Renter[] | null>(null);
  const [utilities, setUtilities] = useState<Utility[] | null>(null);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [papers, setPapers] = useState<MainBill[]>([]);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [form, setForm] = useState<{ bill?: Bill; renterId?: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("all");
  const [renterId, setRenterId] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("newest");
  const [view, setView] = useState(() => (saved(VIEW_KEY) === "table" ? "table" : "grid"));
  const [groupBy, setGroupBy] = useState(() =>
    GROUPINGS.some((g) => g.value === saved(GROUP_KEY)) ? saved(GROUP_KEY)! : "month",
  );

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllBills().then((res) => setBills(res.data)),
      GetAllRenters().then((res) => setRenters(res.data)),
      GetAllUtilities().then((res) => setUtilities(res.data)),
      // Without them new bills simply use the plain utility rate
      GetAllConnections().then((res) => setConnections(res.data)).catch(() => {}),
      GetAllMainBills().then((res) => setPapers(res.data)).catch(() => {}),
      GetAllReadings().then((res) => setReadings(res.data)).catch(() => {}),
    ]);
    setFailed(results.some((r) => r.status === "rejected"));
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // State is only set once the requests answer, not during the effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Links from elsewhere: ?action=new&renterId= starts a bill, ?renterId= filters
  useEffect(() => {
    const renter = params.get("renterId");
    const isNew = params.get("action") === "new";
    if (!isNew && !renter) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- following a link
    if (isNew) setForm({ renterId: renter ?? undefined });
    else setRenterId(renter!);
    router.replace("/admin/bills");
  }, [params, router]);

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

  // A new bill takes its readings from the earlier ones, so they must be loaded
  const ready = bills && renters && utilities;

  const save = async (data: Bill) => {
    const existing = form?.bill;
    try {
      if (existing) {
        const res = await UpdateBill(data);
        setBills((list) => list?.map((b) => (b.id === existing.id ? { ...b, ...res.data } : b)) ?? null);
      } else {
        const res = await SaveBill(data);
        setBills((list) => [res.data, ...(list ?? [])]);
      }
      setForm(null);
      toast.success(`Bill ${existing ? "updated" : "saved"} successfully.`);
    } catch (err) {
      handleAxiosError(err, `Failed to ${existing ? "update" : "save"} bill.`);
    }
  };

  /** Saves each status on its own, and shows the ones that went through */
  const applyStatuses = async (changes: { bill: Bill; status: BillStatus }[]) => {
    const results = await Promise.allSettled(
      changes.map((change) => UpdateBillStatus(change.bill.id, change.status)),
    );
    const done = changes.filter((_, i) => results[i].status === "fulfilled");
    setBills(
      (list) =>
        list?.map((b) => {
          const change = done.find((c) => c.bill.id === b.id);
          return change ? { ...b, status: change.status } : b;
        }) ?? null,
    );
    const missed = changes.length - done.length;
    if (missed) toast.error(`${plural(missed, "bill")} could not be updated. Please try again.`);
    return done;
  };

  const changeStatus = async (targets: Bill[], next: BillStatus, fromSelection = false) => {
    const changes = targets.filter((b) => statusOf(b) !== next);
    if (changes.length === 0) return;
    const done = await applyStatuses(changes.map((bill) => ({ bill, status: next })));
    // After a bulk action only the ones that failed stay selected, ready to retry
    const saved = new Set(done.map((d) => d.bill.id));
    setSelected((current) =>
      fromSelection
        ? new Set(changes.filter((b) => !saved.has(b.id)).map((b) => b.id))
        : new Set([...current].filter((id) => !saved.has(id))),
    );
    if (done.length === 0) return;
    const what = done.length === 1 ? `${billName(done[0].bill)}'s bill` : plural(done.length, "bill");
    toast.success(`${what} marked ${next.toLowerCase()}.`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => applyStatuses(done.map(({ bill }) => ({ bill, status: statusOf(bill) }))),
      },
    });
  };

  const confirmPaid = (targets: Bill[], fromSelection = false) => {
    const unpaid = targets.filter(isUnpaid);
    if (unpaid.length === 0) return;
    const one = unpaid.length === 1 ? unpaid[0] : null;
    show({
      title: one ? "Mark bill as paid?" : `Mark ${unpaid.length} bills as paid?`,
      description: one
        ? `${billName(one)} · ${toDate(one.month) ? format(toDate(one.month)!, "MMM d, yyyy") : "No date"} · ${peso(one.total || 0)}`
        : `${peso(sumTotals(unpaid))} in total.`,
      actionLabel: "Mark as paid",
      onConfirm: () => changeStatus(unpaid, BillStatus.PAID, fromSelection),
    });
  };

  const confirmDelete = (bill: Bill) => {
    const date = toDate(bill.month);
    show({
      title: "Delete this bill?",
      description: `${billName(bill)}'s bill of ${peso(bill.total || 0)}${date ? ` for ${format(date, "MMMM yyyy")}` : ""} will be removed. To keep a record of it, mark it cancelled instead. This cannot be undone.`,
      actionLabel: "Delete bill",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteBill(bill.id);
          setBills((list) => list?.filter((b) => b.id !== bill.id) ?? null);
          toast.success("Bill deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete bill.");
        }
      },
    });
  };

  const pdf = async (bill: Bill, action: "view" | "download") => {
    try {
      // The PDF library is large, so it is only fetched when first needed
      const { viewBillPdf, downloadBillPdf } = await import("@/lib/generate-bill-pdf");
      const data = { ...bill, month: toDate(bill.month) ?? new Date() };
      await (action === "view" ? viewBillPdf(data) : downloadBillPdf(data));
    } catch {
      toast.error("Failed to create the PDF.");
    }
  };

  const all = bills ?? [];
  // Period and renter narrow everything below, including the totals at the top
  const scoped = all.filter(
    (b) => inPeriod(toDate(b.month), period) && (renterId === "all" || b.renterId === renterId),
  );
  const live = scoped.filter((b) => statusOf(b) !== BillStatus.CANCELLED);
  const unpaid = scoped.filter(isUnpaid);
  const overdue = scoped.filter((b) => statusOf(b) === BillStatus.OVERDUE);
  const paid = scoped.filter(isPaid);
  const rate = sumTotals(live) ? Math.round((sumTotals(paid) / sumTotals(live)) * 100) : 0;

  const needle = search.trim().toLowerCase();
  const searched = scoped.filter(
    (b) => !needle || `${billName(b)} ${b.renter?.property?.name ?? ""}`.toLowerCase().includes(needle),
  );
  const rows = searched.filter((b) => matchesStatus(b, status)).sort(compare[sort]);

  // "Show more" only lasts for the filters it was pressed under
  const viewKey = [period, renterId, status, needle, sort, groupBy].join("|");
  const [paging, setPaging] = useState({ viewKey, limit: PAGE_SIZE });
  const limit = paging.viewKey === viewKey ? paging.limit : PAGE_SIZE;
  const visible = rows.slice(0, limit);

  // Only what is on screen or matches the filters can be acted on
  const chosen = rows.filter((b) => selected.has(b.id));
  const toggleSelected = (bill: Bill) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(bill.id)) next.add(bill.id);
      return next;
    });

  const months = [...new Set(all.map(toDateKey).filter(Boolean) as string[])].sort().reverse();
  const periods = [
    ...PERIODS,
    ...months.map((key) => ({ value: key, label: format(new Date(`${key}-01T00:00:00`), "MMMM yyyy") })),
  ];
  const renterOptions = [
    { value: "all", label: "All renters" },
    ...(renters ?? []).map((r) => ({ value: r.id, label: r.name })),
  ];

  const filtered = !!needle || period !== "all" || renterId !== "all" || status !== "all";
  const clearFilters = () => {
    setSearch("");
    setPeriod("all");
    setRenterId("all");
    setStatus("all");
  };
  const toggleStatus = (next: string) => setStatus(status === next ? "all" : next);

  const actions = {
    selected,
    onSelect: toggleSelected,
    onEdit: (bill: Bill) => setForm({ bill }),
    onStatusChange: (bill: Bill, next: BillStatus) => changeStatus([bill], next),
    onMarkPaid: (bill: Bill) => confirmPaid([bill]),
    onPdf: pdf,
    onNewFor: (id: string) => setForm({ renterId: id }),
    onDelete: confirmDelete,
  };

  const ListView = view === "table" ? BillTable : BillGrid;
  const loaded = !!bills;

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">Bills</h1>
          <p className="text-xs font-medium text-zinc-500">
            {bills ? plural(bills.length, "bill") : "Rent, utilities and payments"}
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
          onClick={() => downloadCsv(rows)}
          disabled={rows.length === 0}
          aria-label="Export these bills as CSV"
          title="Export these bills as CSV"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40"
        >
          <Download className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setForm({ renterId: renterId === "all" ? undefined : renterId })}
          disabled={!ready}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          <CirclePlus className="size-3.5" aria-hidden />
          New bill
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
          label="Unpaid"
          value={loaded ? peso(sumTotals(unpaid)) : null}
          detail={loaded ? plural(unpaid.length, "bill") : null}
          failed={failed}
          active={status === "unpaid"}
          onClick={() => toggleStatus("unpaid")}
          dark
        />
        <StatTile
          label="Overdue"
          value={loaded ? peso(sumTotals(overdue)) : null}
          detail={loaded ? plural(overdue.length, "bill") : null}
          failed={failed}
          active={status === BillStatus.OVERDUE}
          onClick={() => toggleStatus(BillStatus.OVERDUE)}
        />
        <StatTile
          label="Collected"
          value={loaded ? peso(sumTotals(paid)) : null}
          detail={loaded ? plural(paid.length, "paid bill") : null}
          failed={failed}
          active={status === BillStatus.PAID}
          onClick={() => toggleStatus(BillStatus.PAID)}
        />
        <StatTile
          label="Billed"
          value={loaded ? peso(sumTotals(live)) : null}
          detail={loaded ? `${rate}% collected` : null}
          progress={rate}
          failed={failed}
        />
      </div>

      <div className={cn(card, "flex flex-wrap items-center gap-2 p-2")}>
        <label className="flex h-8 min-w-40 flex-1 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400 sm:max-w-64">
          <Search className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Renter or unit"
            aria-label="Search bills"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X className="size-3.5 text-zinc-400" />
            </button>
          )}
        </label>

        <Filter label="Period" value={period} onChange={setPeriod} options={periods} />
        <Filter label="Renter" value={renterId} onChange={setRenterId} options={renterOptions} />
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
          {STATUS_FILTERS.map((option) => {
            const count = searched.filter((b) => matchesStatus(b, option.value)).length;
            const always = ["all", "unpaid", BillStatus.PAID].includes(option.value);
            if (!always && count === 0 && status !== option.value) return null;
            return (
              <Chip key={option.value} active={status === option.value} count={count} onClick={() => toggleStatus(option.value)}>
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

      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg">
          <span className="mr-auto font-bold">
            {chosen.length} selected · <span className="tabular-nums">{peso(sumTotals(chosen))}</span>
          </span>
          {[
            chosen.length < rows.length && { label: `Select all ${rows.length}`, run: () => setSelected(new Set(rows.map((b) => b.id))) },
            chosen.some(isUnpaid) && { label: "Mark paid", run: () => confirmPaid(chosen, true) },
            chosen.some((b) => isUnpaid(b) && statusOf(b) !== BillStatus.OVERDUE) && {
              label: "Mark overdue",
              run: () => changeStatus(chosen.filter(isUnpaid), BillStatus.OVERDUE, true),
            },
            { label: "Export", run: () => downloadCsv(chosen) },
            { label: "Clear", run: () => setSelected(new Set()) },
          ].map(
            (action) =>
              action && (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.run}
                  className="rounded-lg bg-white/10 px-2.5 py-1 font-bold hover:bg-white/20"
                >
                  {action.label}
                </button>
              ),
          )}
        </div>
      )}

      {!bills ? (
        <Placeholder failed={failed} className="h-48" />
      ) : rows.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>
            {bills.length === 0
              ? "No bills yet. Create the first one for a renter."
              : "No bills match these filters."}
          </Empty>
          <button
            type="button"
            onClick={bills.length === 0 ? () => setForm({}) : clearFilters}
            disabled={bills.length === 0 && !ready}
            className="mx-auto block rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {bills.length === 0 ? "New bill" : "Clear filters"}
          </button>
        </div>
      ) : groupBy === "none" ? (
        <ListView bills={visible} {...actions} />
      ) : (
        sectionsOf(visible, groupBy, sort).map((section) => {
          // Totals cover the whole section, including what "Show more" still hides
          const whole = sectionsOf(rows, groupBy, sort).find((s) => s.name === section.name)!.items;
          const due = sumTotals(whole.filter(isUnpaid));
          const billed = sumTotals(whole.filter((b) => statusOf(b) !== BillStatus.CANCELLED));
          return (
            <Section
              key={`${groupBy}:${section.name}`}
              name={section.name}
              summary={`${plural(whole.length, "bill")} · ${peso(billed)}${due > 0 ? ` · ${peso(due)} unpaid` : ""}`}
            >
              <ListView bills={section.items} {...actions} />
            </Section>
          );
        })
      )}

      {rows.length > visible.length && (
        <button
          type="button"
          onClick={() => setPaging({ viewKey, limit: limit + PAGE_SIZE })}
          className="mx-auto block rounded-lg border border-zinc-200 bg-white px-4 py-1.5 text-xs font-bold hover:bg-zinc-50"
        >
          Show more ({rows.length - visible.length} left)
        </button>
      )}

      {form && ready && (
        <BillForm
          key={form.bill?.id ?? `new-${form.renterId ?? ""}`}
          bill={form.bill}
          renterId={form.renterId}
          renters={renters}
          utilities={utilities}
          bills={bills}
          connections={connections}
          papers={papers}
          readings={readings}
          onSave={save}
          onPdf={(action) => form.bill && pdf(form.bill, action)}
          onDelete={() => {
            const bill = form.bill;
            setForm(null);
            if (bill) confirmDelete(bill);
          }}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}

function toDateKey(bill: Bill) {
  const date = toDate(bill.month);
  return date && monthKey(date);
}
