import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { FriendsClient } from "./friends-client";

export default async function FriendsPage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/login");
  return <FriendsClient userId={userId} />;
}
