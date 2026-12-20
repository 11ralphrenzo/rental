"use client";

import Link from "next/link";
import { format } from "date-fns";
import { Check, ChevronLeft, ChevronRight, Copy, FilePlus, ReceiptText, RotateCcw, Save, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { RenterRequest, RequestStatus } from "@/models/request";
import { cn } from "@/lib/utils";
import { toDate } from "../../components/dashboard-utils";
import { age, isOpen, STATUSES, typeOf } from "./request-config";

// A tenant may only have one of these open at a time (see app/r/[id]/actions.ts)
const ONE_AT_A_TIME = ["maintenance", "early_payment"];

const button = "flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold disabled:opacity-40";
const outline = cn(button, "border border-zinc-200 hover:bg-zinc-50");

export default function RequestDetail({
  request,
  unit,
  note,
  onNoteChange,
  onSaveNote,
  onStatusChange,
  onPrevious,
  onNext,
  busy,
  onClose,
}: {
  request: RenterRequest;
  unit?: string;
  /** What is in the box, which may not be saved yet */
  note: string;
  onNoteChange: (note: string) => void;
  onSaveNote: () => void;
  onStatusChange: (status: RequestStatus) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  busy: boolean;
  onClose: () => void;
}) {
  const type = typeOf(request);
  const sent = toDate(request.createdAt);
  const resolved = request.status === "resolved" ? toDate(request.resolvedAt) : null;
  const unsaved = note !== (request.adminNote ?? "");
  const name = request.renterName || "Unknown renter";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(note);
      toast.success("Copied. Paste it into a message to reply.");
    } catch {
      toast.error("Couldn't copy the text.");
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-zinc-100">
          <SheetTitle className="break-words pr-8">{request.subject}</SheetTitle>
          <SheetDescription>
            {[name, unit, sent && format(sent, "MMM d, yyyy h:mm a")].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5", type.color)}>
              <type.icon className="size-3" aria-hidden />
              {type.label}
            </span>
            <span className={cn("rounded-full border px-2", STATUSES[request.status]?.badge)}>
              {STATUSES[request.status]?.label}
            </span>
            <span className="font-medium text-zinc-500">
              {isOpen(request) && age(request) && `Waiting ${age(request)}`}
              {resolved && `Resolved ${format(resolved, "MMM d")}${age(request, resolved) ? ` after ${age(request, resolved)}` : ""}`}
            </span>
          </div>

          <p className="whitespace-pre-wrap break-words rounded-xl bg-zinc-50 p-3 text-sm leading-relaxed text-zinc-800">
            {request.message}
          </p>

          {isOpen(request) && ONE_AT_A_TIME.includes(request.type) && (
            <p className="text-[11px] text-zinc-500">
              {name} can&apos;t send another {type.label.toLowerCase()} request until you resolve or dismiss this one.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/bills?renterId=${request.renterId}`} className={cn(outline, "h-8")}>
              <ReceiptText className="size-3.5" aria-hidden />
              Their bills
            </Link>
            {request.type === "early_payment" && (
              <Link href={`/admin/bills?action=new&renterId=${request.renterId}`} className={cn(outline, "h-8")}>
                <FilePlus className="size-3.5" aria-hidden />
                Create bill
              </Link>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="request-note" className="block text-xs font-bold text-zinc-700">
              Private note
              <span className="font-medium text-zinc-500"> · the tenant can&apos;t see this</span>
            </label>
            <textarea
              id="request-note"
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              rows={4}
              maxLength={500}
              placeholder="What was done, who to call, or a reply to copy"
              className="w-full resize-none rounded-lg border border-zinc-200 p-2.5 text-base outline-none focus:border-zinc-400 sm:text-sm"
            />
            <div className="flex items-center gap-2">
              <span className="mr-auto text-[11px] text-zinc-500">
                {note.length}/500{unsaved && <b className="text-amber-700"> · not saved</b>}
              </span>
              <button type="button" onClick={copy} disabled={!note} className={cn(outline, "h-8")}>
                <Copy className="size-3.5" aria-hidden />
                Copy
              </button>
              <button type="button" onClick={onSaveNote} disabled={!unsaved || busy} className={cn(button, "h-8 bg-zinc-900 text-white hover:bg-zinc-700")}>
                <Save className="size-3.5" aria-hidden />
                Save note
              </button>
            </div>
          </div>

          {request.status === "seen" && (
            <button type="button" onClick={() => onStatusChange("pending")} className="text-xs font-bold text-zinc-500 underline hover:text-zinc-900">
              Mark as new again
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-zinc-100 p-4">
          <button type="button" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous request" className={cn(outline, "w-9 px-0")}>
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next request" className={cn(outline, "mr-auto w-9 px-0")}>
            <ChevronRight className="size-4" />
          </button>
          {isOpen(request) ? (
            <>
              <button type="button" onClick={() => onStatusChange("dismissed")} disabled={busy} className={outline}>
                <X className="size-3.5" aria-hidden />
                Dismiss
              </button>
              <button type="button" onClick={() => onStatusChange("resolved")} disabled={busy} className={cn(button, "bg-zinc-900 px-5 text-white hover:bg-zinc-700")}>
                <Check className="size-3.5" aria-hidden />
                Resolve
              </button>
            </>
          ) : (
            <button type="button" onClick={() => onStatusChange("seen")} disabled={busy} className={outline}>
              <RotateCcw className="size-3.5" aria-hidden />
              Reopen
            </button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
