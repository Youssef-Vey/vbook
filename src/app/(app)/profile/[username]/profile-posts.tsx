"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { PostCard } from "@/components/post-card";
import { PostComposer } from "@/components/post-composer";
import type { FeedPost } from "@/components/feed-types";

/**
 * The interactive posts section of a profile page: the same PostCard the
 * home feed uses (like / comment / share / save / edit / delete), plus a
 * composer on your own profile so you can post from there, like Facebook.
 */
export function ProfilePosts({
  posts: initialPosts,
  currentUserId,
  isOwn,
}: {
  posts: FeedPost[];
  currentUserId: string;
  isOwn: boolean;
}) {
  const [posts, setPosts] = useState(initialPosts);

  return (
    <div className="space-y-4">
      {isOwn && (
        <PostComposer onPosted={(post) => setPosts((prev) => [post, ...prev])} />
      )}
      {posts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            {isOwn ? "You haven't posted anything yet." : "No posts yet."}
          </CardContent>
        </Card>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            currentUserId={currentUserId}
            onDeleted={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
            onUpdated={(updated) =>
              setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
            }
          />
        ))
      )}
    </div>
  );
}
