import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { card } from "./dashboard-utils";

export function PanelHeader({
  title,
  href,
  action,
  children,
}: {
  title: string;
  href?: string;
  action?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-bold tracking-tight">{title}</h2>
      {children}
      {href && (
        <Link
          href={href}
          className="flex items-center gap-0.5 text-xs font-bold text-zinc-500 hover:text-zinc-900"
        >
          {action}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}

export function Placeholder({
  failed,
  className,
}: {
  failed: boolean;
  className: string;
}) {
  if (failed) return <Empty>Not available.</Empty>;
  return <Skeleton className={cn("w-full rounded-xl", className)} />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-5 text-center text-xs font-medium text-zinc-500">
      {children}
    </p>
  );
}

export function Chip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-primary/50",
        active
          ? "bg-zinc-900 text-white"
          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
      )}
    >
      {children}
      <span className={cn("tabular-nums", active ? "text-zinc-400" : "text-zinc-500")}>
        {count}
      </span>
    </button>
  );
}

export function StatTile({
  label,
  value,
  detail,
  progress,
  failed,
  active,
  onClick,
  dark,
}: {
  label: string;
  value?: string | null;
  detail?: string | null;
  progress?: number;
  failed: boolean;
  active?: boolean;
  onClick?: () => void;
  dark?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick && { type: "button" as const, onClick, "aria-pressed": active })}
      className={cn(
        card,
        "flex min-w-0 flex-col justify-start px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50",
        dark &&
          "border-zinc-950 bg-zinc-950 bg-[radial-gradient(circle_at_90%_0%,color-mix(in_oklab,var(--primary)_45%,transparent),transparent_60%)] text-white",
        active && "ring-2 ring-primary",
      )}
    >
      <span
        className={cn(
          "block truncate text-[11px] font-bold",
          dark ? "text-zinc-300" : "text-zinc-500",
        )}
      >
        {label}
      </span>
      {value != null ? (
        <>
          <span className="block truncate text-lg font-black leading-7 tracking-tight sm:text-xl">
            {value}
          </span>
          <span
            className={cn(
              "block text-[11px] font-medium leading-4",
              dark ? "text-zinc-400" : "text-zinc-500",
            )}
          >
            {detail}
          </span>
          {progress !== undefined && (
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
              <span
                className="block h-full rounded-full bg-emerald-500"
                style={{ width: `${progress}%` }}
              />
            </span>
          )}
        </>
      ) : failed ? (
        <span className="block text-xl font-black leading-7">—</span>
      ) : (
        <Skeleton className={cn("mt-1 h-10", dark && "bg-white/10")} />
      )}
    </Tag>
  );
}

/** A collapsible group of units */
export function Section({
  name,
  summary,
  action,
  children,
}: {
  name: string;
  summary: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <details open className="group/section relative">
      <summary className="mb-2 flex cursor-pointer list-none items-center gap-2 px-1 pr-20 text-sm font-bold [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-zinc-400 transition-transform group-open/section:rotate-90" aria-hidden />
        <span className="max-w-[70%] shrink-0 truncate">{name}</span>
        <span className="truncate text-xs font-medium text-zinc-500">{summary}</span>
      </summary>
      {/* Outside <summary>, so pressing it doesn't also collapse the group */}
      {action && <div className="absolute right-1 top-0">{action}</div>}
      {children}
    </details>
  );
}

/** A compact dropdown for a filter bar */
export function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={label} className="rounded-lg text-xs font-bold">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
