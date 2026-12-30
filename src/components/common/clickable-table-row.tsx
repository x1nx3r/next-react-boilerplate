"use client";

import type { Route } from "next";
import type { MouseEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { TableRow } from "@/components/ui/table";

const INTERACTIVE_SELECTOR = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="checkbox"]',
  '[role="switch"]',
  "[contenteditable='true']",
  "[data-row-click-ignore]",
].join(",");

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR))
  );
}

/**
 * Adds whole-row mouse navigation while keeping the existing in-cell link as
 * the keyboard/focus target. Clicks on nested links, buttons and form controls
 * keep their own behavior.
 */
export function ClickableTableRow({
  href,
  children,
  className,
}: {
  href?: string | null;
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  if (!href) {
    return <TableRow className={className}>{children}</TableRow>;
  }
  function handleClick(event: MouseEvent<HTMLTableRowElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      isInteractiveTarget(event.target)
    ) {
      return;
    }
    const selection =
      typeof window === "undefined"
        ? ""
        : (window.getSelection()?.toString() ?? "");
    if (selection.length > 0) return;
    router.push(href as Route);
  }
  return (
    <TableRow className={cn("cursor-pointer", className)} onClick={handleClick}>
      {children}
    </TableRow>
  );
}
