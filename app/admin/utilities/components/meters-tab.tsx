"use client";

import { Dispatch, Fragment, SetStateAction, useState } from "react";
import { addDays, format, isBefore, startOfDay } from "date-fns";
import { toast } from "sonner";
import {
  Check,
  CirclePlus,
  ChevronRight,
  Copy,
  FilePlus2,
  Gauge,
  MoreHorizontal,
  Pencil,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Bill } from "@/models/bill";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import {
  DeleteConnection,
  DeleteMainBill,
  DeleteReading,
  SaveConnection,
  SaveMainBill,
  SaveReadings,
  UpdateConnection,
  UpdateMainBill,
} from "@/services/connection-service";
import { useAlertDialog } from "@/context/AlertDialogContext";
import { cn, handleAxiosError } from "@/lib/utils";
import { card, peso, plural, toDate } from "../../components/dashboard-utils";
import { Empty } from "../../components/shared";
import ConnectionForm from "./connection-form";
import ReadingsForm from "./readings-form";
import { readingsOf } from "./readings";
import PaperForm from "./paper-form";
import {
  currentRate,
  newestFirst,
  nextReading,
  paperRate,
  Reading,
  readingsDue,
} from "./connections";
import { checkPaper } from "./reconciliation";
import ReconciliationPanel from "./reconciliation-panel";
import { Actions, focus, quantity, RateCell, Readings, UtilityRow } from "./utility-list";
import { colorOf } from "./meter-colors";

const day = (value: unknown) => {
  const date = toDate(value);
  return date ? format(date, "MMM d") : "—";
};
const readText = (days: number) =>
  days < 0
    ? `${-days} day${days === -1 ? "" : "s"} late`
    : days === 0
      ? "today"
      : days === 1
        ? "tomorrow"
        : `in ${days} days`;
const dayYear = (value: unknown) => {
  const date = toDate(value);
  return date ? format(date, "MMM d, yyyy") : "—";
};

type Props = {
  utilities: Utility[];
  properties: Property[];
  bills: Bill[] | null;
  connections: Connection[] | null;
  papers: MainBill[] | null;
  readings: MeterReading[];
  setReadings: Dispatch<SetStateAction<MeterReading[]>>;
  setConnections: Dispatch<SetStateAction<Connection[] | null>>;
  setPapers: Dispatch<SetStateAction<MainBill[] | null>>;
  failed: boolean;
  /** Every utility with its usage, for the section headers */
  rows: UtilityRow[];
  group: "utility" | "place";
  search: string;
  usageLabel: string;
} & Actions;

type Section = {
  key: string;
  title: string;
  row?: UtilityRow;
  meters: Connection[];
};

