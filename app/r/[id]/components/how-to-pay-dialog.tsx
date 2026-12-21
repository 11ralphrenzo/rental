"use client";

import { useState } from "react";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Copy,
  CreditCard,
  MessageCircle,
  QrCode,
} from "lucide-react";
import { PaymentChannel } from "@/models/admin";
import { cn } from "@/lib/utils";
import { Sheet } from "./sheet";
import { plural } from "./portal-utils";

// Brand colours of the payment apps. Unknown channels fall back to neutral.
const CHANNEL_COLORS: Record<string, { color: string; bg: string }> = {
  GCash: { color: "#0066FF", bg: "#EFF6FF" },
  Maya: { color: "#00B14F", bg: "#ECFDF5" },
  BPI: { color: "#B91C1C", bg: "#FEF2F2" },
  BDO: { color: "#1D4ED8", bg: "#EFF6FF" },
  UnionBank: { color: "#7C3AED", bg: "#F5F3FF" },
  Metrobank: { color: "#B45309", bg: "#FFFBEB" },
  Maribank: { color: "#EA580C", bg: "#FFF7ED" },
  GoTyme: { color: "#0284C7", bg: "#F0F9FF" },
  Other: { color: "#52525B", bg: "#F4F4F5" },
};
const channelStyle = (channel: string) => CHANNEL_COLORS[channel] ?? CHANNEL_COLORS.Other;

type Props = {
  open: boolean;
  channels: PaymentChannel[];
  contactUrl?: string | null;
  onClose: () => void;
};

export function HowToPayDialog({ open, channels, contactUrl, onClose }: Props) {
  const [index, setIndex] = useState(0);
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const active = channels[Math.min(index, channels.length - 1)];
  if (!active) return null;
  const style = channelStyle(active.channel);

  const close = () => {
    setShowQr(false);
    onClose();
  };

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((current) => (current === id ? null : current)), 2000);
    } catch {
      toast.error("Couldn't copy. Press and hold the number to copy it.");
    }
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title="How to pay"
      description={
        showQr
          ? `${active.channel} QR code`
          : `${plural(channels.length, "payment channel")} available`
      }
      icon={<CreditCard className="size-5" aria-hidden />}
      back={
        showQr ? (
          <button
            type="button"
            onClick={() => setShowQr(false)}
            aria-label="Back to account details"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:bg-zinc-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
        ) : undefined
      }
      footer={
        <div className="flex items-center gap-3">
          {contactUrl && (
            <a
              href={contactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0084FF]/10 text-sm font-semibold text-[#0069cc] outline-none transition-colors hover:bg-[#0084FF]/20 focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <MessageCircle className="size-4" aria-hidden />
              Contact
            </a>
          )}
          <button
            type="button"
            onClick={close}
            className="h-11 flex-1 rounded-xl bg-zinc-950 text-sm font-semibold text-white outline-none transition-colors hover:bg-zinc-800 focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            Done
          </button>
        </div>
      }
    >
      {showQr && active.qr_data ? (
        <div className="flex flex-col items-center gap-4 px-5 pb-6 pt-2">
          <div className="w-full max-w-[280px] rounded-3xl bg-white p-5 ring-1 ring-black/10">
            <QRCode
              value={active.qr_data}
              size={256}
              style={{ width: "100%", height: "auto" }}
              title={`${active.channel} payment QR code`}
            />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-foreground">
              {active.account_name || active.channel}
            </p>
            <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">
              {active.account_number}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4 px-5 pb-6 pt-1">
          {channels.length > 1 && (
            <div
              role="group"
              aria-label="Payment channel"
              className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {channels.map((channel, i) => {
                const s = channelStyle(channel.channel);
                const selected = i === index;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setIndex(i)}
                    className={cn(
                      "h-10 shrink-0 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      !selected && "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                    style={
                      selected
                        ? { background: s.bg, color: s.color, borderColor: `${s.color}55` }
                        : undefined
                    }
                  >
                    {channel.channel}
                  </button>
                );
              })}
            </div>
          )}

          <div className="rounded-2xl bg-muted/60 p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: style.color }}
                aria-hidden
              />
              {active.account_name || active.channel}
            </p>
            <p className="mt-1.5 break-all text-2xl font-bold tabular-nums tracking-tight text-foreground">
              {active.account_number}
            </p>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => copy(active.account_number, active.id)}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-card text-sm font-semibold text-foreground outline-none ring-1 ring-black/10 transition active:scale-[0.98] hover:ring-black/20 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {copied === active.id ? (
                  <Check className="size-4 text-emerald-600" aria-hidden />
                ) : (
                  <Copy className="size-4" aria-hidden />
                )}
                {copied === active.id ? "Copied" : "Copy number"}
              </button>
              {active.qr_data && (
                <button
                  type="button"
                  onClick={() => setShowQr(true)}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-card text-sm font-semibold text-foreground outline-none ring-1 ring-black/10 transition active:scale-[0.98] hover:ring-black/20 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <QrCode className="size-4" aria-hidden />
                  Show QR
                </button>
              )}
            </div>
          </div>

          {active.instructions && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              <p className="text-sm text-amber-900">{active.instructions}</p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
