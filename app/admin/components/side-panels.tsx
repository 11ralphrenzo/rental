"use client";

import Link from "next/link";
import {
  addMonths,
  differenceInCalendarDays,
  format,
  formatDistanceToNow,
  startOfDay,
  subMonths,
} from "date-fns";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { RenterRequest } from "@/models/request";
import { BillStatus } from "@/lib/enum";
import { cn } from "@/lib/utils";
import {
  billingDate,
  card,
  isPaid,
  isUnpaid,
  monthKey,
  peso,
  statusOf,
  sumTotals,
  toDate,
} from "./dashboard-utils";
import { Empty, PanelHeader, Placeholder } from "./shared";

const COLLECTED = "#10b981";
const UNPAID = "#f59e0b";

export function MonthlyChart({
  bills,
  failed,
  period,
  onPeriodChange,
}: {
  bills: Bill[] | null;
  failed: boolean;
  period: string;
  onPeriodChange: (period: string) => void;
}) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = subMonths(new Date(), 5 - i);
    const key = monthKey(date);
    const own =
      bills?.filter((b) => {
        const billed = toDate(b.month);
        return billed && monthKey(billed) === key;
      }) ?? [];
    return {
      key,
      date,
      collected: sumTotals(own.filter(isPaid)),
      unpaid: sumTotals(own.filter(isUnpaid)),
    };
  });
  const max = Math.max(1, ...months.map((m) => m.collected + m.unpaid));
  // Figures shown as text: the picked month, otherwise the current one
  const shown = months.find((m) => m.key === period) ?? months[5];

  return (
    <section className={cn(card, "p-3")}>
      <PanelHeader title="Last 6 months">
        <div className="flex gap-3 text-[11px] font-medium text-zinc-600">
          {[
            ["Collected", COLLECTED],
            ["Unpaid", UNPAID],
          ].map(([label, color]) => (
            <span key={label} className="flex items-center gap-1">
              <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
              {label}
            </span>
          ))}
        </div>
      </PanelHeader>

      {!bills ? (
        <Placeholder failed={failed} className="h-32" />
      ) : (
        <>
          <div className="flex items-end gap-1.5">
            {months.map((m) => {
              const label = `${format(m.date, "MMMM yyyy")}: ${peso(m.collected)} collected, ${peso(m.unpaid)} unpaid`;
              return (
                <button
                  key={m.key}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={period === m.key}
                  onClick={() => onPeriodChange(period === m.key ? "all" : m.key)}
                  className={cn(
                    "flex flex-1 flex-col items-center gap-1 rounded-lg px-1 pt-1 outline-none hover:bg-zinc-50 focus-visible:ring-[3px] focus-visible:ring-primary/50",
                    period === m.key && "bg-zinc-100 hover:bg-zinc-100",
                  )}
                >
                  <span className="flex h-20 w-full max-w-6 flex-col justify-end gap-0.5 border-b border-zinc-200">
                    {[
                      [m.unpaid, UNPAID],
                      [m.collected, COLLECTED],
                    ].map(
                      ([value, color]) =>
                        Number(value) > 0 && (
                          <span
                            key={color}
                            className="w-full rounded-t-[4px]"
                            style={{
                              height: `${(Number(value) / max) * 100}%`,
                              minHeight: 2,
                              backgroundColor: String(color),
                            }}
                          />
                        ),
                    )}
                  </span>
                  <span className="pb-1 text-[10px] font-bold text-zinc-500">
                    {format(m.date, "MMM")}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {format(shown.date, "MMM yyyy")}:{" "}
            <b className="text-zinc-900">{peso(shown.collected)}</b> collected ·{" "}
            <b className="text-zinc-900">{peso(shown.unpaid)}</b> unpaid
          </p>
        </>
      )}
    </section>
  );
}

export function UpcomingBilling({
  renters,
  bills,
  failed,
}: {
  renters: Renter[] | null;
  bills: Bill[] | null;
  failed: boolean;
}) {
  const today = startOfDay(new Date());
  const upcoming = (renters ?? [])
    .filter((r) => r.active !== false && typeof r.billing_day === "number")
    .map((renter) => {
      let date = billingDate(today, renter.billing_day!);
      if (date < today) date = billingDate(addMonths(today, 1), renter.billing_day!);
      return { renter, date, days: differenceInCalendarDays(date, today) };
    })
    .filter((item) => item.days <= 14)
    .sort((a, b) => a.days - b.days);

  const isBilled = (renterId: string, date: Date) =>
    bills?.some((bill) => {
      const billed = toDate(bill.month);
      return (
        bill.renterId === renterId &&
        statusOf(bill) !== BillStatus.CANCELLED &&
        billed &&
        monthKey(billed) === monthKey(date)
      );
    });

  return (
    <section className={cn(card, "p-3")}>
      <PanelHeader title="Due for billing, next 14 days" />
      {!renters || !bills ? (
        <Placeholder failed={failed} className="h-20" />
      ) : upcoming.length === 0 ? (
        <Empty>Nothing to bill in the next 14 days.</Empty>
      ) : (
        <ul className="max-h-48 divide-y divide-zinc-100 overflow-y-auto">
          {upcoming.map(({ renter, date, days }) => {
            const billed = isBilled(renter.id, date);
            return (
              <li key={renter.id} className="flex items-center gap-2 py-1.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{renter.name}</p>
                  <p className="truncate text-[11px] text-zinc-500">
                    {format(date, "MMM d")} ·{" "}
                    <span className={cn(days <= 3 && !billed && "font-bold text-red-600")}>
                      {days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}
                    </span>
                  </p>
                </div>
                {billed ? (
                  <span className="text-[11px] font-bold text-emerald-700">Billed</span>
                ) : (
                  <Link
                    href={`/admin/bills?action=new&renterId=${renter.id}`}
                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-zinc-700"
                  >
                    Create bill
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function OpenRequests({
  requests,
  failed,
  onResolve,
}: {
  requests: RenterRequest[] | null;
  failed: boolean;
  onResolve: (request: RenterRequest) => void;
}) {
  const open = requests?.filter((r) => r.status === "pending" || r.status === "seen");

  return (
    <section className={cn(card, "p-3")}>
      <PanelHeader
        title={`Open requests${open?.length ? ` (${open.length})` : ""}`}
        href="/admin/requests"
        action="All"
      />
      {!open ? (
        <Placeholder failed={failed} className="h-20" />
      ) : open.length === 0 ? (
        <Empty>No open requests.</Empty>
      ) : (
        <ul className="max-h-48 divide-y divide-zinc-100 overflow-y-auto">
          {open.map((request) => {
            const created = toDate(request.createdAt);
            return (
              <li key={request.id} className="flex items-center gap-2 py-1.5 text-xs">
                <Link href={`/admin/requests?id=${request.id}`} className="min-w-0 flex-1 hover:underline">
                  <p className="truncate font-bold">{request.subject}</p>
                  <p className="truncate text-[11px] text-zinc-500">
                    {request.renterName || "Unknown renter"}
                    {created && ` · ${formatDistanceToNow(created, { addSuffix: true })}`}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={() => onResolve(request)}
                  aria-label={`Resolve: ${request.subject}`}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-bold hover:bg-zinc-50"
                >
                  Resolve
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
