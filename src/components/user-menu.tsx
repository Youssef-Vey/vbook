"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Moon, Settings, Shield, Sun, User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getStoredTheme, toggleTheme, type Theme } from "@/lib/theme";

interface MeUser {
  name: string | null;
  username: string;
  avatarUrl: string | null;
  role: string | null;
}

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username || "?";
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Session-aware avatar menu (Facebook-style account menu).
 * Fetches /api/auth/me for the signed-in user's name/avatar.
 * Items: View profile, Settings, Dark/Light mode toggle, Log out.
 */
export function UserMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<MeUser | null>(null);
  const [theme, setTheme] = useState<Theme>("light");
  const [loggingOut, setLoggingOut] = useState(false);

  // Re-fetch the profile whenever the page changes or the profile is
  // updated (e.g. a new avatar saved in Settings): the header lives in the
  // app layout, so it does not remount on client-side navigation and would
  // otherwise keep showing the old avatar until a full reload.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: MeUser } | null) => {
        if (!cancelled && data?.user) setMe(data.user);
      })
      .catch(() => {
        // Menu still works without the profile fetch (Settings/Log out).
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    setTheme(getStoredTheme());
    const onProfileUpdated = () => {
      fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { user?: MeUser } | null) => {
          if (data?.user) setMe(data.user);
        })
        .catch(() => undefined);
    };
    window.addEventListener("veebook:profile-updated", onProfileUpdated);
    return () => {
      window.removeEventListener("veebook:profile-updated", onProfileUpdated);
    };
  }, []);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const profileHref = me ? `/profile/${me.username}` : "/login";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label="Account menu"
        >
          <Avatar className="h-9 w-9">
            <AvatarImage src={me?.avatarUrl ?? undefined} alt={me?.username ?? "You"} />
            <AvatarFallback>{initials(me?.name ?? null, me?.username ?? "")}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="p-0">
          <Link href={profileHref} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-accent">
            <Avatar className="h-10 w-10">
              <AvatarImage src={me?.avatarUrl ?? undefined} alt={me?.username ?? "You"} />
              <AvatarFallback>{initials(me?.name ?? null, me?.username ?? "")}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">
                {me?.name ?? me?.username ?? "Your profile"}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {me ? `@${me.username}` : "View your profile"}
              </span>
            </span>
          </Link>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={profileHref}>
            <User /> View profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        {me?.role === "ADMIN" || me?.role === "SUPER_ADMIN" ? (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <Shield /> Admin dashboard
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          onClick={() => setTheme(toggleTheme())}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => void logout()}
          disabled={loggingOut}
          className="text-destructive focus:text-destructive"
        >
          <LogOut /> {loggingOut ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
