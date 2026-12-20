import { Bill, BillUtility } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { inPeriod, statusOf, toDate } from "../../components/dashboard-utils";

/** A renter's most recent reading for one utility */
export type Reading = BillUtility & {
  renterId: string;
  renter: string;
  unitName?: string;
  date: Date | null;
  used: number;
};

export type Usage = {
  /** Charges, consumption and money within the chosen period */
  bills: number;
  used: number;
  amount: number;
  /** These two look at every bill, whatever the period */
  lastBilled: Date | null;
  readings: Reading[];
};

export const noUsage = (): Usage => ({ bills: 0, used: 0, amount: 0, lastBilled: null, readings: [] });

export function usageByUtility(bills: Bill[], period: string) {
  const usage = new Map<string, Usage>();
  const newestFirst = bills
    .filter((bill) => statusOf(bill) !== BillStatus.CANCELLED)
    .map((bill) => ({ bill, date: toDate(bill.month) }))
    .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));

  for (const { bill, date } of newestFirst) {
    for (const item of bill.utilities ?? []) {
      const entry = usage.get(item.utilityId) ?? noUsage();
      usage.set(item.utilityId, entry);

      const used = Math.max(0, (Number(item.curr) || 0) - (Number(item.prev) || 0));
      const total = Number(item.total) || 0;
      const charged = total > 0 || used > 0;

      if (Number(item.curr) > 0 && !entry.readings.some((r) => r.renterId === bill.renterId)) {
        entry.readings.push({
          ...item,
          used,
          date,
          renterId: bill.renterId,
          renter: bill.renter?.name ?? "Unknown renter",
          unitName: bill.renter?.property?.name,
        });
      }
      if (!charged) continue;
      entry.lastBilled ??= date;
      if (inPeriod(date, period)) {
        entry.bills += 1;
        entry.used += used;
        entry.amount += total;
      }
    }
  }
  return usage;
}
