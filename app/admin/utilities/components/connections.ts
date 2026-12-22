import { addMonths, differenceInCalendarDays, endOfDay, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { Connection, MainBill } from "@/models/connection";
import { BillStatus } from "@/lib/enum";
import { statusOf, toDate } from "../../components/dashboard-utils";
import { round } from "../../bills/components/bill-math";

const time = (value: unknown) => toDate(value)?.getTime() ?? 0;

/** Newest period first */
export const newestFirst = (papers: MainBill[]) =>
  [...papers].sort((a, b) => time(b.periodEnd) - time(a.periodEnd));

/** What one unit cost on that paper, all charges included */
export const paperRate = (paper: Pick<MainBill, "units" | "amount">) =>
  paper.units > 0 ? round(paper.amount / paper.units) : null;

/** The rate from the most recent paper that has units on it */
export const currentRate = (connectionId: string, papers: MainBill[]) => {
  for (const paper of newestFirst(papers.filter((p) => p.connectionId === connectionId))) {
    const rate = paperRate(paper);
    if (rate !== null) return rate;
  }
  return null;
};

/** The rate new bills should use for this house and utility, if a main meter knows it */
export const rateFor = (
  connections: Connection[],
  papers: MainBill[],
  utilityId: string,
  propertyId?: string,
) => {
  if (!propertyId) return null;
  const meter = connections.find((c) => c.utilityId === utilityId && c.propertyIds?.includes(propertyId));
  return meter ? currentRate(meter.id, papers) : null;
};

/** The period after the latest paper ends about a month later */
export const nextPeriodEnd = (papers: MainBill[]) => {
  const last = newestFirst(papers)[0];
  const end = last && toDate(last.periodEnd);
  return end ? addMonths(end, 1) : null;
};

/** Next period's start, to fill in when typing the following paper */
export const nextPeriodStart = (papers: MainBill[]) => {
  const end = toDate(newestFirst(papers)[0]?.periodEnd);
  return end ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1) : null;
};

export type Reconciliation = {
  /** Sub-meter usage and charges on renter bills dated within the period */
  billedUnits: number;
  billedAmount: number;
  bills: number;
  /** Main meter units not seen on any sub-meter, and what that cost */
  lostUnits: number;
  shortfall: number;
};

/**
 * Renters pay by their own period, so this is an approximation: it adds up the
 * bills dated inside the paper's period for the houses on that meter.
 */
export const reconcile = (connection: Connection, paper: MainBill, bills: Bill[]): Reconciliation => {
  const start = startOfDay(toDate(paper.periodStart) ?? new Date(0)).getTime();
  const end = endOfDay(toDate(paper.periodEnd) ?? new Date(0)).getTime();
  const houses = new Set(connection.propertyIds);
  let billedUnits = 0;
  let billedAmount = 0;
  let count = 0;

  for (const bill of bills) {
    if (statusOf(bill) === BillStatus.CANCELLED) continue;
    const house = bill.renter?.property?.id ?? bill.renter?.propertyId;
    const date = time(bill.month);
    if (!house || !houses.has(house) || date < start || date > end) continue;

    const line = bill.utilities?.find((u) => u.utilityId === connection.utilityId);
    if (!line) continue;
    const used = Math.max(0, (Number(line.curr) || 0) - (Number(line.prev) || 0));
    if (!used && !line.total) continue;
    billedUnits += used;
    billedAmount += Number(line.total) || 0;
    count += 1;
  }

  return {
    billedUnits: round(billedUnits),
    billedAmount: round(billedAmount),
    bills: count,
    lostUnits: round(paper.units - billedUnits),
    shortfall: round(paper.amount - billedAmount),
  };
};

export type Reading = {
  connection: Connection;
  /** The period's last day, when the sub-meters are read */
  date: Date;
  /** The period being read */
  from: Date;
  /** Days until the reading date; below zero means it has passed */
  days: number;
  done: boolean;
};

/**
 * When a main meter's sub-meters are next read: on the last day of the period
 * after its latest paper, which runs a month from where that paper ended.
 */
export const nextReading = (connection: Connection, papers: MainBill[], today = new Date()): Reading | null => {
  const list = papers.filter((p) => p.connectionId === connection.id);
  const date = nextPeriodEnd(list);
  const from = nextPeriodStart(list);
  if (!date || !from) return null;
  const read = toDate(connection.readFor);
  return {
    connection,
    date,
    from,
    days: differenceInCalendarDays(date, today),
    done: !!read && startOfDay(read) >= startOfDay(date),
  };
};

/** Readings still to take that are due within `withinDays` (or already late) */
export const readingsDue = (connections: Connection[], papers: MainBill[], withinDays = 7) =>
  connections
    .map((c) => nextReading(c, papers))
    .filter((r): r is Reading => !!r && !r.done && r.days <= withinDays)
    .sort((a, b) => a.days - b.days);

/** Totals for the page's tiles */
export const meterStats = (
  connections: Connection[],
  papers: MainBill[],
  houses: { id: string }[],
  today = startOfDay(new Date()),
) => {
  const unpaid = papers.filter((p) => !p.paid);
  const overdue = unpaid.filter((p) => {
    const due = toDate(p.dueDate);
    return !!due && due < today;
  });
  const linked = new Set(connections.flatMap((c) => c.propertyIds ?? []));
  return {
    unpaidCount: unpaid.length,
    unpaidTotal: unpaid.reduce((sum, p) => sum + (p.amount || 0), 0),
    overdueCount: overdue.length,
    toRead: readingsDue(connections, papers),
    unlinked: houses.filter((h) => !linked.has(h.id)).length,
  };
};
