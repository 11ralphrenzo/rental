"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { useMediaQuery } from "@/hooks/use-media-query";

type DrawerSide = "left" | "right" | "top" | "bottom";

interface DrawerDialogProps {
  className?: string;
  isOpen?: boolean;
  trigger?: React.ReactNode;
  title?: React.ReactNode;
  description?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  side?: DrawerSide;
  size?: string; // Tailwind width/height units
  variant?: "dialog" | "drawer" | undefined; // undefined = hybrid
  onClose?: () => void;
}

export const DrawerDialog: React.FC<DrawerDialogProps> = ({
  className,
  isOpen,
  trigger,
  title,
  description,
  headerRight,
  children,
  footer,
  side = "right",
  size = "80",
  variant,
  onClose,
}) => {
  const [open, setOpen] = React.useState(isOpen);
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // Decide if we should render dialog or drawer
  const useDialog =
    variant === "dialog" ? true : variant === "drawer" ? false : isDesktop;

  const drawerSizeClass = React.useMemo(() => {
    switch (side) {
      case "left":
        return `fixed inset-y-0 left-0 w-${size} max-w-full`;
      case "right":
        return `fixed inset-y-0 right-0 w-${size} max-w-full`;
      case "top":
        return `fixed inset-x-0 top-0 h-${size} max-h-full`;
      case "bottom":
        return `fixed inset-x-0 bottom-0 h-${size} max-h-full`;
      default:
        return "";
    }
  }, [side, size]);

  if (useDialog) {
    return (
      <Dialog
        open={open}
        onOpenChange={(open) => {
          setOpen(open);
          if (!open && onClose) onClose();
        }}
      >
        <DialogContent className={cn("w-fit", className)}>
          <div className="flex w-full items-center justify-between pr-12 pt-2">
            <DialogHeader className="text-left !text-left flex-1">
              {title && <DialogTitle className="text-left !text-left">{title}</DialogTitle>}
              {description && (
                <DialogDescription className="text-left !text-left">{description}</DialogDescription>
              )}
            </DialogHeader>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} onClose={onClose}>
      <DrawerContent className={cn(drawerSizeClass, className)}>
        <div className="flex w-full items-center justify-between pr-12 pt-2">
          <DrawerHeader className="text-left !text-left flex-1">
            {title && <DrawerTitle className="text-left !text-left">{title}</DrawerTitle>}
            {description && <DrawerDescription className="text-left !text-left">{description}</DrawerDescription>}
          </DrawerHeader>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>

        {children}

        {footer && <DrawerFooter>{footer}</DrawerFooter>}
      </DrawerContent>
    </Drawer>
  );
};
