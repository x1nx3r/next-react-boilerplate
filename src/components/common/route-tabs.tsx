"use client";

import Link from "next/link";
import type { Route } from "next";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function RouteTabs<T extends string>({
  tab,
  tabs,
  ariaLabel,
}: {
  tab: T;
  tabs: Array<{ value: T; label: string; href: string }>;
  ariaLabel?: string;
}) {
  return (
    <Tabs value={tab}>
      <TabsList
        aria-label={ariaLabel}
        className="max-w-full justify-start overflow-x-auto"
      >
        {tabs.map((item) => (
          <TabsTrigger
            key={item.value}
            value={item.value}
            className="shrink-0"
            asChild
          >
            <Link href={item.href as Route} scroll={false}>
              {item.label}
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
