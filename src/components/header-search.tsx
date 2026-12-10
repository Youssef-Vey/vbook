"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Header search box: submits to /search?q=… (the search page picks the
 * query up from the URL). Compact pill, like Facebook's header search.
 */
export function HeaderSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <form onSubmit={submit} role="search" className="relative hidden sm:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search VeeBook"
        aria-label="Search VeeBook"
        className="h-10 w-48 rounded-full border-0 bg-muted pl-9 pr-4 text-sm focus-visible:ring-1 lg:w-60"
      />
    </form>
  );
}
