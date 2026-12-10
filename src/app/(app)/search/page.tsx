import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SearchClient } from "./search-client";

export default async function SearchPage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect("/login");
  return <SearchClient userId={userId} />;
}
