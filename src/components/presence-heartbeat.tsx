"use client";

import { useEffect } from "react";
import { HEARTBEAT_INTERVAL_MS } from "@/lib/presence";

/**
 * PresenceHeartbeat — stamps the signed-in user's `lastSeenAt` so other
 * users see them as Online (polling-based presence; no socket needed).
 *
 * Mounted once in the signed-in app layout, so presence works site-wide.
 * Fires immediately on mount and at most once every 30s, only while the
 * tab is visible, and again when a hidden tab becomes visible.
 */
export function PresenceHeartbeat() {
  useEffect(() => {
    let cancelled = false;
    async function beat() {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        await fetch("/api/presence", { method: "POST" });
      } catch {
        // Best-effort: a failed heartbeat just leaves the old timestamp.
      }
    }
    void beat();
    const timer = setInterval(() => void beat(), HEARTBEAT_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
