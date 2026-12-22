"use client";

import { Fragment, useMemo, useState } from "react";
import { format } from "date-fns";
import { ChevronRight, Download, Scale, TriangleAlert } from "lucide-react";
import { Bill } from "@/models/bill";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import { cn } from "@/lib/utils";
import { card, peso, plural, saveCsv, toDate } from "../../components/dashboard-utils";
import { focus, quantity } from "./utility-list";
import { colorOf } from "./meter-colors";
import { Level, LOSS_HIGH, LOSS_WATCH, MeterSummary, PaperCheck, summarize } from "./reconciliation";

const LEVELS: Record<Level, { label: string; chip: string }> = {
  ok: { label: "Normal", chip: "bg-emerald-100 text-emerald-800" },
  watch: { label: "Watch", chip: "bg-amber-100 text-amber-800" },
  high: { label: "Check", chip: "bg-red-100 text-red-800" },
  unknown: { label: "Incomplete", chip: "bg-zinc-100 text-zinc-600" },
};

const pct = (value: number) => `${value < 0 ? "−" : ""}${Math.abs(value)}%`;
const signed = (amount: number) => `${amount < 0 ? "−" : amount > 0 ? "+" : ""}${peso(Math.abs(amount))}`;
const tone = (amount: number | null) =>
  amount === null ? "text-zinc-400" : amount < 0 ? "text-red-600" : amount > 0 ? "text-emerald-700" : "text-zinc-600";
const period = (paper: MainBill) => {
  const from = toDate(paper.periodStart);
  const to = toDate(paper.periodEnd);
  return `${from ? format(from, "MMM d") : "—"} – ${to ? format(to, "MMM d, yyyy") : "—"}`;
};

type Props = {
  connections: Connection[];
  papers: MainBill[];
  bills: Bill[] | null;
  readings: MeterReading[];
  properties: Property[];
  utilities: Utility[];
};

/** What to tell the owner about the latest paper, most important first */
function notesFor(
  summary: MeterSummary,
  utility: Utility | undefined,
  houseName: (id: string) => string,
): { warn: boolean; text: string }[] {
  const check = summary.latest;
  if (!check) return [];
  const unit = utility?.unit || "unit";
  const notes: { warn: boolean; text: string }[] = [];

  if (check.lossPct !== null && check.lossPct < -2) {
    notes.push({
      warn: true,
      text: `The sub-meters add up to more than the main meter. A reading is probably mistyped, or the main meter paper has the wrong units.`,
    });
  } else if (check.level === "high" && check.lostUnits !== null) {
    notes.push({
      warn: true,
      text: `${quantity(check.lostUnits, utility?.unit)} (${pct(check.lossPct ?? 0)}) did not reach any sub-meter. Look for a leak, a faulty sub-meter or a connection that isn't metered.`,
    });
  }
  if (summary.trend !== null && summary.trend >= 2 && (check.lossPct ?? 0) > LOSS_WATCH) {
    notes.push({
      warn: true,
      text: `Loss is ${summary.trend} points above the average of the earlier papers, so it is getting worse.`,
    });
  }
  if (check.costPerUnit !== null && check.chargedRate !== null && check.chargedRate < check.costPerUnit) {
    notes.push({
      warn: true,
      text: `Renters were charged ${peso(check.chargedRate)} per ${unit}, but each ${unit} costs you ${peso(check.costPerUnit)}. Raise the rate you charge.`,
    });
  }
  if (check.breakEvenRate !== null && check.chargedRate !== null && check.chargedRate < check.breakEvenRate) {
    notes.push({
      warn: false,
      text: `Because of the loss, you need to charge ${peso(check.breakEvenRate)} per ${unit} to cover this paper (paper rate ${peso(check.costPerUnit ?? 0)}).`,
    });
  }
  if (check.source === "readings" && !check.complete) {
    const missing = check.houses.filter((h) => h.units === null);
    notes.push({
      warn: false,
      text: `No usable reading for ${missing
        .map((h) => `${houseName(h.propertyId)}${h.problem === "went-down" ? " (lower than before)" : h.problem === "no-start" ? " (no starting value)" : ""}`)
        .join(", ")}, so the unaccounted amount may be overstated.`,
    });
  }
  if (check.source === "bills") {
    notes.push({
      warn: false,
      text: "Based on the readings on renters' bills. Enter sub-meter readings for a more exact figure.",
    });
  }
  if (check.source === "none") {
    notes.push({ warn: false, text: "No sub-meter readings or renter bills fall in this period yet." });
  }
  return notes;
}

function LossBar({ pct: value }: { pct: number | null }) {
  if (value === null) return <span className="text-zinc-400">—</span>;
  const level = value < -2 || value > LOSS_HIGH ? "bg-red-500" : value > LOSS_WATCH ? "bg-amber-500" : "bg-emerald-500";
  return (
    <span className="flex items-center justify-end gap-1.5">
      <span className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-zinc-100 sm:block" aria-hidden>
        <span className={cn("block h-full rounded-full", level)} style={{ width: `${Math.min(100, Math.abs(value) * 4)}%` }} />
      </span>
      <span className="tabular-nums">{pct(value)}</span>
    </span>
  );
}

