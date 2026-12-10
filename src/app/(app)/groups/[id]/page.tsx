import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { GroupDetailClient } from "./group-detail-client";

export default async function GroupDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/login");
  const { id } = await params;
  return <GroupDetailClient groupId={id} userId={userId} />;
}
