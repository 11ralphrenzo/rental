import { addMonths, differenceInCalendarDays, format, startOfDay } from "date-fns";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { Property } from "@/models/property";
import { BillStatus } from "@/lib/enum";
import {
  billingDate,
  isUnpaid,
  monthKey,
  statusOf,
  sumTotals,
  toDate,
} from "../../components/dashboard-utils";

/** A renter with everything the list needs to know about them */
export type RenterRow = {
  renter: Renter;
  unit?: Property;
  active: boolean;
  /** These are null while bills are loading, or if they couldn't be loaded */
  balance: number | null;
  billCount: number | null;
  billedThisMonth: boolean | null;
  nextBilling: Date | null;
  start: Date | null;
  end: Date | null;
  /** Set for an active renter whose lease is over, or nearly */
  lease: { text: string; over: boolean } | null;
};

const LEASE_WARNING_DAYS = 60;

export function describeRenter(
  renter: Renter,
  properties: Property[] | null,
  bills: Bill[] | null,
): RenterRow {
  const today = startOfDay(new Date());
  const active = renter.active !== false;
  const start = toDate(renter.start_date);
  const end = toDate(renter.end_date);
  const own = bills?.filter((b) => b.renterId === renter.id);

  let nextBilling: Date | null = null;
  if (active && renter.billing_day) {
    nextBilling = billingDate(today, renter.billing_day);
    if (nextBilling < today) nextBilling = billingDate(addMonths(today, 1), renter.billing_day);
  }

  let lease: RenterRow["lease"] = null;
  if (active && end) {
    const days = differenceInCalendarDays(end, today);
    if (days < 0) lease = { text: `Lease ended ${format(end, "MMM d, yyyy")}`, over: true };
    else if (days <= LEASE_WARNING_DAYS)
      lease = { text: days === 0 ? "Lease ends today" : `Lease ends in ${days} day${days === 1 ? "" : "s"}`, over: false };
  }

  return {
    renter,
    unit: properties ? properties.find((p) => p.id === renter.propertyId) : renter.property,
    active,
    balance: own ? sumTotals(own.filter(isUnpaid)) : null,
    billCount: own ? own.length : null,
    billedThisMonth: own
      ? own.some((b) => {
          const date = toDate(b.month);
          return statusOf(b) !== BillStatus.CANCELLED && !!date && monthKey(date) === monthKey(today);
        })
      : null,
    nextBilling,
    start,
    end,
    lease,
  };
}
