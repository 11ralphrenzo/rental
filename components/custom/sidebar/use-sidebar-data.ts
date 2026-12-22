"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { DATA_CHANGED } from "@/lib/axios";
import { BillStatus } from "@/lib/enum";
import { GetAllRequests } from "@/services/admin-requests-service";
import { GetAllBills } from "@/services/bills-service";
import { GetAllRenters } from "@/services/renter-service";
import { GetAllConnections, GetAllMainBills } from "@/services/connection-service";
import { Reading, readingsDue } from "@/app/admin/utilities/components/connections";
import { statusOf } from "@/app/admin/components/dashboard-utils";
import { billingDue, Due } from "./billing-due";

/** Runs `load` after something matching `paths` is saved anywhere in the app */
function useReloadOnSave(paths: RegExp, load: () => void) {
  useEffect(() => {
    // Several saves in a row only need one reload
    let timer: ReturnType<typeof setTimeout>;
    const onSave = (event: Event) => {
      if (!paths.test((event as CustomEvent<string>).detail ?? "")) return;
      clearTimeout(timer);
      timer = setTimeout(load, 300);
    };
    window.addEventListener(DATA_CHANGED, onSave);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(DATA_CHANGED, onSave);
    };
  }, [paths, load]);
}

const REQUESTS = /requests/;
const BILLING = /bills|renters|properties/;
const METERS = /connections|main-bills/;

/** The counts and reminders shown in the admin sidebar */
export function useSidebarData() {
  const pathname = usePathname();
  const [newRequests, setNewRequests] = useState(0);
  // null until loaded, so that "nothing due" isn't claimed too early
  const [billing, setBilling] = useState<{ overdue: number; due: Due[] } | null>(null);

  const [readings, setReadings] = useState<Reading[] | null>(null);

  const loadRequests = useCallback(() => {
    GetAllRequests()
      .then((res) => setNewRequests(res.data.filter((r) => r.status === "pending").length))
      .catch(() => {});
  }, []);

  const loadBilling = useCallback(() => {
    Promise.all([GetAllRenters(), GetAllBills()])
      .then(([renters, bills]) =>
        setBilling({
          overdue: bills.data.filter((b) => statusOf(b) === BillStatus.OVERDUE).length,
          due: billingDue(renters.data, bills.data),
        }),
      )
      .catch(() => {});
  }, []);

  const loadReadings = useCallback(() => {
    Promise.all([GetAllConnections(), GetAllMainBills()])
      .then(([connections, papers]) => setReadings(readingsDue(connections.data, papers.data)))
      .catch(() => {});
  }, []);

  // Tenants send requests at any time, so these are recounted on every page
  useEffect(() => loadRequests(), [pathname, loadRequests]);
  // Bills only change when saved here, so they are fetched once
  useEffect(() => loadBilling(), [loadBilling]);
  useEffect(() => loadReadings(), [loadReadings]);

  useReloadOnSave(REQUESTS, loadRequests);
  useReloadOnSave(BILLING, loadBilling);
  useReloadOnSave(METERS, loadReadings);

  return { newRequests, billing, readings };
}
