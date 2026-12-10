import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { FeedClient } from "./feed-client";

export default async function HomePage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/login");
  return <FeedClient userId={userId} />;
}
