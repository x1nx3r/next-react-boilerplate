"use client";
import Link from "next/link";
import type { Route } from "next";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildOrganizationHref } from "./helpers";
import type { OrganizationTab } from "./types";

export function OrganizationTabs({
  tab,
  tabs,
}: {
  tab: OrganizationTab;
  tabs: { value: OrganizationTab; label: string }[];
}) {
  return (
    <Tabs value={tab}>
      <TabsList>
        {tabs.map((item) => (
          <TabsTrigger key={item.value} value={item.value} asChild>
            <Link
              href={buildOrganizationHref(item.value) as Route}
              scroll={false}
            >
              {item.label}
            </Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
