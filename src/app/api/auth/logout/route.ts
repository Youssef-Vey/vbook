import { NextResponse } from "next/server";
import { signOut } from "@/lib/auth";

/** POST /api/auth/logout — clears the NextAuth session cookie. */
export async function POST() {
  await signOut({ redirect: false });
  return NextResponse.json({ ok: true, message: "Logged out." });
}
