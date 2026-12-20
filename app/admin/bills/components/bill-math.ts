import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { statusOf, toDate } from "../../components/dashboard-utils";

export const round = (amount: number) => Math.round(amount * 100) / 100;

type Meter = { prev?: number | null; curr?: number | null; rate?: number | null; total?: number };

/** A blank current reading means the meter wasn't read, so nothing is charged */
export const lineTotal = ({ prev, curr, rate, total }: Meter) => {
  // A charge recorded without any readings stays as it is
  if (prev == null && curr == null) return total || 0;
  if (!curr) return 0;
  return round(Math.max(0, curr - (prev || 0)) * (rate || 0));
};

/**
 * The last reading actually entered for this renter's utility. Cancelled bills
 * and bills where the reading was left blank are passed over, so that the next
 * bill doesn't charge from zero.
 */
export const lastReading = (
  bills: Bill[],
  renterId: string,
  utilityId: string,
  { before, excludeId }: { before?: Date; excludeId?: string } = {},
) => {
  let latest: { time: number; value: number } | null = null;
  for (const bill of bills) {
    if (bill.renterId !== renterId || bill.id === excludeId) continue;
    if (statusOf(bill) === BillStatus.CANCELLED) continue;
    const time = toDate(bill.month)?.getTime() ?? 0;
    if (before && time > before.getTime()) continue;
    const value = Number(bill.utilities?.find((u) => u.utilityId === utilityId)?.curr) || 0;
    if (value > 0 && (!latest || time > latest.time)) latest = { time, value };
  }
  return latest?.value ?? 0;
};
