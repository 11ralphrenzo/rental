"use client";

import { useEffect, useMemo, useState } from "react";
import { Home, Loader2, RefreshCw } from "lucide-react";
import { Bill } from "@/models/bill";
import { PaymentChannel } from "@/models/admin";
import type { Renter } from "@/models/renter";
import { BillStatus } from "@/lib/enum";
import { cn } from "@/lib/utils";
import { refreshRenterData } from "./actions";
import { BalanceCard } from "./components/balance-card";
import { BillList } from "./components/bill-list";
import { HowToPayDialog } from "./components/how-to-pay-dialog";
import { PendingBillsDialog } from "./components/pending-bills-dialog";
import { messengerUrl, statusOf } from "./components/portal-utils";
import { PublicRequestModal } from "./components/public-request-modal";
import { RequestsSection, type PortalRequest } from "./components/requests-section";
import { TenancyCard, type Tenancy } from "./components/tenancy-card";
import { QuickActions } from "./components/quick-actions";
import { UsageSection } from "./components/usage-section";
import { usePullToRefresh } from "./components/use-pull-to-refresh";

const PAGE_BG = "#f5f5f7";

// The pending-bills reminder shows at most once a day per device
const REMINDER_KEY = "pending_dialog_shown";
const REMINDER_EVERY_MS = 24 * 60 * 60 * 1000;

type Props = {
  renterId: string;
  renterName: string;
  propertyName: string;
  billingDay?: number;
  daysUntilBilling: number | null;
  nextBillingDate: string | null;
  totalUnpaid: number;
  /** Still owed: not paid and not cancelled */
  unpaidBills: Bill[];
  /** Paid and cancelled bills */
  historyBills: Bill[];
  requests: PortalRequest[];
  tenancy: Tenancy;
  messenger?: string | null;
  viber?: string | null;
  paymentChannels?: PaymentChannel[];
  allowRequests: boolean;
};

export function RenterPortalClient({
  renterId,
  renterName,
  propertyName,
  billingDay,
  daysUntilBilling,
  nextBillingDate,
  totalUnpaid,
  unpaidBills,
  historyBills,
  requests,
  tenancy,
  messenger,
  viber,
  paymentChannels = [],
  allowRequests,
}: Props) {
  const [reminderOpen, setReminderOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);

  const { pull, dragging, refreshing, refresh } = usePullToRefresh(() =>
    refreshRenterData(renterId),
  );

  const canPay = paymentChannels.length > 0;
  const owing = unpaidBills.length > 0;
  const overdueCount = unpaidBills.filter((b) => statusOf(b) === BillStatus.OVERDUE).length;
  const nextDate = nextBillingDate ? new Date(nextBillingDate) : null;
  const firstName = renterName.trim().split(/\s+/)[0] || "there";

  // What the bill PDF prints under "Billed to"
  const billedTo = useMemo(
    () =>
      ({
        name: renterName,
        property: { name: propertyName, address: tenancy.address ?? undefined },
      }) as unknown as Renter,
    [renterName, propertyName, tenancy.address],
  );

  // Usage comes from every bill that really happened
  const usageBills = useMemo(
    () => [...unpaidBills, ...historyBills].filter((b) => statusOf(b) !== BillStatus.CANCELLED),
    [unpaidBills, historyBills],
  );

  // localStorage only exists in the browser, so the reminder is decided after
  // mounting. Deciding it during render would not match the server's HTML.
  useEffect(() => {
    if (!owing) return;
    let due = true;
    try {
      const last = localStorage.getItem(REMINDER_KEY);
      due = !last || Date.now() - parseInt(last, 10) > REMINDER_EVERY_MS;
    } catch {
      // storage blocked: show it
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (due) setReminderOpen(true);
  }, [owing]);

  const closeReminder = () => {
    try {
      localStorage.setItem(REMINDER_KEY, Date.now().toString());
    } catch {
      // storage blocked: nothing to remember
    }
    setReminderOpen(false);
  };

  // Stops white bars showing during overscroll on phones
  useEffect(() => {
    const original = document.body.style.backgroundColor;
    document.body.style.backgroundColor = PAGE_BG;
    return () => {
      document.body.style.backgroundColor = original;
    };
  }, []);

  const openPayment = () => setPaymentOpen(true);

  return (
    <div
      className="relative min-h-dvh overflow-x-hidden text-foreground antialiased"
      style={{ backgroundColor: PAGE_BG }}
    >
      {/* Pull-to-refresh indicator */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 flex items-end justify-center overflow-hidden"
        style={{ height: pull, opacity: pull > 10 ? 1 : 0 }}
      >
        <Loader2
          className={cn("mb-3 size-6 text-zinc-500", refreshing && "animate-spin")}
          style={{ transform: refreshing ? undefined : `rotate(${pull * 5}deg)` }}
        />
      </div>

      <main
        className={cn(
          "mx-auto max-w-xl space-y-4 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-8",
          !dragging && "transition-transform duration-300 ease-out",
        )}
        style={{ transform: pull ? `translateY(${pull}px)` : undefined }}
      >
        <header className="flex items-center gap-2.5">
          <div
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-950 text-sm font-semibold text-white"
          >
            {firstName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-tight">
              Hi, {firstName}
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Home className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{propertyName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            aria-label={refreshing ? "Refreshing" : "Refresh"}
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-zinc-200/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60"
          >
            <RefreshCw className={cn("size-[18px]", refreshing && "animate-spin")} aria-hidden />
          </button>
        </header>

        <BalanceCard
          totalUnpaid={totalUnpaid}
          unpaidCount={unpaidBills.length}
          overdueCount={overdueCount}
          billingDay={billingDay}
          nextBillingDate={nextDate}
          daysUntilBilling={daysUntilBilling}
          onPay={owing && canPay ? openPayment : undefined}
        />

        <QuickActions
          showPay={canPay && !owing}
          allowRequests={allowRequests}
          messenger={messenger}
          viber={viber}
          onPay={openPayment}
          onRequest={() => setRequestOpen(true)}
        />

        <UsageSection bills={usageBills} />

        <BillList unpaid={unpaidBills} history={historyBills} renter={billedTo} />

        <RequestsSection requests={requests} />

        <TenancyCard tenancy={tenancy} />
      </main>

      {/* Sheets render in a portal, so the pull transform above can't move them */}
      <PendingBillsDialog
        open={reminderOpen && owing}
        bills={unpaidBills}
        totalUnpaid={totalUnpaid}
        onClose={closeReminder}
        onPay={
          canPay
            ? () => {
                closeReminder();
                openPayment();
              }
            : undefined
        }
      />

      <HowToPayDialog
        open={paymentOpen && canPay}
        channels={paymentChannels}
        contactUrl={messenger ? messengerUrl(messenger) : null}
        onClose={() => setPaymentOpen(false)}
      />

      <PublicRequestModal
        renterId={renterId}
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
      />
    </div>
  );
}
