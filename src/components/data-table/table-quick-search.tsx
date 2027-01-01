"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { SearchMdIcon, XIcon } from "@x1nx3r/altics-react-icons";
import { Input } from "@/components/ui/input";
import { useTableUrlUpdater } from "./use-table-url";

export type DataTableQuickSearch = {
  param: string;
  value: string;
  label: string;
  placeholder?: string;
};

/**
 * Global quick-search input for a legacy route parameter (for example People
 * `q` or Users `search`). Typed per-column filters still live in the filter
 * row; this box searches the broader quick-search fields the page already
 * supports.
 */
export function TableQuickSearch({ search }: { search: DataTableQuickSearch }) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const initial = search.value;
  const [value, setValue] = useState(initial);
  const committedRef = useRef(initial);
  const updateRef = useRef(update);
  const valueRef = useRef(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    updateRef.current = update;
  }, [update]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  useEffect(() => {
    if (search.value === committedRef.current) return;
    const previousCommitted = committedRef.current;
    committedRef.current = search.value;
    if (search.value === "" || valueRef.current === previousCommitted) {
      setValue(search.value);
    }
  }, [search.value]);

  function commit(next: string) {
    const trimmed = next.trim();
    if (trimmed === committedRef.current) return;
    committedRef.current = trimmed;
    updateRef.current((params) => {
      if (trimmed) params.set(search.param, trimmed);
      else params.delete(search.param);
    });
  }

  useEffect(() => {
    if (value.trim() === committedRef.current) return;
    const timer = setTimeout(() => {
      timerRef.current = null;
      const trimmed = value.trim();
      if (trimmed === committedRef.current) return;
      committedRef.current = trimmed;
      updateRef.current((params) => {
        if (trimmed) params.set(search.param, trimmed);
        else params.delete(search.param);
      });
    }, 300);
    timerRef.current = timer;
    return () => clearTimeout(timer);
  }, [value, search.param]);

  function flush() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    commit(value);
  }

  function reset() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    committedRef.current = "";
    setValue("");
    updateRef.current((params) => params.delete(search.param));
  }

  return (
    <div className="relative w-full sm:max-w-xs">
      <SearchMdIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            flush();
          }
        }}
        placeholder={search.placeholder ?? t("searchPlaceholder")}
        aria-label={search.label}
        maxLength={120}
        autoComplete="off"
        className="h-9 pr-8 pl-8 sm:h-8"
      />
      {value ? (
        <button
          type="button"
          onClick={reset}
          aria-label={t("clearColumnFilter", { column: search.label })}
          className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
