"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const THRESHOLD = 60;
const MAX_PULL = 80;

/**
 * Pull down from the top of the page to refresh, plus a `refresh()` for a
 * button. `pull` is how far the page has been dragged, in px.
 */
export function usePullToRefresh(onRefresh: () => Promise<void>) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const busy = useRef(false);
  const startY = useRef(0);
  const distance = useRef(0);
  const pulling = useRef(false);
  const latest = useRef(onRefresh);

  useEffect(() => {
    latest.current = onRefresh;
  });

  const run = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setRefreshing(true);
    try {
      await latest.current();
    } catch {
      toast.error("Couldn't refresh. Check your connection and try again.");
    } finally {
      busy.current = false;
      distance.current = 0;
      setRefreshing(false);
      setPull(0);
    }
  }, []);

  useEffect(() => {
    const start = (e: TouchEvent) => {
      if (window.scrollY > 0 || busy.current) return;
      // A swipe inside a sheet scrolls the sheet, it isn't a pull
      if ((e.target as Element | null)?.closest?.('[role="dialog"]')) return;
      startY.current = e.touches[0].clientY;
      pulling.current = true;
    };

    const move = (e: TouchEvent) => {
      if (!pulling.current || busy.current) return;
      const delta = e.touches[0].clientY - startY.current;
      if (delta > 0 && window.scrollY <= 0) {
        if (e.cancelable) e.preventDefault();
        distance.current = Math.min(delta * 0.4, MAX_PULL);
        setDragging(true);
        setPull(distance.current);
      }
    };

    const end = () => {
      if (!pulling.current) return;
      pulling.current = false;
      setDragging(false);
      if (distance.current >= THRESHOLD) {
        setPull(THRESHOLD);
        void run();
      } else {
        distance.current = 0;
        setPull(0);
      }
    };

    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [run]);

  return { pull, dragging, refreshing, refresh: run };
}
