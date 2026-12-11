"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/components/locale-provider";

/**
 * Header search box: submits to /search?q=… (the search page picks the
 * query up from the URL). Compact pill, like Facebook's header search.
 */
export function HeaderSearch() {
  const { t } = useLocale();
  const router = useRouter();
  const [q, setQ] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <form onSubmit={submit} role="search" className="relative hidden sm:block">
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("nav.searchVeebook")}
        aria-label={t("nav.searchVeebook")}
        className="h-11 w-48 rounded-full border border-transparent bg-muted/80 ps-9 pe-4 text-sm shadow-none focus-visible:border-primary/40 focus-visible:bg-card lg:w-64"
      />
    </form>
  );
}
