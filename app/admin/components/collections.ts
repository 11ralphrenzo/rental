import { differenceInCalendarDays, format, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { isUnpaid, peso, statusOf, toDate, unitIdOf } from "./dashboard-utils";

/**
 * Bills have no due date of their own, so a bill's age is counted from its date
 * (the renter's billing day), and a payment within this many days is on time.
 */
export const ON_TIME_DAYS = 3;
/** Fewer settled-or-late bills than this and a renter's habit is not judged */
const MIN_HISTORY = 3;
/** Only the most recent bills say how a renter pays now */
const RECENT_BILLS = 6;

export const BUCKETS = [
  { key: "upcoming", label: "Not yet dated", test: (age: number) => age < 0, bar: "bg-zinc-300" },
  { key: "fresh", label: "Up to 15 days", test: (age: number) => age <= 15, bar: "bg-emerald-500" },
  { key: "aging", label: "16–30 days", test: (age: number) => age <= 30, bar: "bg-amber-400" },
  { key: "late", label: "31–60 days", test: (age: number) => age <= 60, bar: "bg-orange-500" },
  { key: "stale", label: "Over 60 days", test: (age: number) => age > 60, bar: "bg-red-600" },
] as const;

export type BucketKey = (typeof BUCKETS)[number]["key"];

export const ageOf = (bill: Bill, today = startOfDay(new Date())) => {
  const date = toDate(bill.month);
  return date ? differenceInCalendarDays(today, date) : 0;
};

export const bucketOf = (age: number): BucketKey => (BUCKETS.find((b) => b.test(age)) ?? BUCKETS[1]).key;

export type Habit = {
  kind: "reliable" | "sometimes" | "often" | "unknown";
  label: string;
  /** Out of the bills that have a result so far */
  onTime: number;
  late: number;
  /** Average days from bill date to payment, over paid bills that recorded one */
  avgDays: number | null;
};

export const HABITS: Record<Habit["kind"], { label: string; chip: string }> = {
  reliable: { label: "Pays on time", chip: "bg-emerald-100 text-emerald-800" },
  sometimes: { label: "Sometimes late", chip: "bg-amber-100 text-amber-800" },
  often: { label: "Often late", chip: "bg-red-100 text-red-800" },
  unknown: { label: "Not enough history", chip: "bg-zinc-100 text-zinc-600" },
};

/** How a renter has paid lately: bills paid on time or late, and unpaid ones that are already late */
export const habitOf = (all: Bill[], today = startOfDay(new Date())): Habit => {
  const recent = all
    .filter((b) => statusOf(b) !== BillStatus.CANCELLED && toDate(b.month) && ageOf(b, today) >= 0)
    .sort((a, b) => (toDate(b.month)?.getTime() ?? 0) - (toDate(a.month)?.getTime() ?? 0))
    .slice(0, RECENT_BILLS);

  let onTime = 0;
  let late = 0;
  const days: number[] = [];
  for (const bill of recent) {
    if (isUnpaid(bill)) {
      if (ageOf(bill, today) > ON_TIME_DAYS) late += 1;
      continue;
    }
    const paid = toDate(bill.paidAt);
    const issued = toDate(bill.month);
    // Bills paid before payments were recorded have no day to judge by
    if (!paid || !issued) continue;
    const took = Math.max(0, differenceInCalendarDays(paid, issued));
    days.push(took);
    if (took <= ON_TIME_DAYS) onTime += 1;
    else late += 1;
  }

  const avgDays = days.length ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : null;
  const judged = onTime + late;
  const share = judged ? onTime / judged : 0;
  const kind: Habit["kind"] =
    judged < MIN_HISTORY ? "unknown" : share >= 0.8 ? "reliable" : share >= 0.5 ? "sometimes" : "often";
  return { kind, label: HABITS[kind].label, onTime, late, avgDays };
};

export type Debt = {
  id: string;
  name: string;
  /** Where it is, e.g. the unit name or the place */
  detail?: string;
  bills: Bill[];
  outstanding: number;
  oldest: number;
  /** Money in each age bucket */
  buckets: Record<BucketKey, number>;
  /** Only when grouped by renter */
  habit?: Habit;
};

export type Grouping = "renter" | "house" | "place";

const noBuckets = (): Record<BucketKey, number> => ({ upcoming: 0, fresh: 0, aging: 0, late: 0, stale: 0 });

export type Collections = {
  total: number;
  count: number;
  buckets: Record<BucketKey, { amount: number; count: number }>;
  /** Biggest first, then oldest */
  debts: Debt[];
};

/** Unpaid money by age, and who owes it, grouped by renter, house or place */
export function collections(bills: Bill[], grouping: Grouping, today = startOfDay(new Date())): Collections {
  const unpaid = bills.filter(isUnpaid);
  const buckets = Object.fromEntries(BUCKETS.map((b) => [b.key, { amount: 0, count: 0 }])) as Collections["buckets"];
  const groups = new Map<string, Debt>();

  for (const bill of unpaid) {
    const age = ageOf(bill, today);
    const key = bucketOf(age);
    const amount = bill.total || 0;
    buckets[key].amount += amount;
    buckets[key].count += 1;

    const property = bill.renter?.property;
    const [id, name, detail] =
      grouping === "renter"
        ? [bill.renterId, bill.renter?.name ?? "Unknown renter", property?.name]
        : grouping === "house"
          ? [unitIdOf(bill) ?? "none", property?.name ?? "No house", undefined]
          : [property?.group?.trim() || "none", property?.group?.trim() || "No place set", undefined];

    const debt =
      groups.get(id) ??
      ({ id, name, detail, bills: [], outstanding: 0, oldest: -Infinity, buckets: noBuckets() } as Debt);
    debt.bills.push(bill);
    debt.outstanding += amount;
    debt.oldest = Math.max(debt.oldest, age);
    debt.buckets[key] += amount;
    groups.set(id, debt);
  }

  const debts = [...groups.values()].sort((a, b) => b.outstanding - a.outstanding || b.oldest - a.oldest);
  if (grouping === "renter") {
    for (const debt of debts) debt.habit = habitOf(bills.filter((b) => b.renterId === debt.id), today);
  }

  return { total: unpaid.reduce((s, b) => s + (b.total || 0), 0), count: unpaid.length, buckets, debts };
}

/** A message the owner can paste into Messenger or Viber */
export function reminderText(debt: Debt) {
  const lines = [...debt.bills]
    .sort((a, b) => (toDate(a.month)?.getTime() ?? 0) - (toDate(b.month)?.getTime() ?? 0))
    .map((b) => {
      const date = toDate(b.month);
      return `• ${date ? format(date, "MMMM yyyy") : "Bill"}: ${peso(b.total || 0)}`;
    });
  return [
    `Hi ${debt.name.split(" ")[0]}, a friendly reminder that you have ${
      debt.bills.length === 1 ? "an unpaid bill" : `${debt.bills.length} unpaid bills`
    }:`,
    ...lines,
    `Total: ${peso(debt.outstanding)}`,
    "Please send your payment when you can. Thank you!",
  ].join("\n");
}
