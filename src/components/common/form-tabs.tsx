"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type FormTabItem = {
  value: string;
  label: ReactNode;
  content: ReactNode;
  error?: boolean | number;
};

/**
 * Shared client tab navigation for multi-section forms. Error counts are
 * rendered in the tab trigger so validation problems in an inactive tab stay
 * visible.
 */
export function FormTabs({
  items,
  value,
  onValueChange,
  defaultValue,
  className,
  listClassName,
}: {
  items: readonly FormTabItem[];
  value?: string;
  onValueChange?: (value: string) => void;
  defaultValue?: string;
  className?: string;
  listClassName?: string;
}) {
  const t = useTranslations("common");
  const fallback = defaultValue ?? items[0]?.value;
  return (
    <Tabs
      value={value}
      defaultValue={value === undefined ? fallback : undefined}
      onValueChange={onValueChange}
      className={cn("gap-4", className)}
    >
      <TabsList
        variant="line"
        className={cn(
          "w-full justify-start overflow-x-auto border-b border-border pb-1",
          listClassName,
        )}
      >
        {items.map((item) => {
          const count =
            typeof item.error === "number" ? item.error : item.error ? 1 : 0;
          return (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
              {count > 0 ? (
                <span
                  aria-label={t("formErrors", { count })}
                  className="inline-flex size-5 items-center justify-center rounded-full bg-destructive/10 text-[11px] font-semibold text-destructive"
                >
                  {count}
                </span>
              ) : null}
            </TabsTrigger>
          );
        })}
      </TabsList>
      {items.map((item) => (
        <TabsContent key={item.value} value={item.value} className="mt-0">
          {item.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
