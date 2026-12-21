"use client";

import { useId, useState } from "react";
import { ChevronDown, MessageSquareReply } from "lucide-react";
import { RenterRequest, RequestStatus } from "@/models/request";
import { cn } from "@/lib/utils";
import { REQUEST_TYPES } from "./public-request-modal";
import { formatDay, plural, surface } from "./portal-utils";

/** A request as the page sends it: dates are ISO strings */
export type PortalRequest = Omit<RenterRequest, "renterId" | "createdAt" | "resolvedAt"> & {
  createdAt: string | null;
  resolvedAt: string | null;
};

// Worded for the renter, not the landlord
const STATUS: Record<RequestStatus, { label: string; chip: string }> = {
  pending: { label: "Sent", chip: "bg-zinc-100 text-zinc-700 ring-zinc-200" },
  seen: { label: "Seen", chip: "bg-sky-50 text-sky-800 ring-sky-200" },
  resolved: { label: "Resolved", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  dismissed: { label: "Closed", chip: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
};

const PAGE = 3;

function RequestRow({ request }: { request: PortalRequest }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const type = REQUEST_TYPES.find((t) => t.value === request.type) ?? REQUEST_TYPES[REQUEST_TYPES.length - 1];
  const status = STATUS[request.status] ?? STATUS.pending;

  return (
    <li className={cn(surface, "overflow-hidden rounded-2xl")}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", type.tone)}>
          <type.icon className="size-[18px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{request.subject}</span>
          <span className="block text-xs text-muted-foreground">
            {type.label} · {formatDay(request.createdAt)}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-px text-[11px] font-medium ring-1",
            status.chip,
          )}
        >
          {status.label}
        </span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")}
          aria-hidden
        />
      </button>

      {open && (
        <div id={panelId} className="space-y-2.5 border-t border-border px-3 pb-3 pt-2.5">
          <p className="whitespace-pre-wrap break-words text-sm text-foreground">{request.message}</p>
          {request.adminNote && (
            <div className="flex gap-2.5 rounded-xl bg-muted/70 p-3">
              <MessageSquareReply className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">Reply from your landlord</p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground">
                  {request.adminNote}
                </p>
              </div>
            </div>
          )}
          {request.resolvedAt && (
            <p className="text-xs text-muted-foreground">Closed {formatDay(request.resolvedAt)}</p>
          )}
        </div>
      )}
    </li>
  );
}

export function RequestsSection({ requests }: { requests: PortalRequest[] }) {
  const [showAll, setShowAll] = useState(false);
  const headingId = useId();
  if (requests.length === 0) return null;

  const openCount = requests.filter((r) => r.status === "pending" || r.status === "seen").length;
  const visible = showAll ? requests : requests.slice(0, PAGE);

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 id={headingId} className="text-sm font-semibold tracking-tight text-foreground">
          Your requests
        </h2>
        {openCount > 0 && (
          <p className="text-xs text-muted-foreground">{plural(openCount, "open request")}</p>
        )}
      </div>
      <ul className="space-y-2">
        {visible.map((request) => (
          <RequestRow key={request.id} request={request} />
        ))}
      </ul>
      {requests.length > PAGE && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="h-10 w-full rounded-xl text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-zinc-200/50 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {showAll ? "Show fewer" : `Show all ${requests.length}`}
        </button>
      )}
    </section>
  );
}
