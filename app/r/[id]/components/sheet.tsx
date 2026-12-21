"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Leading icon tile in the header */
  icon?: React.ReactNode;
  /** A back button; when given it takes the place of the icon tile */
  back?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
};

/**
 * A bottom sheet on phones and a centred dialog from `sm` up. Radix handles the
 * focus trap, scroll lock, Escape and the ARIA wiring.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  icon,
  back,
  children,
  footer,
  className,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          className={cn(
            "fixed z-50 flex max-h-[88dvh] flex-col overflow-hidden bg-card outline-none",
            // phone: docked to the bottom edge
            "inset-x-0 bottom-0 rounded-t-[28px] data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
            // sm and up: centred card
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:data-[state=closed]:slide-out-to-bottom-4 sm:data-[state=open]:slide-in-from-bottom-4 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
            "shadow-[0_24px_64px_-12px_rgba(0,0,0,0.3)] duration-300 motion-reduce:animate-none",
            className,
          )}
        >
          {/* grab handle, phones only */}
          <div className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-zinc-300 sm:hidden" aria-hidden />

          <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4 sm:pt-5">
            {back}
            {icon && !back && (
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-foreground">
                {icon}
              </div>
            )}
            <div className="min-w-0 flex-1 pt-0.5">
              <Dialog.Title className="text-lg font-semibold leading-tight tracking-tight text-foreground">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Close"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground outline-none transition-colors hover:bg-zinc-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>

          {footer && (
            <div className="shrink-0 border-t border-border bg-muted/40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
              {footer}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
