"use client";

import { Check, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LOCALES } from "@/lib/i18n/locales";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/lib/utils";

/**
 * Globe language picker (العربية / Français / English). Used in the app
 * header, the public header, auth pages and Settings. With `showLabel`
 * it renders as a wider button showing the current language name.
 */
export function LanguagePicker({
  showLabel = false,
  className,
}: {
  showLabel?: boolean;
  className?: string;
}) {
  const { locale, t, setLocale } = useLocale();
  const current = LOCALES.find((l) => l.code === locale);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={showLabel ? "default" : "icon"}
          className={cn("shrink-0 rounded-full bg-muted/70 hover:bg-accent", showLabel && "px-4", className)}
          aria-label={t("common.language")}
        >
          <Globe className="h-5 w-5" />
          {showLabel && <span className="ms-2">{current?.label}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel>{t("common.language")}</DropdownMenuLabel>
        {LOCALES.map((option) => (
          <DropdownMenuItem
            key={option.code}
            onSelect={() => setLocale(option.code)}
            aria-checked={locale === option.code}
            className="cursor-pointer"
          >
            <span className="flex-1">{option.label}</span>
            {locale === option.code && <Check className="ms-2 h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
