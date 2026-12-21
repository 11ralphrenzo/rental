"use client";

import { AlertCircle, CreditCard } from "lucide-react";
import { Bill } from "@/models/bill";
import { cn, formatCurrency } from "@/lib/utils";
import { Sheet } from "./sheet";
import { STATUS_STYLE, formatDay, plural, statusOf } from "./portal-utils";

type Props = {
  open: boolean;
  bills: Bill[];
  totalUnpaid: number;
  onClose: () => void;
  /** Present only when there is somewhere to pay */
  onPay?: () => void;
};

export function PendingBillsDialog({ open, bills, totalUnpaid, onClose, onPay }: Props) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="You have unpaid bills"
      description={`${plural(bills.length, "bill")} waiting for payment`}
      icon={<AlertCircle className="size-5 text-amber-600" aria-hidden />}
      footer={
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <p className="text-sm text-muted-foreground">Total outstanding</p>
            <p className="text-xl font-bold tabular-nums text-foreground">
              {formatCurrency(totalUnpaid)}
            </p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 flex-1 rounded-xl bg-card text-sm font-semibold text-foreground outline-none ring-1 ring-black/10 transition-colors hover:ring-black/20 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Got it
            </button>
            {onPay && (
              <button
                type="button"
                onClick={onPay}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-950 text-sm font-semibold text-white outline-none transition-colors hover:bg-zinc-800 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <CreditCard className="size-4" aria-hidden />
                How to pay
              </button>
            )}
          </div>
        </div>
      }
    >
      <ul className="divide-y divide-border px-5 pb-2">
        {bills.map((bill) => {
          const style = STATUS_STYLE[statusOf(bill)];
          return (
            <li key={bill.id} className="flex items-center justify-between gap-4 py-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{formatDay(bill.month)}</p>
                <span
                  className={cn(
                    "mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1",
                    style.chip,
                  )}
                >
                  {style.label}
                </span>
              </div>
              <p className="shrink-0 text-base font-semibold tabular-nums text-foreground">
                {formatCurrency(bill.total || 0)}
              </p>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
