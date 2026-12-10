import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { allAdminScopes, normalizeAdminScopes } from "@/lib/admin-scopes";
import { getSessionUserId, unauthorized } from "@/lib/api";
import { profileUpdateSchema } from "@/lib/validations/auth";
import { writeAudit } from "@/lib/audit";
import { errorJson, parseJsonBody, validationErrorResponse } from "@/lib/http";

/**
 * GET /api/auth/me — the signed-in user's profile + counts.
 * 200 { user: { id, name, username, email, role, status, bio, avatarUrl,
 * coverUrl, className, department, schoolId, privacy, emailVerified,
 * createdAt, profile, counts: { posts, friends } } } · 401 when signed out.
 */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const user = await db.user.findUnique({
    where: { id: userId },
    include: { profile: true },
  });
  if (!user) return unauthorized();

  const [postCount, friendsAsUser, friendsAsFriend] = await Promise.all([
    db.post.count({ where: { authorId: userId } }),
    db.friendship.count({
      where: { userId, status: "ACCEPTED" },
    }),
    db.friendship.count({
      where: { friendId: userId, status: "ACCEPTED" },
    }),
  ]);

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      status: user.status,
      // Effective admin permissions: SUPER_ADMIN holds every scope even
      // when the stored adminScopes column is empty.
      adminScopes:
        user.role === "SUPER_ADMIN"
          ? allAdminScopes()
          : normalizeAdminScopes(user.adminScopes),
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      coverUrl: user.coverUrl,
      className: user.className,
      department: user.department,
      schoolId: user.schoolId,
      privacy: user.privacy,
      emailVerified: user.emailVerified?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      profile: user.profile,
      counts: { posts: postCount, friends: friendsAsUser + friendsAsFriend },
    },
  });
}

/**
 * PATCH /api/auth/me — update the signed-in user's profile.
 * Body: any subset of profileUpdateSchema. Updates both User and its
 * UserProfile (they mirror bio / avatar / cover / class / department /
 * schoolId) and User.privacy. 200 { ok, user } · 401 when signed out.
 */
export async function PATCH(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) return unauthorized();

  const body = await parseJsonBody(request);
  if (body === null) return errorJson("Invalid JSON body", 400);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error.issues);
  const data = parsed.data;

  const userData: Record<string, unknown> = {};
  if (data.name !== undefined) userData.name = data.name;
  if (data.bio !== undefined) userData.bio = data.bio || null;
  if (data.className !== undefined) userData.className = data.className || null;
  if (data.department !== undefined) userData.department = data.department || null;
  if (data.schoolId !== undefined) userData.schoolId = data.schoolId || null;
  if (data.avatarUrl !== undefined) userData.avatarUrl = data.avatarUrl || null;
  if (data.coverUrl !== undefined) userData.coverUrl = data.coverUrl || null;
  if (data.privacy !== undefined) userData.privacy = data.privacy;

  const profileData: Record<string, unknown> = {};
  if (data.bio !== undefined) profileData.bio = data.bio || null;
  if (data.className !== undefined) profileData.className = data.className || null;
  if (data.department !== undefined) profileData.department = data.department || null;
  if (data.schoolId !== undefined) profileData.schoolId = data.schoolId || null;
  if (data.avatarUrl !== undefined) profileData.avatarUrl = data.avatarUrl || null;
  if (data.coverUrl !== undefined) profileData.coverUrl = data.coverUrl || null;

  const user = await db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: userData,
      include: { profile: true },
    });
    if (Object.keys(profileData).length > 0) {
      await tx.userProfile.upsert({
        where: { userId },
        create: { userId, ...profileData },
        update: profileData,
      });
    }
    return updated;
  });

  await writeAudit({
    actorId: userId,
    action: "AUTH_PROFILE_UPDATED",
    targetType: "User",
    targetId: userId,
    details: { fields: Object.keys(userData) },
  }).catch(() => undefined);

  return NextResponse.json({ ok: true, user });
}
