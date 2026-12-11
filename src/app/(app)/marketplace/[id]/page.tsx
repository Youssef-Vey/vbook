import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ListingDetail } from "@/components/marketplace/listing-detail";

/** GET /marketplace/[id] — listing detail with seller + actions. */
export default async function ListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  const { id } = await params;
  return <ListingDetail id={id} />;
}
