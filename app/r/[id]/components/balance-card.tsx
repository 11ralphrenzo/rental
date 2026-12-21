import { CalendarClock, CheckCircle2, CreditCard } from "lucide-react";
import { cn, toOrdinal } from "@/lib/utils";
import { formatDayShort, plural, splitMoney, timeUntil } from "./portal-utils";

type BalanceCardProps = {
  totalUnpaid: number;
  unpaidCount: number;
  overdueCount: number;
  billingDay?: number;
  nextBillingDate: Date | null;
  daysUntilBilling: number | null;
  /** Shown only when there is something to pay and a way to pay it */
  onPay?: () => void;
};

export function BalanceCard({
  totalUnpaid,
  unpaidCount,
  overdueCount,
  billingDay,
  nextBillingDate,
  daysUntilBilling,
  onPay,
}: BalanceCardProps) {
  const owing = unpaidCount > 0;
  const { whole, cents } = splitMoney(totalUnpaid);
  const soon = daysUntilBilling !== null && daysUntilBilling <= 3;

  return (
    <section
      aria-label="Balance"
      className="relative overflow-hidden rounded-3xl bg-zinc-950 p-4 text-white shadow-[0_16px_32px_-18px_rgba(0,0,0,0.5)]"
    >
      {/* Static brand glows, same as the sign-in screen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,color-mix(in_oklab,var(--primary)_38%,transparent),transparent_50%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_45%)]"
      />

      <div className="relative">
        {owing ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-400">Amount due</p>
                <p
                  className="mt-0.5 text-4xl font-bold leading-none tracking-tight"
                  aria-label={`${whole}.${cents}`}
                >
                  {whole}
                  <span className="text-lg font-semibold text-zinc-400">.{cents}</span>
                </p>
              </div>
              {onPay && (
                <button
                  type="button"
                  onClick={onPay}
                  className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-zinc-950 outline-none transition hover:bg-zinc-100 active:scale-[0.97] focus-visible:ring-[3px] focus-visible:ring-white/60"
                >
                  <CreditCard className="size-4" aria-hidden />
                  How to pay
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                {plural(unpaidCount, "unpaid bill")}
              </span>
              {overdueCount > 0 && (
                <span className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold text-red-200 ring-1 ring-red-400/30">
                  {overdueCount} overdue
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300">
              <CheckCircle2 className="size-5" aria-hidden />
            </div>
            <div>
              <p className="text-lg font-bold leading-tight tracking-tight">You&apos;re all paid up</p>
              <p className="text-xs text-zinc-400">Nothing is due right now. Thank you!</p>
            </div>
          </div>
        )}

        {nextBillingDate && (
          <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3 text-sm">
            <CalendarClock
              className={cn("size-4 shrink-0", soon ? "text-amber-300" : "text-zinc-400")}
              aria-hidden
            />
            <p className="min-w-0 flex-1 truncate">
              <span className="text-zinc-400">Next bill </span>
              <span className="font-semibold">{formatDayShort(nextBillingDate)}</span>
              <span className={cn("ml-1.5", soon ? "text-amber-300" : "text-zinc-400")}>
                {timeUntil(daysUntilBilling)}
              </span>
            </p>
            {billingDay ? (
              <p className="shrink-0 text-xs text-zinc-400">Every {toOrdinal(billingDay)}</p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