export default function MetersTab({
  utilities,
  properties,
  bills,
  connections,
  papers,
  readings,
  setReadings,
  setConnections,
  setPapers,
  failed,
  rows,
  group,
  search,
  usageLabel,
  ...actions
}: Props) {
  const { show } = useAlertDialog();
  const [open, setOpen] = useState<string | null>(null);
  const [openUtility, setOpenUtility] = useState<string | null>(null);
  const [meterForm, setMeterForm] = useState<Partial<Connection> | null>(null);
  const [readingForm, setReadingForm] = useState<Connection | null>(null);
  const [paperForm, setPaperForm] = useState<{ connection: Connection; paper?: MainBill } | null>(null);

  const utilityOf = (id: string) => utilities.find((u) => u.id === id);

  const readingsOfMeter = (meter: Connection) =>
    (meter.propertyIds ?? []).flatMap((id) => readingsOf(readings, id, meter.utilityId));

  /** The period starts the day after the last one ended: a paper's end, else the last reading */
  const fromFor = (meter: Connection) => {
    const scheduled = nextReading(meter, papers ?? [])?.from;
    if (scheduled) return scheduled;
    const newest = readingsOfMeter(meter)
      .map((r) => toDate(r.date))
      .filter((d): d is Date => !!d)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    return newest ? addDays(newest, 1) : null;
  };

  const papersOf = (id: string) => newestFirst((papers ?? []).filter((p) => p.connectionId === id));

  const saveMeter = async (data: Partial<Connection>) => {
    const id = meterForm?.id;
    try {
      if (id) {
        const res = await UpdateConnection({ ...data, id });
        setConnections((list) => list?.map((c) => (c.id === id ? res.data : c)) ?? null);
      } else {
        const res = await SaveConnection(data);
        setConnections((list) => [...(list ?? []), res.data]);
      }
      setMeterForm(null);
      toast.success(`Main meter ${id ? "updated" : "saved"} successfully.`);
    } catch (err) {
      handleAxiosError(err, `Failed to ${id ? "update" : "save"} main meter.`);
    }
  };

  const deleteMeter = (meter: Connection) => {
    const count = papersOf(meter.id).length;
    show({
      title: `Delete ${meter.name}?`,
      description: `${count ? `Its ${plural(count, "billing paper")} will be deleted too. ` : ""}Bills already made keep their rates. This cannot be undone.`,
      actionLabel: "Delete main meter",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteConnection(meter.id);
          setConnections((list) => list?.filter((c) => c.id !== meter.id) ?? null);
          setPapers((list) => list?.filter((p) => p.connectionId !== meter.id) ?? null);
          toast.success("Main meter deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete main meter.");
        }
      },
    });
  };

  const savePaper = async (data: Partial<MainBill>) => {
    const id = paperForm?.paper?.id;
    try {
      if (id) {
        const res = await UpdateMainBill({ ...data, id });
        setPapers((list) => list?.map((p) => (p.id === id ? res.data : p)) ?? null);
      } else {
        const res = await SaveMainBill(data);
        setPapers((list) => [res.data, ...(list ?? [])]);
        setOpen(res.data.connectionId);
      }
      setPaperForm(null);
      toast.success(`Billing paper ${id ? "updated" : "saved"} successfully.`);
    } catch (err) {
      handleAxiosError(err, `Failed to ${id ? "update" : "save"} billing paper.`);
    }
  };

  const togglePaid = async (paper: MainBill) => {
    try {
      const res = await UpdateMainBill({ id: paper.id, paid: !paper.paid });
      setPapers((list) => list?.map((p) => (p.id === paper.id ? res.data : p)) ?? null);
    } catch (err) {
      handleAxiosError(err, "Failed to update billing paper.");
    }
  };

  const deletePaper = (paper: MainBill) =>
    show({
      title: "Delete this billing paper?",
      description: "Renters' bills are not changed, but the rate they get next will come from the previous paper. This cannot be undone.",
      actionLabel: "Delete paper",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteMainBill(paper.id);
          setPapers((list) => list?.filter((p) => p.id !== paper.id) ?? null);
          toast.success("Billing paper deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete billing paper.");
        }
      },
    });

  const markRead = async (reading: Reading, quiet = false) => {
    try {
      const res = await UpdateConnection({ id: reading.connection.id, readFor: reading.date.toISOString() });
      setConnections((list) => list?.map((c) => (c.id === res.data.id ? res.data : c)) ?? null);
      if (!quiet) toast.success(`Marked ${reading.connection.name} as read.`);
    } catch (err) {
      handleAxiosError(err, "Failed to mark the readings as taken.");
    }
  };

  const saveReadings = async (
    meter: Connection,
    data: {
      dateKey: string;
      date: string;
      periodFrom?: string;
      readings: { propertyId: string; value: number; previousValue?: number }[];
    },
  ) => {
    try {
      const res = await SaveReadings({ connectionId: meter.id, ...data });
      // Saving a day again replaces that day's reading
      setReadings((list) => [...res.data, ...list.filter((r) => !res.data.some((n) => n.id === r.id))]);
      setReadingForm(null);
      toast.success(`Saved ${plural(res.data.length, "reading")}.`);
      const due = nextReading(meter, papers ?? []);
      if (due && !due.done) await markRead(due, true);
    } catch (err) {
      handleAxiosError(err, "Failed to save readings.");
    }
  };

  const deleteReading = (reading: MeterReading, house?: Property) =>
    show({
      title: "Delete this reading?",
      description: `${house?.name ?? "This house"}'s reading of ${reading.value} on ${dayYear(reading.date)} will be removed. Bills already made are not changed.`,
      actionLabel: "Delete reading",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await DeleteReading(reading.id);
          setReadings((list) => list.filter((r) => r.id !== reading.id));
          toast.success("Reading deleted successfully.");
        } catch (err) {
          handleAxiosError(err, "Failed to delete reading.");
        }
      },
    });

  const toRead = readingsDue(connections ?? [], papers ?? []);

  // Search finds a utility by name or unit, and a meter by name, provider or account
  const needle = search.trim().toLowerCase();
  const meterText = (m: Connection) =>
    `${m.name} ${m.provider ?? ""} ${m.accountNo ?? ""} ${utilityOf(m.utilityId)?.name ?? ""}`.toLowerCase();
  const placeOf = (m: Connection) => {
    const counts = new Map<string, number>();
    for (const id of m.propertyIds ?? []) {
      const place = properties.find((p) => p.id === id)?.group?.trim();
      if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "No place set";
  };
  const byName = (a: Connection, b: Connection) =>
    a.name.localeCompare(b.name, undefined, { numeric: true });

  const sections: Section[] = [];
  if (connections) {
    if (group === "utility") {
      for (const row of rows) {
        const utilityHit = `${row.utility.name} ${row.utility.unit ?? ""}`.toLowerCase().includes(needle);
        const own = connections.filter((m) => m.utilityId === row.utility.id).sort(byName);
        const meters = utilityHit ? own : own.filter((m) => meterText(m).includes(needle));
        if (utilityHit || meters.length) sections.push({ key: row.utility.id, title: row.utility.name, row, meters });
      }
      const known = new Set(rows.map((r) => r.utility.id));
      const orphans = connections.filter((m) => !known.has(m.utilityId) && meterText(m).includes(needle));
      if (orphans.length) sections.push({ key: "other", title: "Other", meters: orphans.sort(byName) });
    } else {
      const places = new Map<string, Connection[]>();
      for (const m of connections.filter((m) => meterText(m).includes(needle))) {
        const place = placeOf(m);
        places.set(place, [...(places.get(place) ?? []), m]);
      }
      [...places.entries()]
        .sort(([a], [b]) => (a === "No place set" ? 1 : b === "No place set" ? -1 : a.localeCompare(b)))
        .forEach(([title, meters]) => sections.push({ key: title, title, meters: meters.sort(byName) }));
    }
  }

  const renderMeters = (list: Connection[], showUtility: boolean) => (
    <table className="w-full text-xs">
      <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
        <tr>
          <th className="px-2 py-1.5 font-bold">Main meter</th>
          <th className="hidden px-2 py-1.5 font-bold md:table-cell">Latest paper</th>
          <th className="px-2 py-1.5 text-right font-bold">Rate</th>
          <th className="hidden px-2 py-1.5 font-bold lg:table-cell">Next reading</th>
          <th className="w-8">
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-50">
        {list.map((meter) => {
          const utility = utilityOf(meter.utilityId);
          const papersOfMeter = papersOf(meter.id);
          const latest = papersOfMeter[0];
          const rate = currentRate(meter.id, papersOfMeter);
          const reading = nextReading(meter, papersOfMeter);
          const expanded = open === meter.id;
          const color = colorOf(meter);
          return (
            <Fragment key={meter.id}>
              <tr className="hover:bg-zinc-50/70">
                <td className="w-full max-w-0 py-1.5 pr-2 md:w-auto md:max-w-none">
                  <button
                    type="button"
                    onClick={() => setOpen(expanded ? null : meter.id)}
                    aria-expanded={expanded}
                    title="Show billing papers"
                    className={cn("flex w-full items-center gap-1.5 rounded-lg px-1 text-left", focus)}
                  >
                    <span className={cn("h-8 w-1 shrink-0 rounded-full", color.bar)} aria-hidden />
                    <ChevronRight
                      className={cn("size-4 shrink-0 text-zinc-400 transition-transform", expanded && "rotate-90")}
                      aria-hidden
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold">{meter.name}</span>
                        {showUtility && (
                          <span className={cn("shrink-0 rounded-md px-1.5 py-px text-[10px] font-bold", color.tint)}>
                            {utility?.name ?? "Unknown utility"}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {[
                          meter.provider,
                          meter.accountNo && `#${meter.accountNo}`,
                          plural(meter.propertyIds?.length ?? 0, "house"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="hidden whitespace-nowrap px-2 md:table-cell">
                  {latest ? (
                    <>
                      <span className="block font-bold tabular-nums">
                        {peso(latest.amount)} · {quantity(latest.units, utility?.unit)}
                      </span>
                      <span className="block text-[11px] text-zinc-500">
                        {day(latest.periodStart)} – {dayYear(latest.periodEnd)}
                        {!latest.paid && " · unpaid"}
                      </span>
                    </>
                  ) : (
                    <span className="text-zinc-500">No paper yet</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-2 text-right text-sm font-black tabular-nums">
                  {rate !== null ? peso(rate) : "—"}
                  {rate !== null && (
                    <span className="block text-[10px] font-medium text-zinc-500">per {utility?.unit || "unit"}</span>
                  )}
                </td>
                <td className="hidden whitespace-nowrap px-2 lg:table-cell">
                  {reading ? (
                    <>
                      <span
                        className={cn(
                          "block font-bold",
                          reading.done ? "text-emerald-700" : reading.days < 0 ? "text-red-600" : reading.days <= 7 ? "text-amber-700" : "text-zinc-600",
                        )}
                      >
                        Read {format(reading.date, "MMM d")}
                      </span>
                      <span className="block text-[11px] text-zinc-500">
                        {reading.done ? (reading.days <= 0 ? "waiting for the paper" : "done") : readText(reading.days)}
                      </span>
                    </>
                  ) : (
                    <span className="text-zinc-500">Add a paper to schedule</span>
                  )}
                </td>
                <td className="pr-1">
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger
                      aria-label={`Actions for ${meter.name}`}
                      className={cn("flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100", focus)}
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setReadingForm(meter)}>
                        <Gauge className="size-3.5" /> Enter readings
                      </DropdownMenuItem>
                      {reading && !reading.done && (
                        <DropdownMenuItem onSelect={() => markRead(reading)}>
                          <Check className="size-3.5" /> Mark as read
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => setPaperForm({ connection: meter })}>
                        <FilePlus2 className="size-3.5" /> Add billing paper
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setMeterForm(meter)}>
                        <Pencil className="size-3.5" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => deleteMeter(meter)}>
                        <Trash2 className="size-3.5" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
              {expanded && (
                <tr>
                  <td colSpan={5} className="pb-2">
                    <Papers
                      meter={meter}
                      utility={utility}
                      papers={papersOfMeter}
                      houses={properties.filter((p) => meter.propertyIds?.includes(p.id))}
                      bills={bills}
                      readings={readingsOfMeter(meter)}
                      onDeleteReading={deleteReading}
                      onAdd={() => setPaperForm({ connection: meter })}
                      onEdit={(paper) => setPaperForm({ connection: meter, paper })}
                      onPaid={togglePaid}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <>
      {toRead.length > 0 && (
        <div className={cn(card, "space-y-1.5 p-2")}>
          <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold">
            <Gauge className="size-3.5 text-zinc-500" aria-hidden />
            Read the sub-meters
          </h2>
          <ul className="grid grid-cols-1 gap-1.5 lg:grid-cols-2">
            {toRead.map((reading) => {
              const houses = properties.filter((p) => reading.connection.propertyIds?.includes(p.id));
              return (
                <li key={reading.connection.id} className="flex items-center gap-2 rounded-xl bg-zinc-50 px-2.5 py-2">
                  <span className={cn("h-9 w-1 shrink-0 rounded-full", colorOf(reading.connection).bar)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{reading.connection.name}</p>
                    <p className="truncate text-[11px] text-zinc-500">
                      <span className={cn("font-bold", reading.days <= 0 ? "text-red-600" : "text-amber-700")}>
                        {readText(reading.days)}
                      </span>
                      {" · "}period {day(reading.from)} – {dayYear(reading.date)}
                    </p>
                    <p className="truncate text-[11px] text-zinc-500">
                      {houses.length ? houses.map((h) => h.name).join(", ") : "No houses chosen"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markRead(reading)}
                    title="Dismiss without entering numbers"
                    className={cn("h-7 shrink-0 rounded-lg px-2 text-xs font-bold text-zinc-500 underline hover:text-zinc-900", focus)}
                  >
                    Mark as read
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingForm(reading.connection)}
                    className={cn("flex h-7 shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 text-xs font-bold text-white hover:bg-zinc-700", focus)}
                  >
                    <Gauge className="size-3.5" aria-hidden />
                    Enter readings
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {connections && papers && bills && (
        <ReconciliationPanel
          connections={connections}
          papers={papers}
          bills={bills}
          readings={readings}
          properties={properties}
          utilities={utilities}
        />
      )}

      {group === "place" && rows.length > 0 && (
        <div className={cn(card, "flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2")}>
          <span className="text-[11px] font-bold text-zinc-500">Standard rates</span>
          {rows.map(({ utility }) => (
            <span key={utility.id} className="flex items-center gap-1 text-xs font-bold">
              {utility.name}
              <RateCell utility={utility} onRateChange={actions.onRateChange} />
              <span className="text-[11px] font-medium text-zinc-500">per {utility.unit || "unit"}</span>
            </span>
          ))}
        </div>
      )}

      {!connections ? (
        <div className={cn(card, "py-6")}>
          <Empty>{failed ? "Not available." : "Loading..."}</Empty>
        </div>
      ) : sections.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>No utilities or main meters match &ldquo;{search}&rdquo;.</Empty>
        </div>
      ) : (
        sections.map(({ key, title, row, meters }) => {
          const utility = row?.utility;
          const usage = row?.usage;
          const expandedUtility = !!row && openUtility === key && !!usage;
          return (
            <section key={key} className={cn(card, "p-2")} aria-label={title}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pb-1.5">
                {row && utility ? (
                  <button
                    type="button"
                    onClick={() => setOpenUtility(expandedUtility ? null : key)}
                    disabled={!usage}
                    aria-expanded={expandedUtility}
                    title="Show the latest reading of each renter"
                    className={cn("flex min-w-0 items-center gap-1.5 rounded-lg text-left", focus)}
                  >
                    <ChevronRight
                      className={cn("size-4 shrink-0 text-zinc-400 transition-transform", expandedUtility && "rotate-90")}
                      aria-hidden
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-black">{title}</span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        per {utility.unit || "unit"}
                        {usage && ` · ${plural(usage.bills, "bill")}, ${peso(usage.amount)} ${usageLabel}`}
                        {usage?.used ? ` · ${quantity(usage.used, utility.unit)}` : ""}
                      </span>
                    </span>
                  </button>
                ) : (
                  <span className="min-w-0">
                    <h2 className="truncate text-sm font-black">{title}</h2>
                    <span className="block text-[11px] text-zinc-500">{plural(meters.length, "main meter")}</span>
                  </span>
                )}

                <div className="ml-auto flex items-center gap-2">
                  {utility && (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-zinc-500">
                      Standard rate
                      <RateCell utility={utility} onRateChange={actions.onRateChange} />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setMeterForm(utility ? { utilityId: utility.id } : {})}
                    disabled={!connections}
                    className={cn("flex h-7 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-xs font-bold hover:bg-zinc-50", focus)}
                  >
                    <CirclePlus className="size-3.5" aria-hidden />
                    Main meter
                  </button>
                  {utility && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger
                        aria-label={`Actions for ${utility.name}`}
                        className={cn("flex size-7 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100", focus)}
                      >
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => actions.onEdit(utility)}>
                          <Pencil className="size-3.5" /> Edit utility
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => actions.onDuplicate(utility)}>
                          <Copy className="size-3.5" /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(utility)}>
                          <Trash2 className="size-3.5" /> Delete utility
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>

              {expandedUtility && utility && usage && (
                <div className="pb-2">
                  <Readings utility={utility} usage={usage} />
                </div>
              )}

              {meters.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 px-3 py-3 text-center text-xs text-zinc-500">
                  No main meters for {title} yet. Houses are billed the standard rate.
                </p>
              ) : (
                renderMeters(meters, group === "place")
              )}
            </section>
          );
        })
      )}

      {meterForm && connections && (
        <ConnectionForm
          key={meterForm.id ?? "new"}
          initial={meterForm}
          utilities={utilities}
          properties={properties}
          connections={connections}
          onSave={saveMeter}
          onDelete={() => {
            const meter = connections.find((c) => c.id === meterForm.id);
            setMeterForm(null);
            if (meter) deleteMeter(meter);
          }}
          onClose={() => setMeterForm(null)}
        />
      )}

      {readingForm && (
        <ReadingsForm
          key={readingForm.id}
          connection={readingForm}
          utility={utilityOf(readingForm.utilityId)}
          houses={properties.filter((p) => readingForm.propertyIds?.includes(p.id))}
          bills={bills ?? []}
          readings={readings}
          rate={currentRate(readingForm.id, papersOf(readingForm.id))}
          defaultFrom={fromFor(readingForm)}
          onSave={(data) => saveReadings(readingForm, data)}
          onClose={() => setReadingForm(null)}
        />
      )}

      {paperForm && (
        <PaperForm
          key={paperForm.paper?.id ?? `new-${paperForm.connection.id}`}
          connection={paperForm.connection}
          utility={utilityOf(paperForm.connection.utilityId)}
          paper={paperForm.paper}
          papers={papersOf(paperForm.connection.id)}
          onSave={savePaper}
          onDelete={() => {
            const paper = paperForm.paper;
            setPaperForm(null);
            if (paper) deletePaper(paper);
          }}
          onClose={() => setPaperForm(null)}
        />
      )}
    </>
  );
}

function Papers({
  meter,
  utility,
  papers,
  houses,
  bills,
  readings,
  onDeleteReading,
  onAdd,
  onEdit,
  onPaid,
}: {
  meter: Connection;
  utility?: Utility;
  papers: MainBill[];
  houses: Property[];
  bills: Bill[] | null;
  /** This meter's sub-meter readings, newest first */
  readings: MeterReading[];
  onDeleteReading: (reading: MeterReading, house?: Property) => void;
  onAdd: () => void;
  onEdit: (paper: MainBill) => void;
  onPaid: (paper: MainBill) => void;
}) {
  const today = startOfDay(new Date());
  return (
    <div className="space-y-2 rounded-xl bg-zinc-50 p-2">
      <p className="px-1 text-[11px] text-zinc-500">
        <span className="font-bold">Houses: </span>
        {houses.length ? houses.map((h) => h.name).join(", ") : "none chosen. Edit the meter to add some."}
      </p>

      {papers.length === 0 ? (
        <p className="py-2 text-center text-xs text-zinc-500">No billing papers entered yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {papers.map((paper) => {
            const rate = paperRate(paper);
            const due = toDate(paper.dueDate);
            const late = !paper.paid && !!due && isBefore(due, today);
            const check = bills ? checkPaper(meter, paper, papers, bills, readings) : null;
            return (
              <li key={paper.id} className="rounded-lg bg-white px-2 py-1.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold tabular-nums">
                      {day(paper.periodStart)} – {dayYear(paper.periodEnd)}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {quantity(paper.units, utility?.unit)}
                      {rate !== null && ` · ${peso(rate)} per ${utility?.unit || "unit"}`}
                      {due && ` · due ${dayYear(due)}`}
                      {paper.notes && ` · ${paper.notes}`}
                    </p>
                  </div>
                  <p className="text-sm font-black tabular-nums">{peso(paper.amount)}</p>
                  <button
                    type="button"
                    onClick={() => onPaid(paper)}
                    aria-pressed={paper.paid}
                    title={paper.paid ? "Mark as unpaid" : "Mark as paid"}
                    className={cn(
                      "h-6 rounded-md px-2 text-[11px] font-bold",
                      focus,
                      paper.paid
                        ? "bg-emerald-100 text-emerald-800"
                        : late
                          ? "bg-red-100 text-red-800"
                          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
                    )}
                  >
                    {paper.paid ? "Paid" : late ? "Overdue" : "Unpaid"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(paper)}
                    aria-label="Edit billing paper"
                    title="Edit"
                    className={cn("flex size-6 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100", focus)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                </div>
                {check && (
                  <p className="mt-1 flex items-start gap-1 text-[11px] text-zinc-500">
                    {check.bills === 0 ? (
                      "No renter bills dated in this period."
                    ) : (
                      <>
                        {check.margin !== null && check.margin < -1 && (
                          <TriangleAlert className="mt-px size-3 shrink-0 text-amber-600" aria-hidden />
                        )}
                        <span>
                          Renters billed {peso(check.billedAmount)} for {quantity(check.billedUnits, utility?.unit)} (
                          {plural(check.bills, "bill")}).{" "}
                          {check.margin === null || check.margin === 0
                            ? "Matches"
                            : check.margin < 0
                              ? `${peso(-check.margin)} short`
                              : `${peso(check.margin)} over`}
                          {check.lostUnits !== null && check.lostUnits > 0 && `, ${quantity(check.lostUnits, utility?.unit)} not on any sub-meter`}.
                        </span>
                      </>
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={onAdd}
        className="flex h-7 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-bold hover:bg-zinc-50"
      >
        <FilePlus2 className="size-3" aria-hidden />
        Add billing paper
      </button>

      {readings.length > 0 && (
        <div>
          <p className="mb-1 px-1 text-[11px] font-bold text-zinc-500">Recent sub-meter readings</p>
          <ul className="grid grid-cols-1 gap-1 md:grid-cols-2 xl:grid-cols-3">
            {[...readings]
              .sort((a, b) => (toDate(b.date)?.getTime() ?? 0) - (toDate(a.date)?.getTime() ?? 0))
              .slice(0, 9)
              .map((reading) => {
                const house = houses.find((h) => h.id === reading.propertyId);
                return (
                  <li key={reading.id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1">
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-bold">{house?.name ?? "Removed house"}</span>
                      <span className="text-[11px] text-zinc-500">
                        {" · "}
                        {reading.periodFrom ? `${day(reading.periodFrom)} – ${dayYear(reading.date)}` : dayYear(reading.date)}
                      </span>
                    </span>
                    <span className="font-bold tabular-nums">
                      {reading.previousValue != null && `${reading.previousValue} → `}
                      {reading.value}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteReading(reading, house)}
                      aria-label="Delete reading"
                      title="Delete reading"
                      className={cn("flex size-6 items-center justify-center rounded-md text-zinc-400 hover:bg-red-50 hover:text-red-600", focus)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      )}
    </div>
  );
}
