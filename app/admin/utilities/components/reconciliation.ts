import { differenceInCalendarDays, endOfDay, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { Connection, MainBill, MeterReading } from "@/models/connection";
import { toDate } from "../../components/dashboard-utils";
import { round } from "../../bills/components/bill-math";
import { newestFirst, paperRate, reconcile } from "./connections";

/** Up to this many percent of the main meter's units unseen by sub-meters is normal line loss */
export const LOSS_WATCH = 5;
/** Beyond this it is worth looking for a leak, a faulty meter or a tapped line */
export const LOSS_HIGH = 10;
/** Readings are taken on or near the paper's last day; this many days either side still counts */
const GRACE_DAYS = 7;

const time = (value: unknown) => toDate(value)?.getTime() ?? 0;

export type Level = "ok" | "watch" | "high" | "unknown";

export type HouseUse = {
  propertyId: string;
  /** Units used in the period, or null when it can't be worked out */
  units: number | null;
  problem?: "no-reading" | "no-start" | "went-down";
};

export type PaperCheck = {
  paper: MainBill;
  /** Where the sub-meter total came from: saved readings, else the renter bills' readings */
  source: "readings" | "bills" | "none";
  houses: HouseUse[];
  /** Every house on the meter has a usable figure, so the loss is not overstated */
  complete: boolean;

  /** Units on the sub-meters, and what the main meter saw that they did not */
  subUnits: number | null;
  lostUnits: number | null;
  /** Share of the main meter's units, negative when the sub-meters add up to more */
  lossPct: number | null;
  /** What the lost units cost at the paper's rate */
  lossCost: number | null;
  level: Level;

  /** Paid to the utility company per unit, all charges included */
  costPerUnit: number | null;
  /** Rate that would cover the paper if only the units on sub-meters can be charged */
  breakEvenRate: number | null;
  /** What renters' bills in the period charged per unit, on average */
  chargedRate: number | null;

  billedAmount: number;
  billedUnits: number;
  bills: number;
  /** Billed to renters minus paid to the utility company; null until some bills exist */
  margin: number | null;
  marginPct: number | null;
};

export type MeterSummary = {
  connection: Connection;
  checks: PaperCheck[];
  latest: PaperCheck | null;
  /** Totals over the checks that have the figure */
  margin: number;
  lossCost: number;
  /** How many of the checked papers have renter bills, so the margin is real */
  billedPapers: number;
  /** Latest loss against the average of the earlier ones, in percentage points */
  trend: number | null;
};

const levelOf = (lossPct: number | null, complete: boolean): Level => {
  if (lossPct === null || !complete) return "unknown";
  if (lossPct < -2 || lossPct > LOSS_HIGH) return "high";
  return lossPct > LOSS_WATCH ? "watch" : "ok";
};

/** The paper a reading belongs to: the one whose last day it falls closest to */
const ownerOf = (reading: MeterReading, papers: MainBill[]) => {
  const when = time(reading.date);
  const from = toDate(reading.periodFrom);
  let best: MainBill | null = null;
  let gap = Infinity;
  for (const paper of papers) {
    const end = toDate(paper.periodEnd);
    const start = toDate(paper.periodStart);
    if (!end) continue;
    // A reading for a period that begins after the paper ended is for the next one
    if (from && startOfDay(from) > endOfDay(end)) continue;
    if (start && when < startOfDay(start).getTime()) continue;
    const away = Math.abs(differenceInCalendarDays(new Date(when), end));
    if (away <= GRACE_DAYS && away < gap) {
      best = paper;
      gap = away;
    }
  }
  return best;
};

/** The reading's own starting value, else what the same meter showed last time */
const startOf = (reading: MeterReading, earlier: MeterReading[]) => {
  if (reading.previousValue != null) return reading.previousValue;
  const when = time(reading.date);
  return earlier
    .filter((r) => time(r.date) < when)
    .sort((a, b) => time(b.date) - time(a.date))[0]?.value;
};

/** How much each house on the meter used in the paper's period, from saved readings */
const houseUse = (connection: Connection, paper: MainBill, papers: MainBill[], readings: MeterReading[]) =>
  (connection.propertyIds ?? []).map((propertyId): HouseUse => {
    const own = readings.filter((r) => r.propertyId === propertyId && r.utilityId === connection.utilityId);
    const mine = own
      .filter((r) => ownerOf(r, papers)?.id === paper.id)
      .sort((a, b) => time(b.date) - time(a.date))[0];
    if (!mine) return { propertyId, units: null, problem: "no-reading" };
    const start = startOf(mine, own);
    if (start === undefined) return { propertyId, units: null, problem: "no-start" };
    const used = mine.value - start;
    return used < 0 ? { propertyId, units: null, problem: "went-down" } : { propertyId, units: round(used) };
  });

/**
 * Compares what the main meter's paper says with what the houses were billed
 * and what their sub-meters recorded.
 */
export const checkPaper = (
  connection: Connection,
  paper: MainBill,
  papers: MainBill[],
  bills: Bill[],
  readings: MeterReading[],
): PaperCheck => {
  const billed = reconcile(connection, paper, bills);
  const houses = houseUse(connection, paper, papers, readings);
  const found = houses.filter((h) => h.units !== null);

  let source: PaperCheck["source"] = "none";
  let subUnits: number | null = null;
  let complete = false;

  if (found.length > 0) {
    source = "readings";
    subUnits = round(found.reduce((sum, h) => sum + (h.units ?? 0), 0));
    complete = found.length === houses.length;
  } else if (billed.bills > 0) {
    // No saved readings: the readings written on renters' bills are the next best thing
    source = "bills";
    subUnits = billed.billedUnits;
    complete = true;
  }

  const lostUnits = subUnits === null ? null : round(paper.units - subUnits);
  const lossPct = lostUnits === null || paper.units <= 0 ? null : round((lostUnits / paper.units) * 100);
  const costPerUnit = paperRate(paper);
  const margin = billed.bills > 0 ? round(billed.billedAmount - paper.amount) : null;

  return {
    paper,
    source,
    houses,
    complete,
    subUnits,
    lostUnits,
    lossPct,
    lossCost: lostUnits === null || costPerUnit === null ? null : round(lostUnits * costPerUnit),
    level: levelOf(lossPct, complete),
    costPerUnit,
    breakEvenRate: subUnits && subUnits > 0 ? round(paper.amount / subUnits) : null,
    chargedRate: billed.billedUnits > 0 ? round(billed.billedAmount / billed.billedUnits) : null,
    billedAmount: billed.billedAmount,
    billedUnits: billed.billedUnits,
    bills: billed.bills,
    margin,
    marginPct: margin === null || paper.amount <= 0 ? null : round((margin / paper.amount) * 100),
  };
};

/** The latest few papers of one main meter, checked, newest first */
export const summarize = (
  connection: Connection,
  allPapers: MainBill[],
  bills: Bill[],
  readings: MeterReading[],
  count = 6,
): MeterSummary => {
  const papers = newestFirst(allPapers.filter((p) => p.connectionId === connection.id));
  const checks = papers.slice(0, count).map((p) => checkPaper(connection, p, papers, bills, readings));
  const measured = checks.filter((c) => c.lossPct !== null);
  const earlier = measured.slice(1);

  return {
    connection,
    checks,
    latest: checks[0] ?? null,
    margin: round(checks.reduce((sum, c) => sum + (c.margin ?? 0), 0)),
    lossCost: round(checks.reduce((sum, c) => sum + (c.lossCost ?? 0), 0)),
    billedPapers: checks.filter((c) => c.margin !== null).length,
    trend:
      measured[0] && earlier.length
        ? round((measured[0].lossPct ?? 0) - earlier.reduce((sum, c) => sum + (c.lossPct ?? 0), 0) / earlier.length)
        : null,
  };
};
