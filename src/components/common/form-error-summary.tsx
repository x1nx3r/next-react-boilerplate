"use client";

import type { ReactNode } from "react";
import { FormAlert } from "@/components/auth/form-alert";

export type FormErrorSummaryItem = {
  label: ReactNode;
  targetId?: string;
};

/**
 * Shows a compact summary of validation errors above a large form. Items with
 * a targetId are clickable and focus the associated field.
 */
export function FormErrorSummary({
  title,
  items,
  message,
}: {
  title?: ReactNode;
  items?: readonly FormErrorSummaryItem[];
  message?: ReactNode;
}) {
  if (!items || items.length === 0) {
    return message ? <FormAlert message={String(message)} /> : null;
  }
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
    >
      {title ? <p className="font-medium">{title}</p> : null}
      <ul className="list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index}>
            {item.targetId ? (
              <a
                href={`#${item.targetId}`}
                className="underline underline-offset-4"
                onClick={(event) => {
                  event.preventDefault();
                  const target = document.getElementById(item.targetId ?? "");
                  target?.focus();
                  target?.scrollIntoView({ block: "center" });
                }}
              >
                {item.label}
              </a>
            ) : (
              item.label
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
