import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ListingEdit } from "@/components/marketplace/listing-edit";

/** GET /marketplace/[id]/edit — owner-only listing editor. */
export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  const { id } = await params;
  return <ListingEdit id={id} />;
}