function History({ checks, utility }: { checks: PaperCheck[]; utility?: Utility }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-[11px]">
        <thead className="text-left uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-2 py-1 font-bold">Paper</th>
            <th className="px-2 py-1 text-right font-bold">Main meter</th>
            <th className="px-2 py-1 text-right font-bold">Sub-meters</th>
            <th className="px-2 py-1 text-right font-bold">Unaccounted</th>
            <th className="px-2 py-1 text-right font-bold">Paid</th>
            <th className="px-2 py-1 text-right font-bold">Billed</th>
            <th className="px-2 py-1 text-right font-bold">Margin</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-50 bg-white">
          {checks.map((c) => (
            <tr key={c.paper.id}>
              <td className="whitespace-nowrap px-2 py-1 font-bold">{period(c.paper)}</td>
              <td className="px-2 py-1 text-right tabular-nums">{quantity(c.paper.units, utility?.unit)}</td>
              <td className="px-2 py-1 text-right tabular-nums">
                {c.subUnits === null ? "—" : quantity(c.subUnits, utility?.unit)}
              </td>
              <td className="px-2 py-1 text-right font-bold">
                <LossBar pct={c.lossPct} />
              </td>
              <td className="px-2 py-1 text-right tabular-nums">{peso(c.paper.amount)}</td>
              <td className="px-2 py-1 text-right tabular-nums">{c.bills ? peso(c.billedAmount) : "—"}</td>
              <td className={cn("px-2 py-1 text-right font-bold tabular-nums", tone(c.margin))}>
                {c.margin === null ? "—" : signed(c.margin)}
                {c.marginPct !== null && <span className="font-medium text-zinc-500"> ({pct(c.marginPct)})</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ReconciliationPanel({ connections, papers, bills, readings, properties, utilities }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const summaries = useMemo(
    () =>
      bills
        ? connections
            .filter((c) => papers.some((p) => p.connectionId === c.id))
            .map((c) => summarize(c, papers, bills, readings))
            .sort((a, b) => a.connection.name.localeCompare(b.connection.name, undefined, { numeric: true }))
        : [],
    [connections, papers, bills, readings],
  );

  if (!bills || summaries.length === 0) return null;

  const utilityOf = (id: string) => utilities.find((u) => u.id === id);
  const houseName = (id: string) => properties.find((p) => p.id === id)?.name ?? "Removed house";
  const flagged = summaries.filter((s) => s.latest && (s.latest.level === "high" || (s.latest.margin ?? 0) < 0)).length;
  const margin = summaries.reduce((sum, s) => sum + s.margin, 0);
  const lost = summaries.reduce((sum, s) => sum + s.lossCost, 0);

  const exportCsv = () =>
    saveCsv("reconciliation", [
      ["Main meter", "Utility", "Period start", "Period end", "Main units", "Sub-meter units", "Unaccounted units", "Unaccounted %", "Cost of unaccounted", "Paid to utility company", "Billed to renters", "Margin", "Source"],
      ...summaries.flatMap((s) =>
        s.checks.map((c) => [
          s.connection.name,
          utilityOf(s.connection.utilityId)?.name ?? "",
          format(toDate(c.paper.periodStart) ?? new Date(0), "yyyy-MM-dd"),
          format(toDate(c.paper.periodEnd) ?? new Date(0), "yyyy-MM-dd"),
          c.paper.units,
          c.subUnits ?? "",
          c.lostUnits ?? "",
          c.lossPct ?? "",
          c.lossCost ?? "",
          c.paper.amount,
          c.bills ? c.billedAmount : "",
          c.margin ?? "",
          c.source,
        ]),
      ),
    ]);

  return (
    <section className={cn(card, "p-2")} aria-label="Reconciliation">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className={cn("flex min-w-0 items-center gap-1.5 rounded-lg text-left", focus)}
        >
          <ChevronRight className={cn("size-4 shrink-0 text-zinc-400 transition-transform", !collapsed && "rotate-90")} aria-hidden />
          <Scale className="size-3.5 shrink-0 text-zinc-500" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-black">Reconciliation</span>
            <span className="block truncate text-[11px] text-zinc-500">
              Main meter vs. sub-meters and what renters paid, last {plural(Math.min(6, Math.max(...summaries.map((s) => s.checks.length))), "paper")}
            </span>
          </span>
        </button>
        <div className="ml-auto flex items-center gap-3 text-[11px]">
          <span className="font-bold text-zinc-500">
            Margin <span className={cn("text-xs", tone(margin))}>{signed(margin)}</span>
          </span>
          <span className="font-bold text-zinc-500">
            Lost to line loss <span className="text-xs text-zinc-900">{peso(lost)}</span>
          </span>
          {flagged > 0 && (
            <span className="flex items-center gap-1 rounded-md bg-red-100 px-1.5 py-0.5 font-bold text-red-800">
              <TriangleAlert className="size-3" aria-hidden />
              {flagged} to check
            </span>
          )}
          <button
            type="button"
            onClick={exportCsv}
            aria-label="Export reconciliation as CSV"
            title="Export reconciliation as CSV"
            className={cn("flex size-7 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-50", focus)}
          >
            <Download className="size-3.5" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-1.5 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-2 py-1.5 font-bold">Main meter</th>
                <th className="hidden px-2 py-1.5 text-right font-bold md:table-cell">Main → sub-meters</th>
                <th className="px-2 py-1.5 text-right font-bold">Unaccounted</th>
                <th className="hidden px-2 py-1.5 text-right font-bold sm:table-cell">Cost / unit</th>
                <th className="px-2 py-1.5 text-right font-bold">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {summaries.map((s) => {
                const { connection, latest } = s;
                const utility = utilityOf(connection.utilityId);
                const expanded = open === connection.id;
                const color = colorOf(connection);
                const notes = expanded ? notesFor(s, utility, houseName) : [];
                return (
                  <Fragment key={connection.id}>
                    <tr className="hover:bg-zinc-50/70">
                      <td className="max-w-0 py-1.5 pr-2 sm:max-w-none">
                        <button
                          type="button"
                          onClick={() => setOpen(expanded ? null : connection.id)}
                          aria-expanded={expanded}
                          className={cn("flex w-full items-center gap-1.5 rounded-lg px-1 text-left", focus)}
                        >
                          <span className={cn("h-7 w-1 shrink-0 rounded-full", color.bar)} aria-hidden />
                          <ChevronRight
                            className={cn("size-4 shrink-0 text-zinc-400 transition-transform", expanded && "rotate-90")}
                            aria-hidden
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold">{connection.name}</span>
                            <span className="block truncate text-[11px] text-zinc-500">
                              {utility?.name} · {latest ? period(latest.paper) : "no paper"}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="hidden whitespace-nowrap px-2 text-right tabular-nums md:table-cell">
                        {latest ? (
                          <>
                            {quantity(latest.paper.units)} →{" "}
                            <span className="font-bold">{latest.subUnits === null ? "—" : quantity(latest.subUnits, utility?.unit)}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 text-right">
                        {latest && latest.lostUnits !== null ? (
                          <span className="flex items-center justify-end gap-1.5">
                            <span className="font-bold tabular-nums">
                              {quantity(latest.lostUnits, utility?.unit)} ({pct(latest.lossPct ?? 0)})
                            </span>
                            <span className={cn("rounded-md px-1.5 py-px text-[10px] font-bold", LEVELS[latest.level].chip)}>
                              {LEVELS[latest.level].label}
                            </span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">No readings</span>
                        )}
                        {latest?.lossCost ? (
                          <span className="block text-[11px] text-zinc-500">costs {peso(latest.lossCost)}</span>
                        ) : null}
                      </td>
                      <td className="hidden whitespace-nowrap px-2 text-right tabular-nums sm:table-cell">
                        {latest?.costPerUnit != null ? peso(latest.costPerUnit) : "—"}
                        {latest?.chargedRate != null && (
                          <span className="block text-[11px] text-zinc-500">charged {peso(latest.chargedRate)}</span>
                        )}
                      </td>
                      <td className={cn("whitespace-nowrap px-2 text-right font-black tabular-nums", tone(latest?.margin ?? null))}>
                        {latest?.margin == null ? (
                          <span className="text-xs font-medium text-zinc-400">Not billed yet</span>
                        ) : (
                          <>
                            {signed(latest.margin)}
                            {latest.marginPct !== null && (
                              <span className="block text-[11px] font-medium text-zinc-500">{pct(latest.marginPct)} of paper</span>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={5} className="pb-2">
                          <div className="space-y-2 rounded-xl bg-zinc-50 p-2">
                            {notes.length > 0 && (
                              <ul className="space-y-1">
                                {notes.map((note) => (
                                  <li key={note.text} className="flex items-start gap-1.5 px-1 text-[11px] text-zinc-700">
                                    <TriangleAlert
                                      className={cn("mt-px size-3 shrink-0", note.warn ? "text-amber-600" : "text-zinc-300")}
                                      aria-hidden
                                    />
                                    {note.text}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {latest && latest.source === "readings" && (
                              <p className="px-1 text-[11px] text-zinc-500">
                                <span className="font-bold">Latest paper by house: </span>
                                {latest.houses
                                  .map((h) => `${houseName(h.propertyId)} ${h.units === null ? "—" : quantity(h.units, utility?.unit)}`)
                                  .join(" · ")}
                              </p>
                            )}
                            <History checks={s.checks} utility={utility} />
                            <p className="px-1 text-[10px] text-zinc-400">
                              Unaccounted is normal up to {LOSS_WATCH}%, worth watching up to {LOSS_HIGH}%. Renters&apos; bills are matched to a paper by
                              their date, so the margin is approximate when a paper&apos;s period doesn&apos;t line up with your billing days.
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
