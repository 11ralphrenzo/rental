"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, Download, RefreshCw, Search, X } from "lucide-react";
import { format } from "date-fns";
import { GetAllRequests, UpdateRequest } from "@/services/admin-requests-service";
import { GetAllProperties } from "@/services/property-service";
import { RenterRequest, RequestStatus } from "@/models/request";
import { Property } from "@/models/property";
import { cn } from "@/lib/utils";
import { card, monthKey, plural, saveCsv, toDate } from "../components/dashboard-utils";
import { Chip, Empty, Filter, Placeholder, Section, StatTile } from "../components/shared";
import { age, isOpen, STATUSES, TYPES, typeOf } from "./components/request-config";
import RequestDetail from "./components/request-detail";
import RequestList from "./components/request-list";

const GROUP_KEY = "requests_group_by";
const PAGE_SIZE = 50;

const GROUPINGS = [
  { value: "none", label: "No grouping" },
  { value: "type", label: "By type" },
  { value: "renter", label: "By renter" },
  { value: "status", label: "By status" },
];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

const STATUS_FILTERS: { value: string; label: string; matches: (r: RenterRequest) => boolean }[] = [
  { value: "open", label: "Open", matches: isOpen },
  { value: "pending", label: "New", matches: (r) => r.status === "pending" },
  { value: "seen", label: "Seen", matches: (r) => r.status === "seen" },
  { value: "resolved", label: "Resolved", matches: (r) => r.status === "resolved" },
  { value: "dismissed", label: "Dismissed", matches: (r) => r.status === "dismissed" },
  { value: "all", label: "All", matches: () => true },
];

const time = (r: RenterRequest) => toDate(r.createdAt)?.getTime() ?? 0;

const nameOf = (r: RenterRequest) => r.renterName || "Unknown renter";

const sectionOf = (r: RenterRequest, groupBy: string) =>
  groupBy === "type" ? typeOf(r).label : groupBy === "renter" ? nameOf(r) : STATUSES[r.status]?.label;

