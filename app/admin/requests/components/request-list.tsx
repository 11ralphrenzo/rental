"use client";

import { Check, StickyNote } from "lucide-react";
import { RenterRequest } from "@/models/request";
import { cn } from "@/lib/utils";
import { card } from "../../components/dashboard-utils";
import { age, isOpen, STATUSES, typeOf } from "./request-config";

export default function RequestList({
  requests,
  unitName,
  selected,
  onSelect,
  onOpen,
  onResolve,
}: {
  requests: RenterRequest[];
  unitName: (request: RenterRequest) => string | undefined;
  selected: Set<string>;
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  onResolve: (request: RenterRequest) => void;
}) {
  return (
    <ul className={cn(card, "divide-y divide-zinc-100 px-3")}>
      {requests.map((request) => {
        const type = typeOf(request);
        const unread = request.status === "pending";
        const name = request.renterName || "Unknown renter";
        return (
          <li key={request.id} className="flex items-center gap-2.5 py-2">
            <input
              type="checkbox"
              checked={selected.has(request.id)}
              onChange={() => onSelect(request.id)}
              aria-label={`Select: ${request.subject}`}
              className="size-3.5 shrink-0 cursor-pointer accent-zinc-900"
            />
            <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", type.color)} title={type.label}>
              <type.icon className="size-4" aria-hidden />
              <span className="sr-only">{type.label}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpen(request.id)}
              className="min-w-0 flex-1 rounded text-left outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50"
            >
              <span className="flex items-center gap-1.5">
                {unread && <span className="size-2 shrink-0 rounded-full bg-amber-500" aria-hidden />}
                <span className={cn("truncate text-sm", unread ? "font-black" : "font-semibold")}>{request.subject}</span>
                {request.adminNote && <StickyNote className="size-3 shrink-0 text-zinc-400" aria-label="Has a note" />}
              </span>
              <span className="block truncate text-[11px] text-zinc-500">
                <b className="font-bold text-zinc-700">{[name, unitName(request)].filter(Boolean).join(" · ")}</b>
                {" — "}
                {request.message}
              </span>
            </button>
            <div className="flex shrink-0 flex-col items-end gap-0.5">
              <span className={cn("rounded-full border px-2 text-[10px] font-bold", STATUSES[request.status]?.badge)}>
                {STATUSES[request.status]?.label}
              </span>
              <span className="whitespace-nowrap text-[10px] text-zinc-500">{age(request)} ago</span>
            </div>
            {/* The space is kept when there is no button, so the columns line up */}
            <span className="flex w-7 shrink-0 justify-end">
              {isOpen(request) && (
                <button
                  type="button"
                  onClick={() => onResolve(request)}
                  aria-label={`Resolve: ${request.subject}`}
                  title="Resolve"
                  className="flex size-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <Check className="size-3.5" />
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
