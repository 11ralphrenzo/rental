"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { format, parse } from "date-fns";
import { AlertCircle, FilePlus, FilterX, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { GetAllProperties } from "@/services/property-service";
import { GetAllBills, UpdateBillStatus } from "@/services/bills-service";
import { GetAllRenters } from "@/services/renter-service";
import { GetAllRequests, UpdateRequest } from "@/services/admin-requests-service";
import { GetAllUtilities } from "@/services/utility-service";
import { GetAllConnections, GetAllMainBills, GetAllReadings } from "@/services/connection-service";
import { Property } from "@/models/property";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { RenterRequest } from "@/models/request";
import { Utility } from "@/models/utility";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { BillStatus } from "@/lib/enum";
import { cn, handleAxiosError } from "@/lib/utils";
import { useAlertDialog } from "@/context/AlertDialogContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import BillsPanel from "./components/bills-panel";
import { StatTile } from "./components/shared";
import UnitsPanel from "./components/units-panel";
import AlertsPanel from "./components/alerts-panel";
import CollectionsPanel from "./components/collections-panel";
import { MonthlyChart, OpenRequests, UpcomingBilling } from "./components/side-panels";
import {
  PERIODS,
  inPeriod,
  isPaid,
  isUnpaid,
  monthKey,
  peso,
  plural,
  statusOf,
  sumTotals,
  toDate,
  unitIdOf,
} from "./components/dashboard-utils";
import { unique } from "./components/grouping";

export default function AdminDashboard() {
  const { show } = useAlertDialog();

  // null = not loaded yet, which is not the same as "none"
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [properties, setProperties] = useState<Property[] | null>(null);
  const [renters, setRenters] = useState<Renter[] | null>(null);
  const [requests, setRequests] = useState<RenterRequest[] | null>(null);
  const [utilities, setUtilities] = useState<Utility[] | null>(null);
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [papers, setPapers] = useState<MainBill[] | null>(null);
  const [readings, setReadings] = useState<MeterReading[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);

  const [period, setPeriod] = useState("all");
  const [unit, setUnit] = useState("all");
  const [status, setStatus] = useState("all");

  // Each list is shown as soon as it arrives.
  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllBills().then((res) => setBills(res.data)),
      GetAllProperties().then((res) => setProperties(res.data)),
      GetAllRenters().then((res) => setRenters(res.data)),
      GetAllRequests().then((res) => setRequests(res.data)),
      GetAllUtilities().then((res) => setUtilities(res.data)),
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

  const changeStatus = async (bill: Bill, next: BillStatus) => {
    await UpdateBillStatus(bill.id, next);
    setBills(
      (list) =>
        list?.map((b) => (b.id === bill.id ? { ...b, status: next } : b)) ?? null,
    );
  };

  const markPaid = (bill: Bill) => {
    const previous = statusOf(bill);
    const date = toDate(bill.month);
    show({
      title: "Mark bill as paid?",
      description: [
        bill.renter?.name || "Unknown renter",
        date && format(date, "MMM d, yyyy"),
        peso(bill.total || 0),
      ]
        .filter(Boolean)
        .join(" · "),
      actionLabel: "Mark as paid",
      onConfirm: async () => {
        try {
          await changeStatus(bill, BillStatus.PAID);
          toast.success("Bill marked as paid.", {
            duration: 8000,
            action: {
              label: "Undo",
              onClick: () =>
                changeStatus(bill, previous).catch((err) =>
                  handleAxiosError(err, "Failed to undo."),
                ),
            },
          });
        } catch (err) {
          handleAxiosError(err, "Failed to update the bill.");
        }
      },
    });
  };

  const resolveRequest = (request: RenterRequest) =>
    show({
      title: "Resolve this request?",
      description: `${request.subject}: ${request.message}`,
      actionLabel: "Resolve",
      onConfirm: async () => {
        try {
          await UpdateRequest({ id: request.id, status: "resolved" });
          setRequests(
            (list) =>
              list?.map((r) =>
                r.id === request.id ? { ...r, status: "resolved" } : r,
              ) ?? null,
          );
          toast.success("Request resolved.");
        } catch (err) {
          handleAxiosError(err, "Failed to resolve the request.");
        }
      },
    });

  // The unit filter (one unit or a whole group) applies to everything except
  // occupancy and the unit list; the period filter only to bill figures.
  const groupIds = new Set(
    (properties ?? []).filter((p) => `group:${p.group}` === unit).map((p) => p.id),
  );
  const inUnit = (id?: string) =>
    unit === "all" || id === unit || (!!id && groupIds.has(id));

  // Alerts are judged only once everything they look at has arrived
  const alertData = useMemo(
    () =>
      bills && properties && utilities && connections && papers && readings
        ? { bills, properties, utilities, connections, papers, readings }
        : null,
    [bills, properties, utilities, connections, papers, readings],
  );

  const unitBills = bills && bills.filter((b) => inUnit(unitIdOf(b)));
  const periodBills =
    unitBills && unitBills.filter((b) => inPeriod(toDate(b.month), period));
  const unitRenters = renters && renters.filter((r) => inUnit(r.propertyId));
  const unitRequests = requests && requests.filter((r) => inUnit(r.propertyId));

  const unpaid = periodBills?.filter(isUnpaid);
  const paid = periodBills?.filter(isPaid);
  const collected = paid ? sumTotals(paid) : 0;
  const billed = collected + (unpaid ? sumTotals(unpaid) : 0);
  const rate = billed ? Math.round((collected / billed) * 100) : 0;
  const overdue =
    unpaid?.filter((b) => statusOf(b) === BillStatus.OVERDUE).length ?? 0;
  const hasPartial = unpaid?.some((b) => statusOf(b) === BillStatus.PARTIAL);

  const occupied = properties?.filter((p) => p.status === "Occupied");
  const occupancy = properties?.length
    ? Math.round((occupied!.length / properties.length) * 100)
    : 0;
  const monthlyRent = occupied?.reduce((sum, p) => sum + (p.monthly || 0), 0) ?? 0;

  // Months that actually have bills (plus the chosen one), newest first
  const billMonths = (bills ?? []).flatMap((b) => {
    const date = toDate(b.month);
    return date ? [monthKey(date)] : [];
  });
  if (/^\d{4}-\d{2}$/.test(period)) billMonths.push(period);

  const periodOptions = [
    ...PERIODS,
    ...[...new Set(billMonths)]
      .sort()
      .reverse()
      .map((key) => ({
        value: key,
        label: format(parse(key, "yyyy-MM", new Date()), "MMMM yyyy"),
      })),
  ];
  const unitOptions = [
    { value: "all", label: "All units" },
    ...unique((properties ?? []).map((p) => p.group)).map((group) => ({
      value: `group:${group}`,
      label: `All of ${group}`,
    })),
    ...(properties ?? []).map((p) => ({ value: p.id, label: p.name })),
  ];
  const filtered = period !== "all" || unit !== "all" || status !== "all";

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">
            Overview
          </h1>
          <p className="text-xs font-medium text-zinc-500">
            {format(new Date(), "EEEE, MMMM d")}
          </p>
        </div>

        <Filter label="Period" value={period} onChange={setPeriod} options={periodOptions} />
        <Filter label="Unit" value={unit} onChange={setUnit} options={unitOptions} />
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setPeriod("all");
              setUnit("all");
              setStatus("all");
            }}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-zinc-600 hover:bg-white"
          >
            <FilterX className="size-3.5" aria-hidden />
            Clear
          </button>
        )}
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
        <Link
          href="/admin/bills?action=new"
          className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700"
        >
          <FilePlus className="size-3.5" aria-hidden />
          New bill
        </Link>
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
          value={unpaid && peso(sumTotals(unpaid))}
          detail={
            unpaid &&
            `${plural(unpaid.length, "bill")} · ${overdue} overdue${
              hasPartial ? " · partials in full" : ""
            }`
          }
          failed={failed}
          active={status === "unpaid"}
          onClick={() => setStatus(status === "unpaid" ? "all" : "unpaid")}
          dark
        />
        <StatTile
          label="Collected"
          value={paid && peso(collected)}
          detail={paid && plural(paid.length, "paid bill")}
          failed={failed}
          active={status === BillStatus.PAID}
          onClick={() =>
            setStatus(status === BillStatus.PAID ? "all" : BillStatus.PAID)
          }
        />
        <StatTile
          label="Collection rate"
          value={periodBills && (billed ? `${rate}%` : "—")}
          detail={periodBills && `of ${peso(billed)} billed`}
          progress={periodBills && billed ? rate : undefined}
          failed={failed}
        />
        <StatTile
          label="Occupancy, all units"
          value={properties && `${occupancy}%`}
          detail={
            properties &&
            `${occupied!.length} of ${properties.length} · ${peso(monthlyRent)}/mo rent`
          }
          progress={properties ? occupancy : undefined}
          failed={failed}
        />
      </div>

      <AlertsPanel data={alertData} inUnit={inUnit} />

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <BillsPanel
            bills={periodBills}
            failed={failed}
            filterKey={`${period}|${unit}`}
            status={status}
            onStatusChange={setStatus}
            onMarkPaid={markPaid}
          />
        </div>
        <div className="grid min-w-0 grid-cols-1 items-start gap-3 md:grid-cols-3 xl:grid-cols-1">
          <MonthlyChart
            bills={unitBills}
            failed={failed}
            period={period}
            onPeriodChange={setPeriod}
          />
          <UpcomingBilling renters={unitRenters} bills={bills} failed={failed} />
          <OpenRequests
            requests={unitRequests}
            failed={failed}
            onResolve={resolveRequest}
          />
        </div>
      </div>

      <CollectionsPanel bills={unitBills} failed={failed} />

      <UnitsPanel
        properties={properties}
        failed={failed}
        selected={unit}
        onSelect={setUnit}
      />
    </div>
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        aria-label={label}
        className="max-w-44 rounded-lg border-zinc-200 bg-white text-xs font-bold"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
