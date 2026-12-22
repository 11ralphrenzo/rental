import { endOfDay, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { MeterReading } from "@/models/connection";
import { BillStatus } from "@/lib/enum";
import { statusOf, toDate, unitIdOf } from "../../components/dashboard-utils";

export type Known = { value: number; date: Date; from: "reading" | "bill" };

const time = (value: unknown) => toDate(value)?.getTime() ?? 0;

/** Readings of one house and utility, newest first */
export const readingsOf = (readings: MeterReading[], propertyId: string, utilityId: string) =>
  readings
    .filter((r) => r.propertyId === propertyId && r.utilityId === utilityId)
    .sort((a, b) => time(b.date) - time(a.date));

/** The newest reading taken so far (not one dated in the future) */
export const latestReading = (readings: MeterReading[], propertyId: string, utilityId: string) =>
  readingsOf(readings, propertyId, utilityId).find((r) => time(r.date) <= endOfDay(new Date()).getTime()) ?? null;

/**
 * What the meter showed last before `date`: a saved reading on an earlier day,
 * or the current reading of a bill for that house, whichever is newer.
 */
export const previousKnown = (
  bills: Bill[],
  readings: MeterReading[],
  propertyId: string,
  utilityId: string,
  date: Date,
): Known | null => {
  const day = startOfDay(date).getTime();
  const end = endOfDay(date).getTime();
  const found: Known[] = [];

  for (const r of readings) {
    const when = time(r.date);
    if (r.propertyId === propertyId && r.utilityId === utilityId && when < day) {
      found.push({ value: r.value, date: new Date(when), from: "reading" });
    }
  }
  for (const bill of bills) {
    const when = time(bill.month);
    if (statusOf(bill) === BillStatus.CANCELLED || unitIdOf(bill) !== propertyId || when > end) continue;
    const curr = Number(bill.utilities?.find((u) => u.utilityId === utilityId)?.curr) || 0;
    if (curr > 0) found.push({ value: curr, date: new Date(when), from: "bill" });
  }

  return found.sort((a, b) => b.date.getTime() - a.date.getTime() || b.value - a.value)[0] ?? null;
};
