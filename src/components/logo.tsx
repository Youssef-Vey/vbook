import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * VeeBook logo: a gradient-blue rounded square with a bold white "V"
 * and a subtle open-book curve beneath it, plus the "VeeBook" wordmark.
 * Pure SVG — no image assets, crisp at any size, works in dark mode.
 */
export function Logo({
  size = "md",
  showWordmark = true,
  wordmarkClassName,
  className,
}: {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
}) {
  const gradientId = useId();
  const markSize =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-14 w-14" : "h-10 w-10";
  const wordSize =
    size === "sm" ? "text-lg" : size === "lg" ? "text-2xl" : "text-xl";

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg
        viewBox="0 0 48 48"
        role="img"
        aria-label="VeeBook logo"
        className={cn("shrink-0", markSize)}
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2="48"
            y2="48"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1d7bf2" />
            <stop offset="55%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="12" fill={`url(#${gradientId})`} />
        <path
          d="M13 12 L24 30 L35 12"
          fill="none"
          stroke="#ffffff"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 35 C17 38 31 38 36 35"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.65"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark ? (
        <span
          className={cn(
            "text-brand-gradient font-extrabold tracking-tight",
            wordSize,
            wordmarkClassName,
          )}
        >
          VeeBook
        </span>
      ) : null}
    </span>
  );
}
