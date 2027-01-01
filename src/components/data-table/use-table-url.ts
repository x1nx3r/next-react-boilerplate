"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import { resetTablePaginationParams } from "@/lib/table/query";

export type TableUrlMutate = (params: URLSearchParams) => void;

/**
 * Applies table filter/sort mutations to the current URL and returns to page
 * 1. Reads window.location.search at event time so successive changes build
 * on the live URL without a useSearchParams Suspense boundary.
 */
export function useTableUrlUpdater(): (mutate: TableUrlMutate) => void {
  const pathname = usePathname();
  const router = useRouter();
  return useCallback(
    (mutate: TableUrlMutate) => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      mutate(params);
      resetTablePaginationParams(params);
      const query = params.toString();
      const href = query ? `${pathname}?${query}` : pathname;
      router.replace(href as Route, { scroll: false });
    },
    [pathname, router],
  );
}
