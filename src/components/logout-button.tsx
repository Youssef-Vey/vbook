"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/locale-provider";

/** Signs out via the logout API route, then sends the user to /login. */
export function LogoutButton() {
  const { t } = useLocale();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } finally {
          router.push("/login");
          router.refresh();
        }
      }}
    >
      <LogOut className="me-2 h-4 w-4 rtl:-scale-x-100" />
      {t("common.logOut")}
    </Button>
  );
}
