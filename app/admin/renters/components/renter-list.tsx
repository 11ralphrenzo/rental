"use client";

import Link from "next/link";
import { format } from "date-fns";
import {
  ExternalLink,
  FilePlus,
  Link2,
  LogOut,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  Trash2,
  TriangleAlert,
  UserCheck,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Renter } from "@/models/renter";
import { cn, getDuration, toOrdinal } from "@/lib/utils";
import { card, peso } from "../../components/dashboard-utils";
import { RenterRow } from "./renter-info";

type Actions = {
  onEdit: (renter: Renter) => void;
  onCopyLink: (renter: Renter) => void;
  onMoveOut: (row: RenterRow) => void;
  onReactivate: (row: RenterRow) => void;
  onDelete: (row: RenterRow) => void;
};

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50";
const iconButton = cn("flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900", focus);
const billLink = (renter: Renter) => `/admin/bills?action=new&renterId=${renter.id}`;

const unitLine = ({ unit }: RenterRow) =>
  unit ? [unit.name, unit.group].filter(Boolean).join(" · ") : "No unit";

const day = (date: Date | null) => (date ? format(date, "MMM d, yyyy") : "Not set");

const leaseLine = ({ start, end }: RenterRow) => `${day(start)} – ${end ? day(end) : "ongoing"}`;

const dueLine = ({ renter, nextBilling }: RenterRow) => {
  if (!renter.billing_day) return "Not set";
  return `${toOrdinal(renter.billing_day)}${nextBilling ? ` · next ${format(nextBilling, "MMM d")}` : ""}`;
};

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 text-[10px] font-bold",
        active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-zinc-200 bg-zinc-100 text-zinc-600",
      )}
    >
      <span className={cn("size-1.5 rounded-full", active ? "bg-emerald-500" : "bg-zinc-400")} aria-hidden />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function Balance({ balance }: { balance: number | null }) {
  if (balance === null) return <span className="text-zinc-400">—</span>;
  if (balance <= 0) return <span className="text-zinc-400">Nothing due</span>;
  return <span className="font-black text-amber-700">{peso(balance)}</span>;
}

function Warning({ row }: { row: RenterRow }) {
  if (!row.lease) return null;
  return (
    <p className={cn("flex items-center gap-1 text-[11px] font-bold", row.lease.over ? "text-red-700" : "text-amber-700")}>
      <TriangleAlert className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{row.lease.text}</span>
    </p>
  );
}

function ActionMenu({ row, ...actions }: { row: RenterRow } & Actions) {
  const { renter, active } = row;
  return (
    // Not modal: the dialog or drawer an item opens has to be able to take focus
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label={`Actions for ${renter.name}`} className={iconButton}>
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => actions.onEdit(renter)}>
          <Pencil className="size-3.5" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={billLink(renter)}>
            <FilePlus className="size-3.5" /> Create bill
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/admin/bills?renterId=${renter.id}`}>
            <ReceiptText className="size-3.5" /> View bills
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={`/r/${renter.id}`} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5" /> Open portal
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {active ? (
          <DropdownMenuItem onSelect={() => actions.onMoveOut(row)}>
            <LogOut className="size-3.5" /> Move out
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => actions.onReactivate(row)}>
            <UserCheck className="size-3.5" /> Reactivate
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(row)}>
          <Trash2 className="size-3.5" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CopyLink({ renter, onCopyLink }: { renter: Renter } & Pick<Actions, "onCopyLink">) {
  return (
    <button type="button" onClick={() => onCopyLink(renter)} aria-label={`Copy ${renter.name}'s portal link`} title="Copy portal link" className={iconButton}>
      <Link2 className="size-3.5" />
    </button>
  );
}

export function RenterGrid({ rows, ...actions }: { rows: RenterRow[] } & Actions) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {rows.map((row) => {
        const { renter } = row;
        const duration = row.start ? getDuration(row.start, row.end) : "-";
        return (
          <li key={renter.id} className={cn(card, "flex min-w-0 flex-col p-3")}>
            <div className="flex items-start gap-1">
              <button type="button" onClick={() => actions.onEdit(renter)} className={cn("min-w-0 flex-1 rounded text-left", focus)}>
                <h3 className="truncate text-sm font-bold">{renter.name}</h3>
                <p className="truncate text-[11px] text-zinc-500">{unitLine(row)}</p>
              </button>
              <CopyLink renter={renter} onCopyLink={actions.onCopyLink} />
              <ActionMenu row={row} {...actions} />
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <p className="truncate tabular-nums">
                <Balance balance={row.balance} />
              </p>
              <StatusBadge active={row.active} />
            </div>

            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-zinc-100 pt-2 text-[11px]">
              <dt className="text-zinc-500">Billing day</dt>
              <dd className="truncate text-right font-medium">{dueLine(row)}</dd>
              <dt className="text-zinc-500">Lease</dt>
              <dd className="truncate text-right font-medium" title={duration === "-" ? undefined : duration}>
                {leaseLine(row)}
              </dd>
              <dt className="text-zinc-500">PIN</dt>
              <dd className="text-right font-mono font-bold tracking-wider">{renter.pin_hash}</dd>
            </dl>

            <div className="mt-auto">
              <div className="pt-1">
                <Warning row={row} />
              </div>
              {row.active && row.billedThisMonth === false && (
                <Link href={billLink(renter)} className={cn("mt-1.5 flex h-7 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 text-xs font-bold hover:bg-zinc-200", focus)}>
                  <FilePlus className="size-3.5" aria-hidden />
                  Create this month&apos;s bill
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function RenterTable({ rows, ...actions }: { rows: RenterRow[] } & Actions) {
  return (
    <div className={cn(card, "p-2")}>
      <table className="w-full text-xs">
        <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="px-2 py-1.5 font-bold">Renter</th>
            <th className="hidden px-2 py-1.5 font-bold md:table-cell">Billing day</th>
            <th className="hidden px-2 py-1.5 font-bold xl:table-cell">Lease</th>
            <th className="hidden px-2 py-1.5 font-bold lg:table-cell">PIN</th>
            <th className="hidden px-2 py-1.5 font-bold sm:table-cell">Status</th>
            <th className="px-2 py-1.5 text-right font-bold">Unpaid</th>
            <th className="w-16">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-50">
          {rows.map((row) => (
            <tr key={row.renter.id} className="hover:bg-zinc-50">
              {/* w-full + max-w-0 lets long names truncate */}
              <td className="w-full max-w-0 px-2 py-1.5">
                <button type="button" onClick={() => actions.onEdit(row.renter)} className="block w-full truncate text-left font-bold hover:underline">
                  {row.renter.name}
                </button>
                <p className="truncate text-[11px] text-zinc-500">{unitLine(row)}</p>
                <Warning row={row} />
              </td>
              <td className="hidden whitespace-nowrap px-2 text-zinc-600 md:table-cell">{dueLine(row)}</td>
              <td className="hidden whitespace-nowrap px-2 text-zinc-600 xl:table-cell">{leaseLine(row)}</td>
              <td className="hidden px-2 font-mono font-bold tracking-wider lg:table-cell">{row.renter.pin_hash}</td>
              <td className="hidden px-2 sm:table-cell">
                <StatusBadge active={row.active} />
              </td>
              <td className="whitespace-nowrap px-2 text-right tabular-nums">
                <Balance balance={row.balance} />
              </td>
              <td className="pr-1">
                <div className="flex justify-end">
                  <CopyLink renter={row.renter} onCopyLink={actions.onCopyLink} />
                  <ActionMenu row={row} {...actions} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
