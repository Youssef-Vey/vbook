import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface ProfileCardUser {
  name: string | null;
  username: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  className: string | null;
  department: string | null;
  role: string;
  /** Game points (see /games leaderboard). */
  points?: number;
  createdAt: Date | string;
}

function initials(name: string | null, username: string): string {
  const source = name?.trim() || username;
  return source
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Profile header: cover, avatar, bio, branch, counts.
 * `actions` renders next to "Edit profile" — e.g. the friend/message
 * buttons (ProfileActions) on someone else's profile. */
export function ProfileCard({
  user,
  counts,
  isOwn,
  actions,
}: {
  user: ProfileCardUser;
  counts: { posts: number; friends: number };
  isOwn: boolean;
  actions?: ReactNode;
}) {
  const joined =
    user.createdAt instanceof Date
      ? user.createdAt
      : new Date(user.createdAt);
  return (
    <Card className="overflow-hidden">
      <div className="relative h-44 bg-muted sm:h-56">
        {user.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.coverUrl}
            alt={`${user.username} cover`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-r from-primary/40 via-muted to-primary/30" />
        )}
      </div>
      <CardContent className="pt-0">
        <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
          <Avatar className="h-24 w-24 border-4 border-card sm:h-28 sm:w-28">
            <AvatarImage src={user.avatarUrl ?? undefined} alt={user.username} />
            <AvatarFallback className="text-2xl">
              {initials(user.name, user.username)}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {isOwn ? (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href="/settings">Edit profile</Link>
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-3">
          <h1 className="text-2xl font-bold sm:text-3xl">{user.name ?? user.username}</h1>
          <p className="text-sm text-muted-foreground">@{user.username}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="secondary">{user.role}</Badge>
            {user.department ? (
              <Badge variant="outline">{user.department}</Badge>
            ) : null}
            <Badge variant="outline" title="Game points">
              ⭐ {user.points ?? 0} pts
            </Badge>
          </div>
          {user.bio ? <p className="mt-3 whitespace-pre-wrap text-sm">{user.bio}</p> : null}
          <p className="mt-3 text-xs text-muted-foreground">
            Joined{" "}
            {joined.toLocaleDateString(undefined, {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
          <div className="mt-3 flex gap-6 text-sm">
            <span>
              <strong>{counts.friends}</strong>{" "}
              <span className="text-muted-foreground">friends</span>
            </span>
            <span>
              <strong>{counts.posts}</strong>{" "}
              <span className="text-muted-foreground">posts</span>
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
