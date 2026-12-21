import {
  CreditCard,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { messengerUrl, surface, viberUrl } from "./portal-utils";

type Action = {
  key: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Tinted tile behind the icon */
  tone: string;
} & ({ onClick: () => void; href?: never } | { href: string; onClick?: never });

type QuickActionsProps = {
  /** Offered here only when the balance card isn't already offering it */
  showPay: boolean;
  allowRequests: boolean;
  messenger?: string | null;
  viber?: string | null;
  onPay: () => void;
  onRequest: () => void;
};

export function QuickActions({
  showPay,
  allowRequests,
  messenger,
  viber,
  onPay,
  onRequest,
}: QuickActionsProps) {
  const actions: Action[] = [];

  if (showPay) {
    actions.push({
      key: "pay",
      label: "How to pay",
      hint: "Accounts and QR codes",
      icon: CreditCard,
      tone: "bg-emerald-50 text-emerald-600",
      onClick: onPay,
    });
  }
  if (allowRequests) {
    actions.push({
      key: "request",
      label: "Request",
      hint: "Repairs, questions, early payment",
      icon: MessageSquarePlus,
      tone: "bg-zinc-100 text-zinc-700",
      onClick: onRequest,
    });
  }
  if (messenger) {
    actions.push({
      key: "messenger",
      label: "Messenger",
      hint: "Chat with your landlord",
      icon: MessageCircle,
      tone: "bg-[#0084FF]/10 text-[#0069cc]",
      href: messengerUrl(messenger),
    });
  }
  if (viber) {
    actions.push({
      key: "viber",
      label: "Viber",
      hint: "Chat with your landlord",
      icon: Phone,
      tone: "bg-[#7360F2]/10 text-[#5b49d6]",
      href: viberUrl(viber),
    });
  }

  if (actions.length === 0) return null;

  const tile = cn(
    surface,
    "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-2.5 text-center outline-none transition",
    "hover:ring-black/10 active:scale-[0.97] focus-visible:ring-[3px] focus-visible:ring-ring/50",
  );

  const body = (action: Action) => (
    <>
      <span
        className={cn("flex size-8 items-center justify-center rounded-lg", action.tone)}
      >
        <action.icon className="size-[18px]" aria-hidden />
      </span>
      <span className="text-xs font-semibold leading-none text-foreground">{action.label}</span>
    </>
  );

  return (
    <nav
      aria-label="Quick actions"
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}
    >
      {actions.map((action) =>
        action.href ? (
          <a
            key={action.key}
            href={action.href}
            title={action.hint}
            // viber:// hands off to the app; only web links get a new tab
            {...(action.href.startsWith("http")
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className={tile}
          >
            {body(action)}
          </a>
        ) : (
          <button
            key={action.key}
            type="button"
            title={action.hint}
            onClick={action.onClick}
            className={tile}
          >
            {body(action)}
          </button>
        ),
      )}
    </nav>
  );
}
