import { Badge } from "@/components/ui/badge";

/**
 * Badge label for a nav count: null when there is nothing to show,
 * "99+" above 99. Pure — unit-tested in nav-badge.test.ts.
 */
export function formatBadgeCount(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

/**
 * Count badge for a nav icon. Same Badge, same positioning and same
 * "99+" cap as the NotificationBell badge, so every badge in the header
 * looks identical. Renders nothing when the count is 0.
 * Must sit inside a `relative` wrapper around the icon.
 */
export function NavBadge({ count }: { count: number }) {
  const label = formatBadgeCount(count);
  if (label === null) return null;
  return (
    <Badge className="absolute -end-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold ring-2 ring-card">
      {label}
    </Badge>
  );
}
