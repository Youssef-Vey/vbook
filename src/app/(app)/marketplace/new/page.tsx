import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ListingForm } from "@/components/marketplace/listing-form";

/** GET /marketplace/new — create a listing (photos via /api/upload). */
export default async function NewListingPage() {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  return <ListingForm />;
}
