import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { areFriends, findFriendRequestBetween, isBlockedBetween } from "@/lib/friends";
import { postInclude, serializePosts } from "@/lib/api";
import { ProfileCard } from "@/components/profile-card";
import { ProfileActions } from "@/components/profile-actions";
import { Card, CardContent } from "@/components/ui/card";
import { ProfilePosts } from "./profile-posts";
import { getTranslator } from "@/lib/i18n/server";

/**
 * GET /profile/[username] — profile page.
 * Shows avatar, cover, bio, branch, joined date, friend + post
 * counts, friend/message actions (Add Friend / Request sent / Friends +
 * Message — Facebook-style), and the user's posts rendered with the same
 * interactive PostCard as the home feed (like / comment / share), plus a
 * composer on your own profile. Privacy is honoured:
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
  if (!viewerId) redirect("/login");
  const { t } = await getTranslator();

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
            {t("profile.notAvailable")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const isFriend = viewerId && !isOwn ? await areFriends(db, viewerId, user.id) : false;
  const pendingRequest =
    viewerId && !isOwn
      ? await findFriendRequestBetween(db, viewerId, user.id)
      : null;
  const canSeePosts =
    isOwn || user.privacy === "PUBLIC" || (user.privacy === "FRIENDS" && isFriend);

  const [postCount, friendsAsUser, friendsAsFriend, rawPosts] = await Promise.all([
    db.post.count({ where: { authorId: user.id } }),
    db.friendship.count({ where: { userId: user.id, status: "ACCEPTED" } }),
    db.friendship.count({ where: { friendId: user.id, status: "ACCEPTED" } }),
    canSeePosts
      ? db.post.findMany({
          where: { authorId: user.id },
          include: postInclude,
          orderBy: { createdAt: "desc" },
          take: 20,
        })
      : Promise.resolve([]),
  ]);
  // Same serialization as the feed: the viewer's reaction/save state on
  // every post, so PostCard works exactly like it does on the home feed.
  const posts = await serializePosts(rawPosts, viewerId);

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
          points: user.points,
          createdAt: user.createdAt,
        }}
        counts={{ posts: postCount, friends: friendsAsUser + friendsAsFriend }}
        isOwn={isOwn}
        actions={
          isOwn ? undefined : (
            <ProfileActions
              viewerId={viewerId}
              profileUserId={user.id}
              isFriend={isFriend}
              pendingRequest={pendingRequest}
            />
          )
        }
      />

      {!canSeePosts ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {user.privacy === "PRIVATE"
              ? t("profile.privateProfile")
              : t("profile.friendsOnlyPosts")}
          </CardContent>
        </Card>
      ) : (
        <section aria-label={t("profile.posts")} className="space-y-4">
          <h2 className="text-lg font-extrabold tracking-tight">{t("profile.posts")}</h2>
          <ProfilePosts posts={posts} currentUserId={viewerId} isOwn={isOwn} />
        </section>
      )}
    </div>
  );
}
