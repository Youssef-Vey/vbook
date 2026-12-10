"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

export type NavCounts = {
  unreadMessages: number;
  pendingFriendRequests: number;
  unreadNotifications: number;
};

const EMPTY: NavCounts = {
  unreadMessages: 0,
  pendingFriendRequests: 0,
  unreadNotifications: 0,
};

const POLL_MS = 30000;

/**
 * Shared nav-counts store (module-level, one poller for the whole page).
 *
 * Both the desktop AppNav and the mobile BottomNav are mounted at once
 * (one is hidden with CSS), so a plain per-component fetch would poll
 * /api/nav-counts twice. Instead the first subscriber starts a single
 * 30s interval — the same cadence as NotificationBell — and every
 * subscriber reads the same cached counts via useSyncExternalStore.
 * The interval stops when the last subscriber unmounts.
 */
let counts: NavCounts = EMPTY;
let listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inFlight = false;

function emit() {
  listeners.forEach((listener) => listener());
}

async function fetchCounts() {
  if (inFlight) return;
  inFlight = true;
  try {
    const res = await fetch("/api/nav-counts");
    if (!res.ok) return;
    const data: Partial<NavCounts> = await res.json();
    const next: NavCounts = {
      unreadMessages:
        typeof data.unreadMessages === "number" ? data.unreadMessages : 0,
      pendingFriendRequests:
        typeof data.pendingFriendRequests === "number"
          ? data.pendingFriendRequests
          : 0,
      unreadNotifications:
        typeof data.unreadNotifications === "number"
          ? data.unreadNotifications
          : 0,
    };
    if (
      next.unreadMessages !== counts.unreadMessages ||
      next.pendingFriendRequests !== counts.pendingFriendRequests ||
      next.unreadNotifications !== counts.unreadNotifications
    ) {
      counts = next;
      emit();
    }
  } catch {
    // Nav badges are non-critical; a failed poll just leaves the old counts.
  } finally {
    inFlight = false;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    void fetchCounts();
    timer = setInterval(() => void fetchCounts(), POLL_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): NavCounts {
  return counts;
}

/** Badge counts for the header nav. Refetches on mount, every 30s, and whenever the page changes. */
export function useNavCounts(): NavCounts {
  const pathname = usePathname();
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void fetchCounts();
  }, [pathname]);
  return value;
}

/** Force a refetch (e.g. after an action that changes a count). */
export function refreshNavCounts() {
  void fetchCounts();
}
