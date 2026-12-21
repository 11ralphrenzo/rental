"use client";

import { format } from "date-fns";
import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  FilePlus,
  Link2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";
import { BillStatusOptions, billStatusStyle, cn } from "@/lib/utils";
import { card, isUnpaid, peso, statusOf, toDate } from "../../components/dashboard-utils";

type Actions = {
  selected: Set<string>;
  onSelect: (bill: Bill) => void;
  onEdit: (bill: Bill) => void;
  onStatusChange: (bill: Bill, status: BillStatus) => void;
  onMarkPaid: (bill: Bill) => void;
  onPdf: (bill: Bill, action: "view" | "download") => void;
  onNewFor: (renterId: string) => void;
  onDelete: (bill: Bill) => void;
};

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50";

export const billName = (bill: Bill) => bill.renter?.name || "Unknown renter";
const unitName = (bill: Bill) => bill.renter?.property?.name || "No unit";
const billDate = (bill: Bill) => {
  const date = toDate(bill.month);
  return date ? format(date, "MMM d, yyyy") : "No date";
};
const sum = (values: number[] = []) => values.reduce((total, value) => total + (value || 0), 0);
const utilitiesOf = (bill: Bill) => sum(bill.utilities?.map((u) => u.total));
const otherOf = (bill: Bill) => sum(bill.customCharges?.map((c) => c.amount));

function Checkbox({ bill, selected, onSelect }: { bill: Bill } & Pick<Actions, "selected" | "onSelect">) {
  return (
    <input
      type="checkbox"
      checked={selected.has(bill.id)}
      onChange={() => onSelect(bill)}
      aria-label={`Select ${billName(bill)}'s bill of ${billDate(bill)}`}
      className="size-3.5 shrink-0 cursor-pointer accent-zinc-900"
    />
  );
}

function StatusMenu({ bill, onStatusChange }: { bill: Bill } & Pick<Actions, "onStatusChange">) {
  const status = statusOf(bill);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Status of ${billName(bill)}'s bill: ${status.toLowerCase()}. Change`}
        className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-2 text-[11px] font-bold capitalize", billStatusStyle[status], focus)}
      >
        {status.toLowerCase()}
        <ChevronDown className="size-3 opacity-60" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={status} onValueChange={(value) => onStatusChange(bill, value as BillStatus)}>
          {BillStatusOptions.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} className="text-xs capitalize">
              {option.toLowerCase()}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const copyPortalLink = async (renterId: string) => {
  const url = `${window.location.origin}/r/${renterId}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Portal link copied to clipboard!");
  } catch {
    toast.error(`Couldn't copy. The link is ${url}`, { duration: 15000 });
  }
};

function ActionMenu({ bill, ...actions }: { bill: Bill } & Actions) {
  return (
    // Not modal: the dialog or drawer an item opens has to be able to take focus
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label={`Actions for ${billName(bill)}'s bill`} className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100", focus)}>
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => actions.onEdit(bill)}>
          <Pencil className="size-3.5" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onPdf(bill, "view")}>
          <Eye className="size-3.5" /> View PDF
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onPdf(bill, "download")}>
          <Download className="size-3.5" /> Download PDF
        </DropdownMenuItem>
        {bill.renter && (
          <>
            <DropdownMenuItem onSelect={() => actions.onNewFor(bill.renterId)}>
              <FilePlus className="size-3.5" /> New bill for renter
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={`/r/${bill.renterId}`} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> Open renter portal
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => copyPortalLink(bill.renterId)}>
              <Link2 className="size-3.5" /> Copy portal link
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(bill)}>
          <Trash2 className="size-3.5" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PayButton({ bill, onMarkPaid }: { bill: Bill } & Pick<Actions, "onMarkPaid">) {
  return (
    <button
      type="button"
      onClick={() => onMarkPaid(bill)}
      aria-label={`Mark ${billName(bill)}'s bill as paid`}
      title="Mark as paid"
      className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-700", focus)}
    >
      <Check className="size-3.5" />
    </button>
  );
}