export default function Page() {
  const router = useRouter();
  const linked = useSearchParams().get("id");

  // null = not loaded yet, which is not the same as "none"
  const [requests, setRequests] = useState<RenterRequest[] | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [busy, setBusy] = useState(false);

  /** The request on screen, and the list it was opened from */
  const [viewing, setViewing] = useState<{ id: string; order: string[] } | null>(null);
  /** Notes typed but not saved, kept per request */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("open");
  const [type, setType] = useState("all");
  const [renterId, setRenterId] = useState("all");
  const [sort, setSort] = useState("newest");
  const [groupBy, setGroupBy] = useState(() => {
    // This page only renders in the browser (the admin layout sees to that)
    const saved = typeof window === "undefined" ? null : localStorage.getItem(GROUP_KEY);
    return GROUPINGS.some((g) => g.value === saved) ? saved! : "none";
  });

  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      GetAllRequests().then((res) => setRequests(res.data)),
      GetAllProperties().then((res) => setProperties(res.data)),
    ]);
    setFailed(results.some((r) => r.status === "rejected"));
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // State is only set once the requests answer, not during the effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Tenants send these at any time, so look again on returning to the tab
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const replace = useCallback((saved: RenterRequest) => {
    setRequests((list) => list?.map((r) => (r.id === saved.id ? { ...r, ...saved } : r)) ?? null);
  }, []);

  // Opening a new request counts as having seen it
  const markSeen = useCallback(
    (request: RenterRequest | undefined) => {
      if (request?.status !== "pending") return;
      UpdateRequest({ id: request.id, status: "seen" })
        .then((res) => replace(res.data))
        .catch(() => {});
    },
    [replace],
  );

  const open = (id: string, order: string[]) => {
    setViewing({ id, order });
    markSeen(requests?.find((r) => r.id === id));
  };

  // A link from the dashboard: ?id= opens that request
  useEffect(() => {
    if (!linked || !requests) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- following a link
    setViewing({ id: linked, order: [] });
    markSeen(requests.find((r) => r.id === linked));
    router.replace("/admin/requests");
  }, [linked, requests, markSeen, router]);

  const dropDraft = (id: string) =>
    setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)));

  /** Saves each one on its own, and returns those that went through */
  const patch = async (changes: { id: string; status?: RequestStatus; adminNote?: string }[]) => {
    const results = await Promise.allSettled(changes.map((change) => UpdateRequest(change)));
    const done = changes.filter((change, i) => {
      const result = results[i];
      if (result.status === "fulfilled") replace(result.value.data);
      return result.status === "fulfilled";
    });
    const missed = changes.length - done.length;
    if (missed) toast.error(`${plural(missed, "request")} could not be updated. Please try again.`);
    return done;
  };

  const changeStatus = async (targets: RenterRequest[], next: RequestStatus, fromSelection = false) => {
    const changing = targets.filter((r) => r.status !== next);
    if (changing.length === 0) return;
    setBusy(true);
    const done = await patch(
      changing.map((r) => ({
        id: r.id,
        status: next,
        // A note still being typed is saved along with the new status
        ...(drafts[r.id] !== undefined && { adminNote: drafts[r.id] }),
      })),
    );
    setBusy(false);

    const saved = new Set(done.map((d) => d.id));
    done.forEach((d) => d.adminNote !== undefined && dropDraft(d.id));
    setSelected((current) =>
      // After a bulk action only the ones that failed stay selected
      fromSelection
        ? new Set(changing.filter((r) => !saved.has(r.id)).map((r) => r.id))
        : new Set([...current].filter((id) => !saved.has(id))),
    );
    if (done.length === 0) return;

    const before = changing.filter((r) => saved.has(r.id));
    const what = before.length === 1 ? `“${before[0].subject}”` : plural(before.length, "request");
    toast.success(`${what} ${next === "pending" ? "marked as new" : next === "seen" ? "marked as seen" : next}.`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => patch(before.map((r) => ({ id: r.id, status: r.status }))),
      },
    });
  };

  const saveNote = async (request: RenterRequest) => {
    setBusy(true);
    const done = await patch([{ id: request.id, adminNote: drafts[request.id] ?? "" }]);
    setBusy(false);
    if (done.length === 0) return;
    dropDraft(request.id);
    toast.success("Note saved.");
  };

  const unitOf = (r: RenterRequest) => properties.find((p) => p.id === r.propertyId)?.name;

  const all = requests ?? [];
  const openOnes = all.filter(isOpen);
  const fresh = all.filter((r) => r.status === "pending");
  const oldest = [...openOnes].sort((a, b) => time(a) - time(b))[0];
  const resolvedNow = all.filter((r) => {
    const date = toDate(r.resolvedAt);
    return r.status === "resolved" && !!date && monthKey(date) === monthKey(new Date());
  });

  const needle = search.trim().toLowerCase();
  // Everything but the status narrows the list first, so the chip counts reflect it
  const searched = all.filter(
    (r) =>
      (type === "all" || r.type === type) &&
      (renterId === "all" || r.renterId === renterId) &&
      `${r.subject} ${r.message} ${nameOf(r)} ${unitOf(r) ?? ""}`.toLowerCase().includes(needle),
  );
  const activeFilter = STATUS_FILTERS.find((f) => f.value === status)!;
  const rows = searched
    .filter(activeFilter.matches)
    .sort((a, b) => (sort === "oldest" ? time(a) - time(b) : time(b) - time(a)));

  // "Show more" only lasts for the filters it was pressed under
  const viewKey = [status, type, renterId, needle, sort, groupBy].join("|");
  const [paging, setPaging] = useState({ viewKey, limit: PAGE_SIZE });
  const limit = paging.viewKey === viewKey ? paging.limit : PAGE_SIZE;
  const visible = rows.slice(0, limit);

  const sections =
    groupBy === "none"
      ? []
      : [...new Set(visible.map((r) => sectionOf(r, groupBy)))].map((name) => ({
          name,
          total: rows.filter((r) => sectionOf(r, groupBy) === name).length,
          items: visible.filter((r) => sectionOf(r, groupBy) === name),
        }));

  // Only what matches the filters can be acted on
  const chosen = rows.filter((r) => selected.has(r.id));

  const current = viewing && all.find((r) => r.id === viewing.id);
  const position = viewing ? viewing.order.indexOf(viewing.id) : -1;
  const step = (offset: number) => {
    const id = position >= 0 ? viewing!.order[position + offset] : undefined;
    return id ? () => open(id, viewing!.order) : undefined;
  };

  const renterOptions = [
    { value: "all", label: "All renters" },
    ...[...new Map(all.map((r) => [r.renterId, nameOf(r)]))]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label })),
  ];

  const filtered = !!needle || type !== "all" || renterId !== "all" || status !== "open";
  const clearFilters = () => {
    setSearch("");
    setType("all");
    setRenterId("all");
    setStatus("open");
  };
  const toggle = (next: string) => setStatus(status === next ? "open" : next);

  const listProps = {
    unitName: unitOf,
    selected,
    onSelect: (id: string) =>
      setSelected((now) => {
        const next = new Set(now);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    onOpen: (id: string) => open(id, rows.map((r) => r.id)),
    onResolve: (request: RenterRequest) => changeStatus([request], "resolved"),
  };

  const exportCsv = (list: RenterRequest[]) =>
    saveCsv("requests", [
      ["Sent", "Renter", "Unit", "Type", "Subject", "Message", "Status", "Resolved", "Private note"],
      ...list.map((r) => {
        const date = (value: unknown) => {
          const parsed = toDate(value);
          return parsed ? format(parsed, "yyyy-MM-dd HH:mm") : "";
        };
        return [
          date(r.createdAt),
          nameOf(r),
          unitOf(r) ?? "",
          typeOf(r).label,
          r.subject,
          r.message,
          STATUSES[r.status]?.label ?? r.status,
          r.status === "resolved" ? date(r.resolvedAt) : "",
          r.adminNote ?? "",
        ];
      }),
    ]);

  return (
    <div className="mx-auto w-full max-w-[1520px] space-y-3 pb-4 text-zinc-900">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto px-1">
          <h1 className="text-xl font-black leading-tight tracking-tight">Requests</h1>
          <p className="text-xs font-medium text-zinc-500">
            {requests ? plural(requests.length, "request") : "Messages from your tenants"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRefreshing(true);
            load();
          }}
          disabled={refreshing}
          aria-label="Refresh"
          title="Refresh"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-60"
        >
          <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
        </button>
        <button
          type="button"
          onClick={() => exportCsv(rows)}
          disabled={rows.length === 0}
          aria-label="Export these requests as CSV"
          title="Export these requests as CSV"
          className="flex size-8 items-center justify-center rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40"
        >
          <Download className="size-3.5" />
        </button>
      </div>

      {failed && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4" aria-hidden />
            Some data couldn&apos;t be loaded.
          </span>
          <button
            type="button"
            onClick={load}
            className="rounded-lg bg-red-800 px-3 py-1 font-bold text-white hover:bg-red-900"
          >
            Try again
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="New"
          value={requests && String(fresh.length)}
          detail={requests && "not opened yet"}
          failed={failed}
          active={status === "pending"}
          onClick={() => toggle("pending")}
          dark
        />
        <StatTile
          label="Open"
          value={requests && String(openOnes.length)}
          detail={requests && "waiting on you"}
          failed={failed}
          onClick={() => setStatus("open")}
        />
        <StatTile
          label="Longest wait"
          value={requests && (oldest ? (age(oldest) ?? "—") : "None")}
          detail={requests && (oldest ? nameOf(oldest) : "Nothing is waiting")}
          failed={failed}
          onClick={oldest ? () => open(oldest.id, [oldest.id]) : undefined}
        />
        <StatTile
          label="Resolved this month"
          value={requests && String(resolvedNow.length)}
          detail={requests && `of ${plural(all.length, "request")} in total`}
          failed={failed}
          active={status === "resolved"}
          onClick={() => toggle("resolved")}
        />
      </div>

      <div className={cn(card, "flex flex-wrap items-center gap-2 p-2")}>
        <label className="flex h-8 min-w-40 flex-1 items-center gap-1.5 rounded-lg border border-zinc-200 px-2 focus-within:border-zinc-400 sm:max-w-64">
          <Search className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Subject, message or renter"
            aria-label="Search requests"
            className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X className="size-3.5 text-zinc-400" />
            </button>
          )}
        </label>

        <Filter
          label="Type"
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: "All types" },
            ...Object.entries(TYPES).map(([value, t]) => ({ value, label: t.label })),
          ]}
        />
        <Filter label="Renter" value={renterId} onChange={setRenterId} options={renterOptions} />
        <Filter label="Sort by" value={sort} onChange={setSort} options={SORTS} />
        <Filter
          label="Group by"
          value={groupBy}
          onChange={(next) => {
            setGroupBy(next);
            localStorage.setItem(GROUP_KEY, next);
          }}
          options={GROUPINGS}
        />

        <div className="flex w-full gap-1.5 overflow-x-auto">
          {STATUS_FILTERS.map((option) => {
            const count = searched.filter(option.matches).length;
            return (
              <Chip key={option.value} active={status === option.value} count={count} onClick={() => setStatus(option.value)}>
                {option.label}
              </Chip>
            );
          })}
          {filtered && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-7 shrink-0 px-2 text-xs font-bold text-zinc-500 underline hover:text-zinc-900"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg">
          <span className="mr-auto font-bold">{chosen.length} selected</span>
          {[
            chosen.length < rows.length && { label: `Select all ${rows.length}`, run: () => setSelected(new Set(rows.map((r) => r.id))) },
            chosen.some(isOpen) && { label: "Resolve", run: () => changeStatus(chosen.filter(isOpen), "resolved", true) },
            chosen.some(isOpen) && { label: "Dismiss", run: () => changeStatus(chosen.filter(isOpen), "dismissed", true) },
            { label: "Export", run: () => exportCsv(chosen) },
            { label: "Clear", run: () => setSelected(new Set()) },
          ].map(
            (action) =>
              action && (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.run}
                  disabled={busy}
                  className="rounded-lg bg-white/10 px-2.5 py-1 font-bold hover:bg-white/20 disabled:opacity-50"
                >
                  {action.label}
                </button>
              ),
          )}
        </div>
      )}

      {!requests ? (
        <Placeholder failed={failed} className="h-48" />
      ) : rows.length === 0 ? (
        <div className={cn(card, "py-6")}>
          <Empty>
            {requests.length === 0
              ? "No requests yet. Tenants can send them from their portal link."
              : filtered
                ? "No requests match these filters."
                : "Nothing is waiting on you."}
          </Empty>
          {requests.length > 0 && (
            <button
              type="button"
              onClick={filtered ? clearFilters : () => setStatus("all")}
              className="mx-auto block rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700"
            >
              {filtered ? "Clear filters" : "See past requests"}
            </button>
          )}
        </div>
      ) : groupBy === "none" ? (
        <RequestList requests={visible} {...listProps} />
      ) : (
        sections.map((section) => (
          <Section key={`${groupBy}:${section.name}`} name={section.name} summary={plural(section.total, "request")}>
            <RequestList requests={section.items} {...listProps} />
          </Section>
        ))
      )}

      {rows.length > visible.length && (
        <button
          type="button"
          onClick={() => setPaging({ viewKey, limit: limit + PAGE_SIZE })}
          className="mx-auto block rounded-lg border border-zinc-200 bg-white px-4 py-1.5 text-xs font-bold hover:bg-zinc-50"
        >
          Show more ({rows.length - visible.length} left)
        </button>
      )}

      {current && (
        <RequestDetail
          key={current.id}
          request={current}
          unit={unitOf(current)}
          note={drafts[current.id] ?? current.adminNote ?? ""}
          onNoteChange={(note) => {
            if (note === (current.adminNote ?? "")) dropDraft(current.id);
            else setDrafts((now) => ({ ...now, [current.id]: note }));
          }}
          onSaveNote={() => saveNote(current)}
          onStatusChange={(next) => changeStatus([current], next)}
          onPrevious={step(-1)}
          onNext={step(1)}
          busy={busy}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
