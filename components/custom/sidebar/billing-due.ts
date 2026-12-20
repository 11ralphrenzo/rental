import { addMonths, differenceInCalendarDays, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { BillStatus } from "@/lib/enum";
import {
  billingDate,
  monthKey,
  statusOf,
  toDate,
} from "@/app/admin/components/dashboard-utils";

/** `days` is how long until the billing day; below zero means it has passed */
export type Due = { renter: Renter; date: Date; days: number };

/**
 * Renters who still need a bill: this month's billing day has passed without
 * one, or the next billing day is close and isn't covered yet.
 */
export function billingDue(renters: Renter[], bills: Bill[], withinDays = 14): Due[] {
  const today = startOfDay(new Date());

  const billed = (renterId: string, month: Date) =>
    bills.some((bill) => {
      const date = toDate(bill.month);
      return (
        bill.renterId === renterId &&
        statusOf(bill) !== BillStatus.CANCELLED &&
        !!date &&
        monthKey(date) === monthKey(month)
      );
    });

  const due: Due[] = [];
  for (const renter of renters) {
    if (renter.active === false || !renter.billing_day) continue;
    const start = toDate(renter.start_date);
    // The first billing day still without a bill: this month's, or next month's
    const date = [today, addMonths(today, 1)]
      .map((month) => billingDate(month, renter.billing_day!))
      .find((day) => !billed(renter.id, day) && !(start && day < startOfDay(start)));
    if (!date) continue;

    const days = differenceInCalendarDays(date, today);
    if (days <= withinDays) due.push({ renter, date, days });
  }
  return due.sort((a, b) => a.days - b.days);
}
