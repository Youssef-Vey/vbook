import { redirect } from "next/navigation";
import { getAdminSessionWithScopes } from "@/lib/admin";
import AdminSettingsClient from "./settings-client";

/**
 * /admin/settings — server guard: only admins holding the settings.manage
 * scope may open system settings. Everyone else is sent back to the
 * dashboard with a ?denied= hint. The API routes enforce the same scopes
 * independently.
 */
export default async function AdminSettingsPage() {
  const { scopes } = await getAdminSessionWithScopes();
  if (!scopes.includes("settings.manage")) redirect("/admin?denied=settings");
  return <AdminSettingsClient />;
}
