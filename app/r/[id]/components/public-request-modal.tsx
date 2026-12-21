"use client";

import { useId, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  HelpCircle,
  Loader2,
  MessageSquarePlus,
  MoreHorizontal,
  Send,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { RequestType } from "@/models/request";
import { cn } from "@/lib/utils";
import { createPublicRequest } from "../actions";
import { Sheet } from "./sheet";

export const REQUEST_TYPES: {
  value: RequestType;
  label: string;
  description: string;
  icon: typeof Wrench;
  tone: string;
}[] = [
  {
    value: "early_payment",
    label: "Early payment",
    description: "I'd like to pay my bill ahead of schedule",
    icon: CreditCard,
    tone: "bg-emerald-50 text-emerald-600",
  },
  {
    value: "maintenance",
    label: "Maintenance",
    description: "Report something that needs repair or fixing",
    icon: Wrench,
    tone: "bg-amber-50 text-amber-600",
  },
  {
    value: "inquiry",
    label: "Inquiry",
    description: "Ask a question about my tenancy",
    icon: HelpCircle,
    tone: "bg-sky-50 text-sky-600",
  },
  {
    value: "concern",
    label: "Concern",
    description: "Raise a concern or complaint",
    icon: AlertCircle,
    tone: "bg-rose-50 text-rose-600",
  },
  {
    value: "other",
    label: "Other",
    description: "Something else I need assistance with",
    icon: MoreHorizontal,
    tone: "bg-violet-50 text-violet-600",
  },
];

type RequestTypeOption = (typeof REQUEST_TYPES)[number];

const field =
  "w-full rounded-xl border border-border bg-muted/40 px-4 py-3 text-base text-foreground outline-none transition placeholder:text-muted-foreground focus:border-zinc-400 focus:bg-card focus:ring-[3px] focus:ring-zinc-900/10 sm:text-sm";

export function PublicRequestModal({
  renterId,
  open,
  onClose,
}: {
  renterId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<RequestTypeOption | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const subjectId = useId();
  const messageId = useId();

  const reset = () => {
    setSelected(null);
    setSubject("");
    setMessage("");
  };

  const handleClose = () => {
    onClose();
    setTimeout(reset, 300); // let the sheet finish animating out first
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    if (!subject.trim()) return void toast.error("Please enter a subject.");
    if (!message.trim()) return void toast.error("Please describe your request.");

    setLoading(true);
    try {
      await createPublicRequest(renterId, selected.value, subject.trim(), message.trim());
      toast.success("Request submitted! We'll get back to you shortly.");
      handleClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to submit request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={selected ? selected.label : "New request"}
      description={selected ? selected.description : "What do you need help with?"}
      icon={
        selected ? (
          <selected.icon className="size-5" aria-hidden />
        ) : (
          <MessageSquarePlus className="size-5" aria-hidden />
        )
      }
      back={
        selected ? (
          <button
            type="button"
            onClick={() => setSelected(null)}
            aria-label="Choose a different type"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:bg-zinc-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : undefined
      }
    >
      {!selected ? (
        <ul className="space-y-1.5 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
          {REQUEST_TYPES.map((type) => (
            <li key={type.value}>
              <button
                type="button"
                onClick={() => setSelected(type)}
                className="flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-xl",
                    type.tone,
                  )}
                >
                  <type.icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{type.label}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {type.description}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1"
        >
          <div className="space-y-1.5">
            <label htmlFor={subjectId} className="text-sm font-medium text-foreground">
              Subject
            </label>
            <input
              id={subjectId}
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={`A short title for your ${selected.label.toLowerCase()}`}
              maxLength={80}
              className={field}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={messageId} className="text-sm font-medium text-foreground">
              Details
            </label>
            <textarea
              id={messageId}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what's going on"
              maxLength={500}
              rows={4}
              className={cn(field, "resize-none")}
            />
            <p className="text-right text-xs text-muted-foreground" aria-hidden>
              {message.length}/500
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || !subject.trim() || !message.trim()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 text-sm font-semibold text-white outline-none transition hover:bg-zinc-800 active:scale-[0.98] focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
            {loading ? "Submitting…" : "Submit request"}
          </button>

          <p className="text-center text-xs text-muted-foreground">
            We&apos;ll review your request and get back to you soon.
          </p>
        </form>
      )}
    </Sheet>
  );
}