export function BillGrid({ bills, ...actions }: { bills: Bill[] } & Actions) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {bills.map((bill) => {
        const items = [
          { name: "Rent", amount: bill.rent || 0 },
          ...(bill.utilities ?? []).map((u) => ({ name: u.name, amount: u.total || 0 })),
          ...(bill.customCharges ?? []).map((c) => ({ name: c.name, amount: c.amount || 0 })),
        ].filter((item) => item.amount !== 0);
        return (
          <li key={bill.id} className={cn(card, "flex min-w-0 flex-col p-3", actions.selected.has(bill.id) && "ring-2 ring-zinc-900")}>
            <div className="flex items-start gap-2">
              <span className="flex h-5 items-center">
                <Checkbox bill={bill} {...actions} />
              </span>
              <button type="button" onClick={() => actions.onEdit(bill)} className={cn("min-w-0 flex-1 rounded text-left", focus)}>
                <h3 className="truncate text-sm font-bold">{billName(bill)}</h3>
                <p className="truncate text-[11px] text-zinc-500">
                  {unitName(bill)} · {billDate(bill)}
                </p>
              </button>
              <ActionMenu bill={bill} {...actions} />
            </div>

            <dl className="mt-2 space-y-0.5 text-[11px]">
              {items.map((item, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <dt className="truncate text-zinc-500">{item.name}</dt>
                  <dd className="font-medium tabular-nums">{peso(item.amount)}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-auto pt-2">
              <div className="flex items-center gap-2 border-t border-zinc-100 pt-2">
                <p className="mr-auto truncate text-base font-black tabular-nums">{peso(bill.total || 0)}</p>
                <StatusMenu bill={bill} onStatusChange={actions.onStatusChange} />
                {isUnpaid(bill) && <PayButton bill={bill} onMarkPaid={actions.onMarkPaid} />}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function BillTable({ bills, ...actions }: { bills: Bill[] } & Actions) {
  return (
    <div className={cn(card, "p-2")}>
      <table className="w-full text-xs">
        <thead className="border-b border-zinc-100 text-left text-[10px] uppercase tracking-wider text-zinc-500">
          <tr>
            <th className="w-6 px-1">
              <span className="sr-only">Select</span>
            </th>
            <th className="px-2 py-1.5 font-bold">Renter</th>
            <th className="hidden px-2 py-1.5 font-bold md:table-cell">Date</th>
            <th className="hidden px-2 py-1.5 text-right font-bold xl:table-cell">Rent</th>
            <th className="hidden px-2 py-1.5 text-right font-bold xl:table-cell">Utilities</th>
            <th className="hidden px-2 py-1.5 text-right font-bold xl:table-cell">Other</th>
            <th className="px-2 py-1.5 text-right font-bold">Total</th>
            <th className="hidden px-2 py-1.5 font-bold sm:table-cell">Status</th>
            <th className="w-16">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-50">
          {bills.map((bill) => (
            <tr key={bill.id} className={cn("hover:bg-zinc-50", actions.selected.has(bill.id) && "bg-zinc-100")}>
              <td className="px-1">
                <Checkbox bill={bill} {...actions} />
              </td>
              {/* w-full + max-w-0 lets long names truncate */}
              <td className="w-full max-w-0 px-2 py-1.5">
                <button type="button" onClick={() => actions.onEdit(bill)} className="block w-full truncate text-left font-bold hover:underline">
                  {billName(bill)}
                </button>
                <p className="truncate text-[11px] text-zinc-500">
                  {unitName(bill)}
                  <span className="md:hidden"> · {billDate(bill)}</span>
                </p>
              </td>
              <td className="hidden whitespace-nowrap px-2 text-zinc-600 md:table-cell">{billDate(bill)}</td>
              <td className="hidden whitespace-nowrap px-2 text-right tabular-nums text-zinc-600 xl:table-cell">{peso(bill.rent || 0)}</td>
              <td className="hidden whitespace-nowrap px-2 text-right tabular-nums text-zinc-600 xl:table-cell">{peso(utilitiesOf(bill))}</td>
              <td className="hidden whitespace-nowrap px-2 text-right tabular-nums text-zinc-600 xl:table-cell">{peso(otherOf(bill))}</td>
              <td className="whitespace-nowrap px-2 text-right font-bold tabular-nums">
                {peso(bill.total || 0)}
                <div className="mt-0.5 flex justify-end sm:hidden">
                  <StatusMenu bill={bill} onStatusChange={actions.onStatusChange} />
                </div>
              </td>
              <td className="hidden px-2 sm:table-cell">
                <StatusMenu bill={bill} onStatusChange={actions.onStatusChange} />
              </td>
              <td className="pr-1">
                <div className="flex items-center justify-end gap-1">
                  {isUnpaid(bill) && <PayButton bill={bill} onMarkPaid={actions.onMarkPaid} />}
                  <ActionMenu bill={bill} {...actions} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
