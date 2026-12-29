"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { popPreviousRoute } from "@/lib/nav-history";
import { cn } from "@/lib/utils";

interface BackButtonProps {
  /** Where to go when the page was opened directly (no in-app history). */
  fallbackHref?: string;
  label?: string;
  className?: string;
}

/**
 * Returns to the exact previous in-app page, or falls back to a known-good
 * page when the detail page was opened directly / in a new tab.
 */
export function BackButton({
  fallbackHref = "/",
  label = "Back",
  className,
}: BackButtonProps) {
  const router = useRouter();
  const pathname = usePathname();

  const goBack = () => {
    const prev = popPreviousRoute();
    router.push(prev && prev !== pathname ? prev : fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Go back to previous page"
      className={cn(
        "group inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-panel-2/70 px-3 py-1.5 text-xs font-medium text-sub backdrop-blur transition hover:border-accent/40 hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-fg/40",
        className
      )}
    >
      <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
      <span>{label}</span>
    </button>
  );
}
