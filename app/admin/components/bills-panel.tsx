"use client";

import { useState } from "react";
import { format } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from "lucide-react";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { billStatusStyle, cn } from "@/lib/utils";
import {
  card,
  downloadCsv,
  isUnpaid,
  peso,
  plural,
  statusOf,
  sumTotals,
  toDate,
} from "./dashboard-utils";
import { Chip, Empty, PanelHeader, Placeholder } from "./shared";

const PAGE_SIZE = 8;

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "unpaid", label: "Unpaid" },
  { value: BillStatus.PENDING, label: "Pending" },
  { value: BillStatus.PARTIAL, label: "Partial" },
  { value: BillStatus.OVERDUE, label: "Overdue" },
  { value: BillStatus.PAID, label: "Paid" },
  { value: BillStatus.CANCELLED, label: "Cancelled" },
];

const matchesStatus = (bill: Bill, filter: string) =>
  filter === "all" ||
  (filter === "unpaid" ? isUnpaid(bill) : statusOf(bill) === filter);

type SortKey = "name" | "date" | "amount";

const sortValue: Record<SortKey, (bill: Bill) => string | number> = {
  name: (bill) => bill.renter?.name?.toLowerCase() ?? "",
  date: (bill) => toDate(bill.month)?.getTime() ?? 0,
  amount: (bill) => bill.total || 0,
};

export default function BillsPanel({
  bills,
  failed,
  filterKey,
  status,
  onStatusChange,
  onMarkPaid,
}: {
  /** Already narrowed to the chosen period and unit */
  bills: Bill[] | null;
  failed: boolean;
  filterKey: string;
  status: string;
  onStatusChange: (status: string) => void;
  onMarkPaid: (bill: Bill) => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({
    key: "date",
    asc: false,
  });
  // The page number only applies to the filters it was chosen under
  const viewKey = [filterKey, status, query, sort.key, sort.asc].join("|");
  const [paging, setPaging] = useState({ viewKey, page: 0 });

  const needle = query.trim().toLowerCase();
  const searched =
    bills?.filter(
      (bill) =>
        !needle ||
        `${bill.renter?.name ?? ""} ${bill.renter?.property?.name ?? ""}`
          .toLowerCase()
          .includes(needle),
    ) ?? [];

  const rows = searched
    .filter((bill) => matchesStatus(bill, status))
    .sort((a, b) => {
      const x = sortValue[sort.key](a);
      const y = sortValue[sort.key](b);
      const order = x < y ? -1 : x > y ? 1 : 0;
      return sort.asc ? order : -order;
    });

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(paging.viewKey === viewKey ? paging.page : 0, pages - 1);
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const header = (key: SortKey, label: string, className?: string) => (
    <th
      className={cn("px-2 py-1.5 font-bold", className)}
      aria-sort={
        sort.key === key ? (sort.asc ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        onClick={() =>
          setSort({ key, asc: sort.key === key ? !sort.asc : key === "name" })
        }
        className="inline-flex items-center gap-1 uppercase tracking-wider hover:text-zinc-900"
      >
        {label}
        {sort.key === key &&
          (sort.asc ? (
            <ArrowUp className="size-3" aria-hidden />
          ) : (
            <ArrowDown className="size-3" aria-hidden />
          ))}
      </button>
    </th>
  );

  return (
    <section className={cn(card, "min-w-0 p-3")}>
      <PanelHeader title="Bills" href="/admin/bills" action="All bills">
        <div className="ml-auto flex items-center gap-2">
          <label className="flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400">
            <Search className="size-3.5 text-zinc-400" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Renter or unit"
              aria-label="Search bills by renter or unit"
              className="w-24 bg-transparent text-base outline-none sm:w-36 sm:text-xs"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                <X className="size-3.5 text-zinc-400" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={() => downloadCsv(rows)}
            disabled={rows.length === 0}
            aria-label="Export these bills as CSV"
            title="Export these bills as CSV"
            className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-50 disabled:opacity-40"
          >
            <Download className="size-3.5" />
          </button>
        </div>
      </PanelHeader>

      <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5">
        {STATUS_FILTERS.map((option) => {
          const count = searched.filter((b) => matchesStatus(b, option.value)).length;
          const always = ["all", "unpaid", BillStatus.PAID].includes(option.value);
          if (!always && count === 0 && status !== option.value) return null;
          return (
            <Chip
              key={option.value}
              active={status === option.value}
              count={count}
              onClick={() => onStatusChange(option.value)}
            >
              {option.label}
            </Chip>
          );
        })}
      </div>

      {!bills ? (
        <Placeholder failed={failed} className="h-64" />
      ) : rows.length === 0 ? (
        <Empty>No bills match these filters.</Empty>
      ) : (
        <>
          <table className="w-full text-xs">
            <thead className="border-y border-zinc-100 text-left text-[10px] text-zinc-500">
              <tr>
                {header("name", "Renter")}
                {header("date", "Date", "hidden sm:table-cell")}
                {header("amount", "Amount", "text-right")}
                <th className="hidden px-2 py-1.5 font-bold uppercase tracking-wider md:table-cell">
                  Status
                </th>
                <th className="w-8">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-50">
              {visible.map((bill) => {
                const date = toDate(bill.month);
                const billStatus = statusOf(bill);
                const name = bill.renter?.name || "Unknown renter";
                const badge = (
                  <span
                    className={cn(
                      "inline-block rounded-full border px-2 text-[10px] font-bold capitalize",
                      billStatusStyle[billStatus],
                    )}
                  >
                    {billStatus.toLowerCase()}
                  </span>
                );
                return (
                  <tr key={bill.id} className="hover:bg-zinc-50">
                    {/* w-full + max-w-0 lets long names truncate */}
                    <td className="w-full max-w-0 px-2 py-1.5">
                      <p className="truncate font-bold">{name}</p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {bill.renter?.property?.name || "No unit"}
                        <span className="sm:hidden">
                          {date && ` · ${format(date, "MMM d")}`}
                        </span>
                      </p>
                    </td>
                    <td className="hidden whitespace-nowrap px-2 text-zinc-600 sm:table-cell">
                      {date ? format(date, "MMM d, yyyy") : "No date"}
                    </td>
                    <td className="whitespace-nowrap px-2 text-right font-bold tabular-nums">
                      {peso(bill.total || 0)}
                      <div className="md:hidden">{badge}</div>
                    </td>
                    <td className="hidden px-2 md:table-cell">{badge}</td>
                    <td className="pr-1 text-right">
                      {isUnpaid(bill) && (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(bill)}
                          aria-label={`Mark ${name}'s bill as paid`}
                          title="Mark as paid"
                          className="flex size-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <Check className="size-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-2 pt-2 text-xs text-zinc-500">
            <span>
              {plural(rows.length, "bill")} · Total{" "}
              <b className="text-zinc-900 tabular-nums">{peso(sumTotals(rows))}</b>
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPaging({ viewKey, page: page - 1 })}
                  aria-label="Previous page"
                  className="flex size-7 items-center justify-center rounded-lg border border-zinc-200 disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <span className="tabular-nums">
                  {page + 1} / {pages}
                </span>
                <button
                  type="button"
                  disabled={page === pages - 1}
                  onClick={() => setPaging({ viewKey, page: page + 1 })}
                  aria-label="Next page"
                  className="flex size-7 items-center justify-center rounded-lg border border-zinc-200 disabled:opacity-40"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
