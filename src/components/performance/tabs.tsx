"use client";
import Link from "next/link";
import type { Route } from "next";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function PerformanceTabs<T extends string>({
  tab,
  tabs,
}: {
  tab: T;
  tabs: Array<{ value: T; label: string; href: string }>;
}) {
  return (
    <Tabs value={tab}>
      <TabsList>
        {tabs.map((item) => (
          <TabsTrigger key={item.value} value={item.value} asChild>
            <Link href={item.href as Route} scroll={false}>
              {item.label}
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
