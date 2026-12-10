import { redirect } from "next/navigation";
import { getAdminSessionWithScopes } from "@/lib/admin";
import AdminAuditClient from "./audit-client";

/**
 * /admin/audit — server guard: only admins holding the audit.view scope
 * may open the audit log. Everyone else is sent back to the dashboard
 * with a ?denied= hint. The API routes enforce the same scopes
 * independently.
 */
export default async function AdminAuditPage() {
  const { scopes } = await getAdminSessionWithScopes();
  if (!scopes.includes("audit.view")) redirect("/admin?denied=audit");
  return <AdminAuditClient />;
}
