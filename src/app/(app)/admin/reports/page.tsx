import { redirect } from "next/navigation";
import { getAdminSessionWithScopes } from "@/lib/admin";
import AdminReportsClient from "./reports-client";

/**
 * /admin/reports — server guard: only admins holding the reports.manage
 * scope may open the moderation queue. Everyone else is sent back to
 * the dashboard with a ?denied= hint. The API routes enforce the same
 * scopes independently.
 */
export default async function AdminReportsPage() {
  const { scopes } = await getAdminSessionWithScopes();
  if (!scopes.includes("reports.manage")) redirect("/admin?denied=reports");
  return <AdminReportsClient />;
}
