import { redirect } from "next/navigation";
import { getAdminSessionWithScopes } from "@/lib/admin";
import AdminUsersClient from "./users-client";

/**
 * /admin/users — server guard: only admins holding the users.view scope
 * may open the users table. Everyone else is sent back to the dashboard
 * with a ?denied= hint (the dashboard explains what is missing).
 * The API routes enforce the same scopes independently.
 */
export default async function AdminUsersPage() {
  const { scopes } = await getAdminSessionWithScopes();
  if (!scopes.includes("users.view")) redirect("/admin?denied=users");
  return <AdminUsersClient />;
}
