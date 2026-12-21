import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { formatCurrency } from "@/lib/utils";

/** Surface shared by every card on the portal */
export const surface =
  "rounded-3xl bg-card ring-1 ring-black/5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_28px_-16px_rgba(0,0,0,0.14)]";

// ── Bill status ──────────────────────────────────────────────────────────────

export const statusOf = (bill: Pick<Bill, "status">) =>
  (bill.status?.toUpperCase() || BillStatus.PENDING) as BillStatus;

/** Still owed: not paid and not cancelled */
export const isUnpaid = (bill: Pick<Bill, "status">) => {
  const status = statusOf(bill);
  return status !== BillStatus.PAID && status !== BillStatus.CANCELLED;
};

type StatusStyle = {
  label: string;
  icon: LucideIcon;
  /** Chip: tinted surface + readable ink */
  chip: string;
  /** Round icon tile that leads a bill row */
  tile: string;
};

export const STATUS_STYLE: Record<BillStatus, StatusStyle> = {
  PENDING: {
    label: "Unpaid",
    icon: Clock,
    chip: "bg-amber-50 text-amber-800 ring-amber-200",
    tile: "bg-amber-50 text-amber-600",
  },
  PARTIAL: {
    label: "Partially paid",
    icon: Clock,
    chip: "bg-sky-50 text-sky-800 ring-sky-200",
    tile: "bg-sky-50 text-sky-600",
  },
  OVERDUE: {
    label: "Overdue",
    icon: AlertCircle,
    chip: "bg-red-50 text-red-800 ring-red-200",
    tile: "bg-red-50 text-red-600",
  },
  PAID: {
    label: "Paid",
    icon: CheckCircle2,
    chip: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    tile: "bg-emerald-50 text-emerald-600",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: Ban,
    chip: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    tile: "bg-zinc-100 text-zinc-500",
  },
};

// ── Dates ────────────────────────────────────────────────────────────────────
// Always shown in Philippine time. The page is rendered on the server and again
// in the browser, so a locale or timezone taken from the environment would show
// a different day in each and fail to hydrate.

const TZ = "Asia/Manila";

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: TZ, ...options });

const DAY = fmt({ month: "short", day: "numeric", year: "numeric" });
const DAY_SHORT = fmt({ month: "short", day: "numeric" });
const MONTH = fmt({ month: "short" });
const MONTH_LONG = fmt({ month: "long", year: "numeric" });
const MONTH_YEAR = fmt({ month: "short", year: "2-digit" });

type DateLike = Date | string | number | null | undefined;

const valid = (value: DateLike) => {
  if (value == null) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDay = (value: DateLike) => {
  const date = valid(value);
  return date ? DAY.format(date) : "-";
};
export const formatDayShort = (value: DateLike) => {
  const date = valid(value);
  return date ? DAY_SHORT.format(date) : "-";
};
export const formatMonth = (value: DateLike) => {
  const date = valid(value);
  return date ? MONTH.format(date) : "-";
};
/** "Jan 26" */
export const formatMonthYear = (value: DateLike) => {
  const date = valid(value);
  return date ? MONTH_YEAR.format(date) : "-";
};
export const formatMonthLong = (value: DateLike) => {
  const date = valid(value);
  return date ? MONTH_LONG.format(date) : "-";
};

export const timeUntil = (days: number | null) => {
  if (days === null) return "";
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 60) return `in ${days} days`;
  return `in ${Math.round(days / 30)} months`;
};

// ── Numbers ──────────────────────────────────────────────────────────────────

/** "₱12,450.00" split so the cents can be set smaller */
export const splitMoney = (amount: number) => {
  const [whole, cents = "00"] = formatCurrency(amount || 0).split(".");
  return { whole, cents };
};

export const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export const number = (value: number, digits = 2) =>
  value.toLocaleString("en-PH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });

/** Messenger handles are stored bare; links are kept as they are */
export const messengerUrl = (value: string) =>
  value.startsWith("http") ? value : `https://m.me/${value}`;

export const viberUrl = (value: string) =>
  `viber://chat?number=${value.replace(/[^0-9+]/g, "")}`;
