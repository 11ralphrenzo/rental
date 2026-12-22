import { differenceInCalendarDays, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { Property } from "@/models/property";
import { Utility } from "@/models/utility";
import { BillStatus } from "@/lib/enum";
import { peso, statusOf, toDate, unitIdOf } from "./dashboard-utils";
import { readingsDue } from "../utilities/components/connections";
import { summarize } from "../utilities/components/reconciliation";

export type Severity = "high" | "medium" | "low";

export type Alert = {
  /** Stays the same while the problem stays the same, so a dismissal sticks */
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  /** Houses it concerns, so the dashboard's unit filter applies */
  propertyIds: string[];
  href: string;
};

/** A reading this many times the usual (the median of the last few) is a spike */
const SPIKE = 1.5;
const BIG_SPIKE = 2;
/** ...and this fraction of the usual or less is a drop */
const DROP = 0.4;
/** Usual use is judged from this many earlier periods, and needs at least this many */
const HISTORY = 6;
const MIN_HISTORY = 2;
/** A main meter paper due within this many days is worth a nudge */
const PAPER_DUE_DAYS = 3;
/** Matches how far a gap between readings can be before it is called a gap */
const GAP = 0.01;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const time = (value: unknown) => toDate(value)?.getTime() ?? 0;
const num = (value: number) => Math.round(value * 100) / 100;

/** One period of one meter: what it showed at the start and the end */
type Step = { date: number; from: number | null; to: number; id: string };

type Finding = { kind: "down" | "spike" | "drop" | "none"; usage: number; usual?: number };

/** Judges the newest step against the few before it */
function judge(steps: Step[]): Finding | null {
  const latest = steps.at(-1);
  if (!latest || latest.from === null) return null;
  const usage = latest.to - latest.from;
  if (usage < 0) return { kind: "down", usage };

  const earlier = steps
    .slice(0, -1)
    .slice(-HISTORY)
    .map((s) => (s.from === null ? null : s.to - s.from))
    .filter((u): u is number => u !== null && u >= 0);
  if (earlier.length < MIN_HISTORY) return null;

  const usual = median(earlier);
  if (usual <= 0) return null;
  if (usage === 0) return { kind: "none", usage, usual };
  if (usage >= usual * SPIKE) return { kind: "spike", usage, usual };
  if (usage <= usual * DROP) return { kind: "drop", usage, usual };
  return null;
}

export type AlertData = {
  bills: Bill[];
  connections: Connection[];
  papers: MainBill[];
  readings: MeterReading[];
  properties: Property[];
  utilities: Utility[];
};

const rank: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

/** Everything in the data that looks wrong or needs doing soon, worst first */
export function buildAlerts(
  { bills, connections, papers, readings, properties, utilities }: AlertData,
  today = startOfDay(new Date()),
): Alert[] {
  const alerts: Alert[] = [];
  const house = (id: string) => properties.find((p) => p.id === id);
  const utility = (id: string) => utilities.find((u) => u.id === id);
  const away = (id: string) => house(id)?.status === "Available";
  const href = "/admin/utilities";
  const endOfToday = today.getTime() + 86_400_000 - 1;

  // --- Usage that looks wrong -------------------------------------------------
  const describe = (found: Finding, propertyId: string, utilityId: string, source: string, stamp: string) => {
    const name = house(propertyId)?.name ?? "A house";
    const u = utility(utilityId);
    const unit = u?.unit ? ` ${u.unit}` : "";
    const what = u?.name ?? "Utility";
    const base = { propertyIds: [propertyId], href };
    const usual = found.usual !== undefined ? num(found.usual) : 0;

    if (found.kind === "down") {
      alerts.push({
        ...base,
        id: `down:${propertyId}:${utilityId}:${stamp}`,
        severity: "high",
        title: `${name}: ${what} reading went down`,
        detail: `The newest ${source} is ${num(-found.usage)}${unit} lower than the one before. It is probably a typo, or the meter was replaced or rolled over.`,
      });
    } else if (found.kind === "spike") {
      alerts.push({
        ...base,
        id: `spike:${propertyId}:${utilityId}:${stamp}`,
        severity: found.usage >= usual * BIG_SPIKE ? "high" : "medium",
        title: `${name}: ${what} use is ${num(found.usage / usual)}× the usual`,
        detail: `${num(found.usage)}${unit} this period against about ${usual}${unit} normally. Check for a leak or a wrong reading.`,
      });
    } else if (found.kind === "none") {
      if (away(propertyId)) return;
      alerts.push({
        ...base,
        id: `none:${propertyId}:${utilityId}:${stamp}`,
        severity: "medium",
        title: `${name}: no ${what.toLowerCase()} use`,
        detail: `The meter did not move this period, but it usually uses about ${usual}${unit}. It may be stuck, or the reading was copied from the last one.`,
      });
    } else if (found.kind === "drop") {
      if (away(propertyId)) return;
      alerts.push({
        ...base,
        id: `drop:${propertyId}:${utilityId}:${stamp}`,
        severity: "low",
        title: `${name}: ${what} use dropped`,
        detail: `${num(found.usage)}${unit} against about ${usual}${unit} normally. The house may have been empty, or the meter is faulty.`,
      });
    }
  };

  // Saved sub-meter readings, one series per house and utility
  const series = new Map<string, MeterReading[]>();
  for (const r of readings) {
    const key = `${r.propertyId}|${r.utilityId}`;
    series.set(key, [...(series.get(key) ?? []), r]);
  }
  const covered = new Set(series.keys());

  for (const [key, list] of series) {
    const [propertyId, utilityId] = key.split("|");
    // Readings dated in the future haven't been taken yet
    const sorted = list.filter((r) => time(r.date) <= endOfToday).sort((a, b) => time(a.date) - time(b.date));
    const steps: Step[] = sorted.map((r, i) => ({
      date: time(r.date),
      from: r.previousValue ?? sorted[i - 1]?.value ?? null,
      to: r.value,
      id: r.id,
    }));

    const latest = steps.at(-1);
    if (!latest) continue;

    const found = judge(steps);
    if (found) describe(found, propertyId, utilityId, "reading", String(latest.date));

    // A reading that starts somewhere other than where the last one ended
    const before = sorted.at(-2);
    const last = sorted.at(-1);
    if (before && last && last.previousValue != null && Math.abs(before.value - last.previousValue) > GAP) {
      const name = house(propertyId)?.name ?? "A house";
      alerts.push({
        id: `gap:${propertyId}:${utilityId}:${latest.date}`,
        severity: "medium",
        title: `${name}: ${utility(utilityId)?.name ?? "meter"} readings don't join up`,
        detail: `The last reading ended at ${before.value}, but the newest one starts from ${last.previousValue}. Units may be missing, unless the meter was replaced.`,
        propertyIds: [propertyId],
        href,
      });
    }
  }

  // Houses that only have renters' bills: the readings written on the bills
  const byBill = new Map<string, Bill[]>();
  for (const bill of bills) {
    if (statusOf(bill) === BillStatus.CANCELLED) continue;
    const propertyId = unitIdOf(bill);
    if (!propertyId) continue;
    for (const line of bill.utilities ?? []) {
      if ((Number(line.curr) || 0) <= 0) continue;
      const key = `${propertyId}|${line.utilityId}`;
      if (covered.has(key)) continue;
      byBill.set(key, [...(byBill.get(key) ?? []), bill]);
    }
  }
  for (const [key, list] of byBill) {
    const [propertyId, utilityId] = key.split("|");
    const sorted = list.filter((b) => time(b.month) <= endOfToday).sort((a, b) => time(a.month) - time(b.month));
    const steps: Step[] = sorted.map((b) => {
      const line = b.utilities.find((u) => u.utilityId === utilityId)!;
      return { date: time(b.month), from: Number(line.prev) || 0, to: Number(line.curr) || 0, id: b.id };
    });
    const latest = steps.at(-1);
    if (!latest) continue;
    const found = judge(steps);
    if (found) describe(found, propertyId, utilityId, "bill reading", String(latest.date));
  }

  // --- Main meters ----------------------------------------------------------
  for (const { connection, days } of readingsDue(connections, papers, 0).filter((r) => r.days < 0)) {
    alerts.push({
      // Changes each week it stays late, so a dismissal doesn't hide it for good
      id: `late:${connection.id}:${Math.floor(-days / 7)}`,
      severity: -days > 7 ? "high" : "medium",
      title: `${connection.name}: sub-meter readings are late`,
      detail: `They were due ${-days} day${days === -1 ? "" : "s"} ago, so this period's bills can't be worked out yet.`,
      propertyIds: connection.propertyIds ?? [],
      href,
    });
  }

  for (const paper of papers) {
    const due = toDate(paper.dueDate);
    if (paper.paid || !due) continue;
    const days = differenceInCalendarDays(due, today);
    if (days > PAPER_DUE_DAYS) continue;
    const meter = connections.find((c) => c.id === paper.connectionId);
    const name = meter?.name ?? "A main meter";
    alerts.push({
      id: `paper:${paper.id}:${days < 0 ? "late" : "due"}`,
      severity: days < 0 ? "high" : "medium",
      title: `${name}: ${peso(paper.amount)} ${days < 0 ? "is overdue" : days === 0 ? "is due today" : `is due in ${days} day${days === 1 ? "" : "s"}`}`,
      detail: days < 0 ? `It was due ${-days} day${days === -1 ? "" : "s"} ago. Late payment can mean a surcharge or a disconnection.` : "Pay the utility company's bill before the due date.",
      propertyIds: meter?.propertyIds ?? [],
      href,
    });
  }

  // --- Money lost between the main meter and the renters ---------------------
  for (const connection of connections) {
    if (!papers.some((p) => p.connectionId === connection.id)) continue;
    const s = summarize(connection, papers, bills, readings);
    const latest = s.latest;
    if (!latest) continue;
    const unit = utility(connection.utilityId)?.unit ?? "units";

    if (latest.level === "high" && latest.lostUnits !== null) {
      const worse = latest.lossPct! < -2 || (s.trend ?? 0) >= 2;
      alerts.push({
        id: `loss:${connection.id}:${latest.paper.id}`,
        severity: worse ? "high" : "medium",
        title: `${connection.name}: ${Math.abs(latest.lossPct!)}% ${latest.lossPct! < 0 ? "more on sub-meters than the main meter" : "not reaching any sub-meter"}`,
        detail:
          latest.lossPct! < 0
            ? "A reading is probably mistyped, or the paper has the wrong units."
            : `${num(latest.lostUnits)} ${unit}${latest.lossCost ? `, about ${peso(latest.lossCost)},` : ""} went missing${s.trend && s.trend >= 2 ? " and the loss is growing" : ""}. Look for a leak or a faulty sub-meter.`,
        propertyIds: connection.propertyIds ?? [],
        href,
      });
    }
    if (latest.margin !== null && latest.margin < -1) {
      alerts.push({
        id: `margin:${connection.id}:${latest.paper.id}`,
        severity: "medium",
        title: `${connection.name}: renters were billed ${peso(-latest.margin)} less than you paid`,
        detail: "The bills for this paper don't cover its cost. Check the rate you charge, or whether some houses haven't been billed yet.",
        propertyIds: connection.propertyIds ?? [],
        href,
      });
    }
  }

  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title));
}
