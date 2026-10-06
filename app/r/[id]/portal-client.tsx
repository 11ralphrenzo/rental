"use client";

import { Bill } from "@/models/bill";
import { PaymentChannel } from "@/models/admin";
import { formatCurrency } from "@/lib/utils";
import {
  CheckCircle2, Clock, Home, Zap, ChevronDown, ChevronUp, AlertCircle, Receipt, X,
  Loader2, MessageCircle, Phone, Plus, CreditCard, Copy, Check, QrCode,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { UtilityChart } from "@/components/custom/utility-chart";
import { refreshRenterData } from "./actions";
import QRCode from "react-qr-code";
import { PublicRequestModal } from "./components/public-request-modal";
import { MessageSquarePlus } from "lucide-react";

// ── CHANNEL PRESETS ───────────────────────────────────────────────────────────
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
function getChannelStyle(ch: string) {
  return CHANNEL_COLORS[ch] ?? CHANNEL_COLORS["Other"];
}

// ── HOW TO PAY DIALOG ────────────────────────────────────────────────────────
function HowToPayDialog({
  channels,
  onClose,
  contactUrl,
}: {
  channels: PaymentChannel[];
  onClose: () => void;
  contactUrl?: string | null;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const [qrZoom, setQrZoom] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") { if (qrZoom) setQrZoom(null); else onClose(); } };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, qrZoom]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const active = channels[activeIdx];
  if (!active) return null;
  const style = getChannelStyle(active.channel);

  return (
    <>
      {/* QR Fullscreen Overlay */}
      {qrZoom && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-6 animate-in fade-in duration-200"
          onClick={() => setQrZoom(null)}
        >
          <div className="bg-white rounded-[24px] p-5 shadow-2xl max-w-xs w-full flex flex-col items-center gap-4 animate-in zoom-in-90 duration-200">
            <QRCode value={qrZoom} size={256} style={{ width: "100%", height: "auto" }} />
            <p className="text-xs font-bold text-zinc-500">Tap anywhere to close</p>
          </div>
        </div>
      )}

      {/* Main Dialog */}
      <div
        ref={backdropRef}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={(e) => { if (e.target === backdropRef.current) onClose(); }}
      >
        <div className="w-full max-w-md bg-white rounded-[28px] shadow-[0_24px_64px_-8px_rgba(0,0,0,0.18)] overflow-hidden animate-in slide-in-from-bottom-4 duration-300">

          {/* Header */}
          <div className="relative bg-emerald-50 border-b border-emerald-100 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <h2 className="text-base font-black text-zinc-900 leading-none">How to Pay</h2>
                <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                  {channels.length} payment channel{channels.length !== 1 ? "s" : ""} available
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/70 border border-zinc-200/60 flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-white transition-all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Channel Tabs */}
          {channels.length > 1 && (
            <div className="flex gap-1.5 px-4 pt-4 pb-1 overflow-x-auto no-scrollbar">
              {channels.map((ch, i) => {
                const s = getChannelStyle(ch.channel);
                return (
                  <button
                    key={ch.id}
                    onClick={() => setActiveIdx(i)}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all shrink-0"
                    style={activeIdx === i
                      ? { background: s.bg, color: s.color, borderColor: s.color + "40" }
                      : { background: "white", color: "#71717A", borderColor: "#E4E4E7" }
                    }
                  >
                    {ch.channel}
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Channel Detail */}
          <div className="px-6 py-5 space-y-4">
            {/* Account Details */}
            <div className="bg-zinc-50 border border-zinc-100 rounded-[16px] p-3 flex items-center justify-between gap-3 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.02)]">
              <div className="flex flex-col min-w-0 px-1">
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-1">{active.account_name || active.channel}</p>
                <p className="text-[17px] font-black text-zinc-900 tabular-nums truncate leading-none">{active.account_number}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {active.qr_data && (
                  <button
                    onClick={() => setQrZoom(active.qr_data!)}
                    className="w-9 h-9 rounded-full bg-white border border-zinc-200 shadow-sm flex items-center justify-center text-zinc-700 hover:text-zinc-900 hover:border-zinc-300 transition-all active:scale-95"
                    title="Show QR Code"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => copyToClipboard(active.account_number, active.id + "-num")}
                  className="px-4 py-2 rounded-full bg-white border border-zinc-200 shadow-sm flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-zinc-900 hover:border-zinc-300 transition-all active:scale-95"
                >
                  {copied === active.id + "-num" ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  {copied === active.id + "-num" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* Instructions */}
            {active.instructions && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs font-semibold text-amber-800">{active.instructions}</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-zinc-50 border-t border-zinc-100 flex justify-between gap-3">
            {contactUrl ? (
              <a
                href={contactUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 bg-[#0084FF]/10 hover:bg-[#0084FF]/20 text-[#0084FF] font-bold text-xs rounded-full transition-all flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                Contact
              </a>
            ) : <div />}
            <button
              onClick={onClose}
              className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-full shadow-sm transition-all"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ── PENDING BILLS DIALOG ─────────────────────────────────
function PendingBillsDialog({
  bills,
  totalUnpaid,
  onClose,
  onPay,
}: {
  bills: Bill[];
  totalUnpaid: number;
  onClose: () => void;
  onPay?: () => void;
}) {
  // Close on backdrop click
  const backdropRef = useRef<HTMLDivElement>(null);

  // Trap escape key
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => { if (e.target === backdropRef.current) onClose(); }}
    >
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-[0_24px_64px_-8px_rgba(0,0,0,0.18)] overflow-hidden animate-in slide-in-from-bottom-4 duration-300">

        {/* Header */}
        <div className="relative bg-amber-50 border-b border-amber-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h2 className="text-base font-black text-zinc-900 leading-none">Pending Bills</h2>
              <p className="text-[11px] text-amber-700 font-semibold mt-0.5">
                You have {bills.length} unpaid bill{bills.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/70 border border-zinc-200/60 flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-white transition-all"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bill list */}
        <div className="divide-y divide-zinc-100 max-h-[60vh] overflow-y-auto">
          {bills.map(bill => (
            <div key={bill.id} className="px-6 py-4 space-y-3">
              {/* Bill Month + Date */}
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-black text-zinc-800">
                    {bill.month.toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" })}
                  </p>
                  <p className="text-[10px] text-zinc-400 font-medium mt-0.5 flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" /> {(bill as any).updatedAt && !isNaN((bill as any).updatedAt.getTime()) ? `Updated ${(bill as any).updatedAt.toLocaleDateString()}` : bill.createdAt && !isNaN(bill.createdAt.getTime()) ? `Updated ${bill.createdAt.toLocaleDateString()}` : "Imported data"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-100 text-amber-700 text-[9px] font-black uppercase tracking-wider">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Unpaid
                </span>
              </div>

              {/* Breakdown */}
              <div className="bg-zinc-50 border border-zinc-100 rounded-2xl p-3 space-y-1.5">
                {/* Rent */}
                <div className="flex justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-zinc-500 font-medium">
                    <Home className="w-3 h-3 text-zinc-300" /> Rent
                  </span>
                  <span className="font-bold text-zinc-700">{formatCurrency(bill.rent)}</span>
                </div>

                {/* Utilities */}
                {bill.utilities?.map((u, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-zinc-500 font-medium">
                      <Zap className="w-3 h-3 text-zinc-300" /> {u.name}
                      {(u.prev !== undefined || u.rate !== undefined) && (
                        <span className="text-[9px] bg-zinc-200/60 px-1.5 py-0.5 rounded-full text-zinc-400 font-normal">
                          {u.prev !== undefined && u.curr !== undefined ? `${u.prev} → ${u.curr} ` : ""}
                          {u.rate !== undefined ? `@ ${formatCurrency(u.rate)}/${u.unit || "unit"}` : u.unit || ""}
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-zinc-700">{formatCurrency(u.total)}</span>
                  </div>
                ))}

                {/* Custom Charges */}
                {bill.customCharges?.map((c, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span className="text-zinc-500 font-medium">{c.name}</span>
                    <span className="font-bold text-zinc-700">{formatCurrency(c.amount)}</span>
                  </div>
                ))}

                {/* Total */}
                <div className="flex justify-between text-xs pt-2 mt-1 border-t border-zinc-200 font-black text-amber-700">
                  <span>Total</span>
                  <span>{formatCurrency(bill.total)}</span>
                </div>

                {onPay && (
                  <div className="pt-3 mt-2 border-t border-zinc-200/50 flex justify-end">
                    <button
                      onClick={onPay}
                      className="px-4 flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-1.5 rounded-lg transition-colors shadow-sm active:scale-[0.98]"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Pay Now
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer total + dismiss */}
        <div className="px-6 py-4 bg-zinc-50 border-t border-zinc-100 flex items-center justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">Total Outstanding</p>
            <p className="text-xl font-black text-zinc-900 tabular-nums">{formatCurrency(totalUnpaid)}</p>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-xs rounded-full shadow-sm transition-all"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

function BillRow({ bill, isUnpaid, onPay }: { bill: Bill; isUnpaid: boolean; onPay?: () => void }) {
  const [open, setOpen] = useState(isUnpaid);

  return (
    <div className={`border rounded-[18px] overflow-hidden transition-all ${isUnpaid ? "border-amber-100/80 bg-white/90" : "border-zinc-100 bg-white/80"}`}>
      {/* Row Header */}
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-zinc-50/60 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isUnpaid ? "bg-amber-50 border border-amber-100" : "bg-emerald-50 border border-emerald-100"}`}>
            {isUnpaid
              ? <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
              : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            }
          </div>
          <div className="text-left">
            <p className="text-sm font-bold text-zinc-800 leading-none">
              {bill.month.toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" })}
            </p>
            <p className="text-[10px] text-zinc-400 font-medium mt-0.5 flex items-center gap-1">
              <Clock className="w-2.5 h-2.5" /> {(bill as any).updatedAt && !isNaN((bill as any).updatedAt.getTime()) ? `Updated ${(bill as any).updatedAt.toLocaleDateString()}` : bill.createdAt && !isNaN(bill.createdAt.getTime()) ? `Updated ${bill.createdAt.toLocaleDateString()}` : "Imported data"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className={`text-sm font-black tabular-nums ${isUnpaid ? "text-amber-700" : "text-zinc-700"}`}>
            {formatCurrency(bill.total)}
          </span>
          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${isUnpaid ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-emerald-50 text-emerald-600 border-emerald-100"}`}>
            {isUnpaid ? "Unpaid" : "Paid"}
          </span>
          {open ? <ChevronUp className="w-3.5 h-3.5 text-zinc-400" /> : <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />}
        </div>
      </button>

      {/* Expandable Details */}
      {open && (
        <div className={`px-4 pb-4 pt-1 border-t ${isUnpaid ? "border-amber-50" : "border-zinc-100"}`}>
          <div className="space-y-1.5 mt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-zinc-500 font-medium">
                <Home className="w-3 h-3 text-zinc-300" /> Rent
              </span>
              <span className="font-bold text-zinc-700">{formatCurrency(bill.rent)}</span>
            </div>

            {bill.utilities?.map((u, i) => (
              <div key={i} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-500 font-medium">
                  <Zap className="w-3 h-3 text-zinc-300" /> {u.name}
                  {(u.prev !== undefined || u.rate !== undefined) && (
                    <span className="text-[9px] bg-zinc-100 px-1.5 py-0.5 rounded-full text-zinc-400 font-normal">
                      {u.prev !== undefined && u.curr !== undefined ? `${u.prev} → ${u.curr} ` : ""}
                      {u.rate !== undefined ? `@ ${formatCurrency(u.rate)}/${u.unit || "unit"}` : u.unit || ""}
                    </span>
                  )}
                </span>
                <span className="font-bold text-zinc-700">{formatCurrency(u.total)}</span>
              </div>
            ))}

            {bill.customCharges?.map((c, i) => (
              <div key={i} className="flex items-center justify-between text-xs">
                <span className="text-zinc-500 font-medium">{c.name}</span>
                <span className="font-bold text-zinc-700">{formatCurrency(c.amount)}</span>
              </div>
            ))}

            <div className={`flex items-center justify-between text-xs pt-2 mt-1 border-t font-black ${isUnpaid ? "border-amber-50 text-amber-700" : "border-zinc-100 text-zinc-800"}`}>
              <span>Total</span>
              <span>{formatCurrency(bill.total)}</span>
            </div>
            
            {isUnpaid && onPay && (
              <div className="pt-3 mt-1 flex justify-end">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onPay();
                  }}
                  className="px-4 flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold py-1.5 rounded-lg transition-colors shadow-sm active:scale-[0.98]"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Pay Now
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type Props = {
  renterId: string;
  renterName: string;
  propertyName: string;
  billingDay?: number;
  daysUntilBilling: number | null;
  nextBillingDate: string | null;
  totalUnpaid: number;
  unpaidBills: Bill[];
  paidBills: Bill[];
  messenger?: string | null;
  viber?: string | null;
  paymentChannels?: PaymentChannel[];
  allowRequests: boolean;
};

export function RenterPortalClient({
  renterId, renterName, propertyName, billingDay,
  daysUntilBilling, nextBillingDate, totalUnpaid,
  unpaidBills, paidBills, messenger, viber, paymentChannels = [],
  allowRequests,
}: Props) {
  const unpaidParsed = unpaidBills.map(b => ({ ...b, month: new Date(b.month), createdAt: b.createdAt ? new Date(b.createdAt) : null, updatedAt: (b as any).updatedAt ? new Date((b as any).updatedAt) : null }));
  const paidParsed = paidBills.map(b => ({ ...b, month: new Date(b.month), createdAt: b.createdAt ? new Date(b.createdAt) : null, updatedAt: (b as any).updatedAt ? new Date((b as any).updatedAt) : null }));
  const nextDate = nextBillingDate ? new Date(nextBillingDate) : null;
  const isUrgent = daysUntilBilling !== null && daysUntilBilling <= 3;

  // Only show dialog once per 24 hours per renter
  const DIALOG_KEY = `pending_dialog_shown`;
  const THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours

  const shouldShowDialog = () => {
    if (unpaidParsed.length === 0) return false;
    try {
      const lastShown = localStorage.getItem(DIALOG_KEY);
      if (!lastShown) return true;
      return Date.now() - parseInt(lastShown, 10) > THRESHOLD_MS;
    } catch {
      return true;
    }
  };

  const [dialogOpen, setDialogOpen] = useState(() => shouldShowDialog());
  const [fabOpen, setFabOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const handleCloseDialog = () => {
    try {
      localStorage.setItem(DIALOG_KEY, Date.now().toString());
    } catch { }
    setDialogOpen(false);
  };

  const formatTimeLeft = (days: number | null) => {
    if (days === null) return "—";
    if (days === 0) return "Today";
    if (days === 1) return "1 Day";
    if (days < 7) return `${days} Days`;
    if (days < 30) {
      const weeks = Math.floor(days / 7);
      return `${weeks} Week${weeks > 1 ? "s" : ""}`;
    }
    const months = Math.floor(days / 30);
    return `${months} Month${months > 1 ? "s" : ""}`;
  };

  // Pull to refresh logic
  const [refreshing, setRefreshing] = useState(false);
  const [pullProgress, setPullProgress] = useState(0);
  const pullDist = useRef(0);
  const startY = useRef(0);
  const isPulling = useRef(false);

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (window.scrollY <= 0 && !refreshing) {
        startY.current = e.touches[0].clientY;
        isPulling.current = true;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isPulling.current || refreshing) return;

      const y = e.touches[0].clientY;
      const distance = y - startY.current;

      if (distance > 0 && window.scrollY <= 0) {
        if (e.cancelable) e.preventDefault();
        pullDist.current = Math.min(distance * 0.4, 80);
        setPullProgress(pullDist.current);
      }
    };

    const handleTouchEnd = async () => {
      if (!isPulling.current) return;
      isPulling.current = false;

      if (pullDist.current >= 60 && !refreshing) {
        setRefreshing(true);
        pullDist.current = 60;
        setPullProgress(60);

        await refreshRenterData(renterId);

        setRefreshing(false);
        pullDist.current = 0;
        setPullProgress(0);
      } else {
        pullDist.current = 0;
        setPullProgress(0);
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd);

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [refreshing, renterId]);

  useEffect(() => {
    // Prevent white bars during overscroll on mobile
    const originalBg = document.body.style.backgroundColor;
    document.body.style.backgroundColor = "#eaebed";
    return () => {
      document.body.style.backgroundColor = originalBg;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#eaebed] text-zinc-900 font-sans antialiased selection:bg-purple-100 selection:text-purple-700 relative overflow-hidden">

      {/* Pull to refresh indicator */}
      <div
        className="absolute top-0 left-0 right-0 flex justify-center items-end overflow-hidden transition-all duration-300 ease-out"
        style={{
          height: `${pullProgress}px`,
          opacity: pullProgress > 10 ? 1 : 0,
          transition: isPulling.current ? 'none' : undefined
        }}
      >
        <div className="pb-4 text-zinc-500">
          <Loader2
            className={`w-6 h-6 ${refreshing ? "animate-spin" : ""}`}
            style={{ transform: `rotate(${pullProgress * 5}deg)` }}
          />
        </div>
      </div>

      {/* Pending Bills Dialog */}
      {dialogOpen && unpaidParsed.length > 0 && (
        <PendingBillsDialog
          bills={unpaidParsed as Bill[]}
          totalUnpaid={totalUnpaid}
          onClose={handleCloseDialog}
          onPay={() => { handleCloseDialog(); setPaymentOpen(true); }}
        />
      )}

      {/* How to Pay Dialog */}
      {paymentOpen && paymentChannels.length > 0 && (
        <HowToPayDialog
          channels={paymentChannels}
          onClose={() => setPaymentOpen(false)}
          contactUrl={messenger ? (messenger.startsWith('http') ? messenger : `https://m.me/${messenger}`) : null}
        />
      )}

      {/* Public Request Modal */}
      <PublicRequestModal
        renterId={renterId}
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
      />

      <div
        className="px-4 pb-4 pt-6 md:p-6 md:pt-8 min-h-screen transition-all duration-300 ease-out"
        style={{
          transform: `translateY(${pullProgress}px)`,
          transition: isPulling.current ? 'none' : undefined
        }}
      >
        <div className="max-w-[640px] mx-auto space-y-6">
          <div className="relative overflow-hidden rounded-[20px] p-4 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.06)] border bg-white/90 border-white/80 backdrop-blur-xl">
            <div className="relative z-10 flex flex-col gap-3">

              {/* Header + Stats Inline */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-[10px] bg-zinc-900 flex items-center justify-center text-white text-sm font-black shadow-sm shrink-0">
                    {renterName.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex flex-col justify-center">
                    <h1 className="text-[15px] font-black tracking-tight text-zinc-900 leading-none">{renterName}</h1>
                    <p className="text-[10px] text-zinc-400 font-medium mt-1 flex items-center gap-1">
                      <Home className="w-3 h-3 text-zinc-300" /> {propertyName}
                    </p>
                  </div>
                </div>

                {/* Compact Stats */}
                <div className="flex items-center gap-3.5 bg-zinc-50/80 border border-zinc-100 rounded-xl px-3.5 py-2 shrink-0 mt-0.5">
                  <div className="flex flex-col items-center">
                    <span className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest">Day</span>
                    <span className="text-[14px] font-black text-zinc-800 leading-none mt-1">{billingDay || "—"}</span>
                  </div>
                  <div className="w-px h-6 bg-zinc-200" />
                  <div className="flex flex-col items-center">
                    <span className="text-[8px] font-bold text-amber-500 uppercase tracking-widest">Unpaid</span>
                    <span className="text-[14px] font-black text-amber-600 leading-none mt-1">{unpaidParsed.length}</span>
                  </div>
                  <div className="w-px h-6 bg-zinc-200" />
                  <div className="flex flex-col items-center">
                    <span className="text-[8px] font-bold text-emerald-500 uppercase tracking-widest">Paid</span>
                    <span className="text-[14px] font-black text-emerald-600 leading-none mt-1">{paidParsed.length}</span>
                  </div>
                </div>
              </div>

              {/* UTILITIES CHART */}
              <div className="pt-2 border-t border-zinc-100/80">
                <UtilityChart bills={[...unpaidParsed, ...paidParsed] as Bill[]} />
              </div>
            </div>
          </div>

          {/* ── UNPAID BILLS ── */}
          {unpaidParsed.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                <h2 className="text-xs font-black text-zinc-700 tracking-tight uppercase">Pending Bills</h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[8px] font-black uppercase tracking-wider">{unpaidParsed.length}</span>
              </div>
              <div className="space-y-2">
                {unpaidParsed.map(bill => (
                  <BillRow key={bill.id} bill={bill as Bill} isUnpaid={true} onPay={() => setPaymentOpen(true)} />
                ))}
              </div>
            </div>
          )}

          {/* ── ALL CLEAR ── */}
          {/* Intentionally hidden per user request */}

          {/* ── BILLING HISTORY ── */}
          <div className="space-y-2 pb-8">
            <div className="flex items-center gap-2 px-1">
              <Receipt className="w-3.5 h-3.5 text-zinc-400" />
              <h2 className="text-xs font-black text-zinc-700 tracking-tight uppercase">Billing History</h2>
              <span className="px-2 py-0.5 rounded-full bg-zinc-200/60 text-zinc-500 text-[8px] font-black uppercase tracking-wider">{paidParsed.length}</span>
            </div>
            <div className="space-y-2">
              {paidParsed.length > 0 ? (
                paidParsed.map(bill => (
                  <BillRow key={bill.id} bill={bill as Bill} isUnpaid={false} />
                ))
              ) : (
                <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[20px] p-6 text-center">
                  <p className="text-xs font-semibold text-zinc-400">No billing history yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── FLOATING ACTION MENU ── */}
      {/* Backdrop overlay when open */}
      {fabOpen && (
        <div
          className="fixed inset-0 bg-black/5 backdrop-blur-[2px] z-40 transition-opacity duration-300"
          onClick={() => setFabOpen(false)}
        />
      )}

      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
        <div
          className={`flex flex-col items-end gap-3 mb-4 transition-all duration-300 origin-bottom ${fabOpen ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-90 translate-y-8 pointer-events-none"}`}
        >
          {paymentChannels.length > 0 && (
            <button
              onClick={() => { setPaymentOpen(true); setFabOpen(false); }}
              className="flex items-center gap-3 bg-white px-4 py-3 rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.12)] hover:scale-105 active:scale-95 transition-all text-zinc-900 font-semibold text-[13px] border border-zinc-100 appearance-none outline-none"
            >
              How to Pay
              <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4 text-emerald-600" />
              </div>
            </button>
          )}
          {allowRequests && (
            <button
              onClick={() => { setRequestOpen(true); setFabOpen(false); }}
              className="flex items-center gap-3 bg-white px-4 py-3 rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.12)] hover:scale-105 active:scale-95 transition-all text-zinc-900 font-semibold text-[13px] border border-zinc-100 appearance-none outline-none"
            >
              Send a Request
              <div className="w-8 h-8 rounded-full bg-zinc-900 flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-4 h-4 text-white" />
              </div>
            </button>
          )}
          {messenger && (
            <a
              href={messenger.startsWith('http') ? messenger : `https://m.me/${messenger}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 bg-white px-4 py-3 rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.12)] hover:scale-105 active:scale-95 transition-all text-zinc-900 font-semibold text-[13px] border border-zinc-100 appearance-none outline-none"
            >
              Contact via Messenger
              <div className="w-8 h-8 rounded-full bg-[#0084FF]/10 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4 text-[#0084FF]" />
              </div>
            </a>
          )}
          {viber && (
            <a
              href={`viber://chat?number=${viber.replace(/[^0-9+]/g, '')}`}
              className="flex items-center gap-3 bg-white px-4 py-3 rounded-full shadow-[0_8px_30px_rgba(0,0,0,0.12)] hover:scale-105 active:scale-95 transition-all text-zinc-900 font-semibold text-[13px] border border-zinc-100 appearance-none outline-none"
            >
              Contact via Viber
              <div className="w-8 h-8 rounded-full bg-[#7360F2]/10 flex items-center justify-center shrink-0">
                <Phone className="w-4 h-4 text-[#7360F2]" />
              </div>
            </a>
          )}
        </div>

        {/* FAB Toggle */}
        <button
          onClick={() => setFabOpen(!fabOpen)}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-white shadow-[0_12px_40px_rgba(79,70,229,0.4)] transition-all duration-300 outline-none [-webkit-tap-highlight-color:transparent] hover:scale-105 active:scale-95 z-50 relative ${fabOpen ? "bg-zinc-800 rotate-45" : "bg-indigo-600 rotate-0"}`}
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}
