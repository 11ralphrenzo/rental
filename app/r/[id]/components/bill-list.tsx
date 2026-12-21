"use client";

import { useId, useState } from "react";
import { ChevronDown, Download, Loader2, Receipt } from "lucide-react";
import { Bill, BillUtility } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { cn, formatCurrency } from "@/lib/utils";
import {
  STATUS_STYLE,
  formatDay,
  number,
  statusOf,
  surface,
} from "./portal-utils";

const isNum = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function Line({
  label,
  detail,
  amount,
}: {
  label: string;
  detail?: string | null;
  amount: number;
}) {
  return (
    <li className="flex items-start justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <p className="text-sm text-foreground">{label}</p>
        {detail && <p className="mt-0.5 text-xs text-muted-foreground">{detail}</p>}
      </div>
      <p className="shrink-0 text-sm font-medium tabular-nums text-foreground">
        {formatCurrency(amount)}
      </p>
    </li>
  );
}

/** "1,240 → 1,382 · 142 kWh × ₱11.50" when the meter was read */
const readingDetail = (u: BillUtility) => {
  if (!isNum(u.prev) || !isNum(u.curr) || u.curr <= 0) return null;
  const used = u.curr - u.prev;
  if (used <= 0) return null;
  return [
    `${number(u.prev)} → ${number(u.curr)}`,
    `${number(used)}${u.unit ? ` ${u.unit}` : ""}${isNum(u.rate) ? ` × ${formatCurrency(u.rate)}` : ""}`,
  ].join(" · ");
};

function BillRow({
  bill,
  defaultOpen,
  renter,
}: {
  bill: Bill;
  defaultOpen: boolean;
  renter: Bill["renter"];
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [downloading, setDownloading] = useState(false);

  // The PDF library is large, so it is only loaded when someone asks for a PDF
  const download = async () => {
    setDownloading(true);
    try {
      const { downloadBillPdf } = await import("@/lib/generate-bill-pdf");
      await downloadBillPdf({ ...bill, renter });
    } finally {
      setDownloading(false);
    }
  };
  const panelId = useId();
  const status = statusOf(bill);
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.PENDING;
  const StatusIcon = style.icon;
  const cancelled = status === BillStatus.CANCELLED;
  const updated = bill.updatedAt ? formatDay(bill.updatedAt) : null;

  return (
    <article className={cn(surface, "overflow-hidden rounded-2xl")}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              style.tile,
            )}
          >
            <StatusIcon className="size-[18px]" aria-hidden />
          </span>

          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm font-semibold text-foreground">
              {formatDay(bill.month)}
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-px text-[11px] font-medium ring-1",
                style.chip,
              )}
            >
              {style.label}
            </span>
          </span>

          <span
            className={cn(
              "shrink-0 text-sm font-semibold tabular-nums text-foreground",
              cancelled && "text-muted-foreground line-through",
            )}
          >
            {formatCurrency(bill.total || 0)}
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      </h3>

      {open && (
        <div id={panelId} className="border-t border-border px-3 pb-3 pt-1.5">
          <ul className="divide-y divide-border/60">
            <Line label="Rent" amount={bill.rent || 0} />
            {bill.utilities?.map((u, i) => (
              <Line key={`${u.name}-${i}`} label={u.name} detail={readingDetail(u)} amount={u.total || 0} />
            ))}
            {bill.customCharges?.map((c, i) => (
              <Line key={`${c.name}-${i}`} label={c.name} amount={c.amount || 0} />
            ))}
          </ul>

          <div className="mt-1 flex items-center justify-between border-t border-border pt-2">
            <p className="text-sm font-semibold text-foreground">Total</p>
            <p className="text-sm font-bold tabular-nums text-foreground">
              {formatCurrency(bill.total || 0)}
            </p>
          </div>

          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">{updated ? `Updated ${updated}` : ""}</p>
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-foreground outline-none ring-1 ring-black/10 transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Download className="size-3.5" aria-hidden />
              )}
              PDF
            </button>
          </div>

        </div>
      )}
    </article>
  );
}

function Heading({ title, count, id }: { title: string; count: number; id: string }) {
  return (
    <div className="flex items-center gap-2 px-1">
      <h2 id={id} className="text-sm font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      <span className="rounded-full bg-zinc-200/70 px-1.5 py-px text-xs font-medium text-zinc-600">
        {count}
      </span>
    </div>
  );
}

const HISTORY_PAGE = 5;

type BillListProps = {
  unpaid: Bill[];
  history: Bill[];
  /** Who the PDF is billed to; the page's bills don't carry it */
  renter: Bill["renter"];
};

export function BillList({ unpaid, history, renter }: BillListProps) {
  const [showAll, setShowAll] = useState(false);
  const unpaidId = useId();
  const historyId = useId();

  if (unpaid.length === 0 && history.length === 0) {
    return (
      <section className={cn(surface, "flex flex-col items-center px-6 py-8 text-center")}>
        <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Receipt className="size-6" aria-hidden />
        </div>
        <h2 className="mt-3 text-base font-semibold text-foreground">No bills yet</h2>
        <p className="mt-1 max-w-xs text-sm text-muted-foreground">
          Your bills will show up here as soon as your landlord adds one.
        </p>
      </section>
    );
  }

  const visible = showAll ? history : history.slice(0, HISTORY_PAGE);

  return (
    <>
      {unpaid.length > 0 && (
        <section aria-labelledby={unpaidId} className="space-y-2">
          <Heading id={unpaidId} title="To pay" count={unpaid.length} />
          <div className="space-y-2">
            {unpaid.map((bill, i) => (
              <BillRow key={bill.id} bill={bill} defaultOpen={i === 0} renter={renter} />
            ))}
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section aria-labelledby={historyId} className="space-y-2">
          <Heading id={historyId} title="History" count={history.length} />
          <div className="space-y-2">
            {visible.map((bill) => (
              <BillRow key={bill.id} bill={bill} defaultOpen={false} renter={renter} />
            ))}
          </div>
          {history.length > HISTORY_PAGE && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="h-10 w-full rounded-xl text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-zinc-200/50 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {showAll ? "Show fewer" : `Show all ${history.length}`}
            </button>
          )}
        </section>
      )}
    </>
  );
}
