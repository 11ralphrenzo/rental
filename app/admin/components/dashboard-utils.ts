import { endOfMonth, format, getDaysInMonth, isValid, startOfMonth, subMonths } from "date-fns";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";

export const card =
  "rounded-2xl border border-zinc-200/60 bg-white shadow-[0_6px_24px_-14px_rgba(0,0,0,0.12)]";

export const peso = (amount: number) =>
  `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

export const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

// Dates arrive as ISO strings, or as { _seconds } for Firestore timestamps.
export const toDate = (value: unknown): Date | null => {
  if (!value) return null;
  const seconds = (value as { _seconds?: number })._seconds;
  const date = new Date(
    seconds !== undefined ? seconds * 1000 : (value as string | Date),
  );
  return isValid(date) ? date : null;
};

export const monthKey = (date: Date) => format(date, "yyyy-MM");

// The billing day in a given month, clamped so that the 31st stays in February
export const billingDate = (month: Date, day: number) =>
  new Date(month.getFullYear(), month.getMonth(), Math.min(day, getDaysInMonth(month)));

export const statusOf = (bill: Bill) =>
  (bill.status?.toUpperCase() || BillStatus.PENDING) as BillStatus;

export const isUnpaid = (bill: Bill) => {
  const status = statusOf(bill);
  return status !== BillStatus.PAID && status !== BillStatus.CANCELLED;
};

export const isPaid = (bill: Bill) => statusOf(bill) === BillStatus.PAID;

export const sumTotals = (bills: Bill[]) =>
  bills.reduce((sum, bill) => sum + (bill.total || 0), 0);

// The unit a bill belongs to is the renter's current one.
export const unitIdOf = (bill: Bill) =>
  bill.renter?.property?.id ?? bill.renter?.propertyId;

export const PERIODS = [
  { value: "all", label: "All time" },
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "last-3", label: "Last 3 months" },
  { value: "this-year", label: "This year" },
];

/** `period` is one of PERIODS, or a single month as "yyyy-MM". */
export const inPeriod = (date: Date | null, period: string) => {
  if (period === "all") return true;
  if (!date) return false;
  const now = new Date();
  switch (period) {
    case "this-month":
      return monthKey(date) === monthKey(now);
    case "last-month":
      return monthKey(date) === monthKey(subMonths(now, 1));
    case "last-3":
      return (
        date >= startOfMonth(subMonths(now, 2)) && date <= endOfMonth(now)
      );
    case "this-year":
      return date.getFullYear() === now.getFullYear();
    default:
      return monthKey(date) === period;
  }
};

export const saveCsv = (name: string, rows: (string | number)[][]) => {
  const cell = (value: string | number) => {
    let text = String(value);
    // Stop spreadsheet apps from running text as a formula
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };

  const csv = rows.map((row) => row.map(cell).join(",")).join("\r\n");
  // The BOM makes Excel read it as UTF-8
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-${format(new Date(), "yyyy-MM-dd")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

export const downloadCsv = (bills: Bill[]) => {
  const sum = (items?: { total?: number; amount?: number }[]) =>
    items?.reduce((s, i) => s + Number(i.total ?? i.amount ?? 0), 0) ?? 0;

  saveCsv("bills", [
    ["Renter", "Unit", "Date", "Rent", "Utilities", "Other charges", "Total", "Status"],
    ...bills.map((bill) => {
      const date = toDate(bill.month);
      return [
        bill.renter?.name ?? "Unknown renter",
        bill.renter?.property?.name ?? "",
        date ? format(date, "yyyy-MM-dd") : "",
        bill.rent ?? 0,
        sum(bill.utilities),
        sum(bill.customCharges),
        bill.total ?? 0,
        statusOf(bill),
      ];
    }),
  ]);
};
