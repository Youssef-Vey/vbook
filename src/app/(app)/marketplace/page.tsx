import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MarketplaceBrowse } from "@/components/marketplace/marketplace-browse";

/**
 * GET /marketplace — school Marketplace: browse photo listings priced
 * in DH with search / category / sort, plus My listings and Favorites
 * tabs. Signed-in only, like the rest of the app shell.
 */
export default async function MarketplacePage() {
  const session = await auth();
  if (!(session?.user as { id?: string } | undefined)?.id) redirect("/login");
  return <MarketplaceBrowse />;
}
