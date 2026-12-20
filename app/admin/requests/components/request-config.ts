import { AlertCircle, CreditCard, HelpCircle, MoreHorizontal, Wrench } from "lucide-react";
import { differenceInMinutes, formatDistanceStrict } from "date-fns";
import { RenterRequest, RequestStatus, RequestType } from "@/models/request";
import { toDate } from "../../components/dashboard-utils";

export const TYPES: Record<RequestType, { label: string; icon: typeof Wrench; color: string }> = {
  maintenance: { label: "Maintenance", icon: Wrench, color: "bg-amber-100 text-amber-800" },
  early_payment: { label: "Early payment", icon: CreditCard, color: "bg-emerald-100 text-emerald-800" },
  inquiry: { label: "Inquiry", icon: HelpCircle, color: "bg-blue-100 text-blue-800" },
  concern: { label: "Concern", icon: AlertCircle, color: "bg-rose-100 text-rose-800" },
  other: { label: "Other", icon: MoreHorizontal, color: "bg-violet-100 text-violet-800" },
};

export const STATUSES: Record<RequestStatus, { label: string; badge: string }> = {
  pending: { label: "New", badge: "border-zinc-900 bg-zinc-900 text-white" },
  seen: { label: "Seen", badge: "border-blue-200 bg-blue-50 text-blue-800" },
  resolved: { label: "Resolved", badge: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  dismissed: { label: "Dismissed", badge: "border-zinc-200 bg-zinc-100 text-zinc-600" },
};

export const typeOf = (request: RenterRequest) => TYPES[request.type] ?? TYPES.other;

export const isOpen = (request: RenterRequest) =>
  request.status === "pending" || request.status === "seen";

/** "3 days", from when it was sent until it was closed, or until now */
export const age = (request: RenterRequest, until: Date = new Date()) => {
  const sent = toDate(request.createdAt);
  if (!sent) return null;
  return differenceInMinutes(until, sent) < 1 ? "moments" : formatDistanceStrict(sent, until);
};
