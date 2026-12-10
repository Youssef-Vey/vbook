import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { GroupsClient } from "./groups-client";

export default async function GroupsPage() {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  return <GroupsClient />;
}
