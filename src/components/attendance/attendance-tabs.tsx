"use client";
import Link from "next/link";
import type { Route } from "next";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buildAttendanceHref } from "./helpers";
import type { AttendanceTab } from "./types";

export function AttendanceTabs({
  tab,
  tabs,
}: {
  tab: AttendanceTab;
  tabs: { value: AttendanceTab; label: string }[];
}) {
  return (
    <Tabs value={tab}>
      <TabsList>
        {tabs.map((item) => (
          <TabsTrigger key={item.value} value={item.value} asChild>
            <Link
              href={buildAttendanceHref(item.value) as Route}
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
