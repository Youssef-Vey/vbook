import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { areFriends, isBlockedBetween } from "@/lib/friends";
import { ProfileCard } from "@/components/profile-card";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

/**
 * GET /profile/[username] — public profile page.
 * Shows avatar, cover, bio, class/department, joined date, friend + post
 * counts, and the user's own posts. Privacy is honoured:
 * - PRIVATE: only the owner sees the full profile.
 * - FRIENDS: only the owner and their friends see posts.
 * - Blocked either way: the profile is not shown.
 */
export default async function ProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const session = await auth();
  const viewerId = session?.user?.id ?? null;

  const user = await db.user.findUnique({
    where: { username },
    include: { profile: true },
  });
  if (!user) notFound();

  const isOwn = viewerId === user.id;
  const blocked = viewerId
    ? await isBlockedBetween(db, viewerId, user.id)
    : false;
  if (blocked && !isOwn) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            This profile isn&apos;t available.
          </CardContent>
        </Card>
      </div>
    );
  }

  const isFriend = viewerId && !isOwn ? await areFriends(db, viewerId, user.id) : false;
  const canSeePosts =
    isOwn || user.privacy === "PUBLIC" || (user.privacy === "FRIENDS" && isFriend);

  const [postCount, friendsAsUser, friendsAsFriend, posts] = await Promise.all([
    db.post.count({ where: { authorId: user.id } }),
    db.friendship.count({ where: { userId: user.id, status: "ACCEPTED" } }),
    db.friendship.count({ where: { friendId: user.id, status: "ACCEPTED" } }),
    canSeePosts
      ? db.post.findMany({
          where: { authorId: user.id },
          include: {
            media: true,
            _count: { select: { reactions: true, comments: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
      : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <ProfileCard
        user={{
          name: user.name,
          username: user.username,
          avatarUrl: user.avatarUrl ?? user.profile?.avatarUrl ?? null,
          coverUrl: user.coverUrl ?? user.profile?.coverUrl ?? null,
          bio: user.bio ?? user.profile?.bio ?? null,
          className: user.className ?? user.profile?.className ?? null,
          department: user.department ?? user.profile?.department ?? null,
          role: user.role,
          createdAt: user.createdAt,
        }}
        counts={{ posts: postCount, friends: friendsAsUser + friendsAsFriend }}
        isOwn={isOwn}
      />

      {!canSeePosts ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {user.privacy === "PRIVATE"
              ? "This profile is private."
              : "Only friends can see this user's posts."}
          </CardContent>
        </Card>
      ) : (
        <section aria-label="Posts" className="space-y-4">
          <h2 className="text-lg font-semibold">Posts</h2>
          {posts.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                {isOwn ? "You haven't posted anything yet." : "No posts yet."}
              </CardContent>
            </Card>
          ) : (
            posts.map((post) => (
              <Card key={post.id}>
                <CardContent className="space-y-3 pt-6">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-9 w-9">
                      <AvatarImage
                        src={user.avatarUrl ?? undefined}
                        alt={user.username}
                      />
                      <AvatarFallback>
                        {(user.name ?? user.username).slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{user.name ?? user.username}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(post.createdAt).toLocaleString(undefined, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{post.content}</p>
                  {post.linkUrl ? (
                    <a
                      href={post.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate text-sm text-primary hover:underline"
                    >
                      {post.linkUrl}
                    </a>
                  ) : null}
                  {post.media.map((m) =>
                    m.type === "IMAGE" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={m.id}
                        src={m.url}
                        alt=""
                        className="max-h-96 w-full rounded-md object-cover"
                      />
                    ) : (
                      <video key={m.id} src={m.url} controls className="w-full rounded-md" />
                    ),
                  )}
                  <p className="text-xs text-muted-foreground">
                    {post._count.reactions} reactions · {post._count.comments} comments
                  </p>
                </CardContent>
              </Card>
            ))
          )}
        </section>
      )}
    </div>
  );
}
