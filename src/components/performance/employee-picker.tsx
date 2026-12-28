"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import {
  CheckIcon,
  ChevronDownIcon,
  SearchMdIcon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { buildPerformanceHref } from "./helpers";

export type PerformanceEmployeeOption = {
  id: string;
  label: string;
};

const MAX_VISIBLE_OPTIONS = 50;

export function PerformanceEmployeePicker({
  options,
  value,
  basePath,
  label,
  placeholder,
  searchPlaceholder,
  emptyLabel,
}: {
  options: readonly PerformanceEmployeeOption[];
  value: string | null;
  basePath: string;
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  emptyLabel: string;
}) {
  const router = useRouter();
  const triggerId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = value
    ? options.find((option) => option.id === value)
    : undefined;
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    const matches = normalizedQuery
      ? options.filter(
          (option) =>
            option.label.toLowerCase().includes(normalizedQuery) ||
            option.id.toLowerCase().includes(normalizedQuery),
        )
      : options;
    return matches.slice(0, MAX_VISIBLE_OPTIONS);
  }, [normalizedQuery, options]);

  function choose(employeeId: string) {
    setOpen(false);
    setQuery("");
    if (employeeId === value) return;
    router.push(buildPerformanceHref(basePath, { employeeId }) as Route);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={triggerId}>{label}</Label>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={triggerId}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-haspopup="listbox"
            className="w-full justify-between sm:w-96"
          >
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronDownIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[min(28rem,calc(100vw-2rem))] p-0"
        >
          <div className="border-b border-border p-2">
            <div className="relative">
              <SearchMdIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="pl-8"
                autoFocus
              />
            </div>
          </div>
          <div
            id={listId}
            role="listbox"
            aria-label={label}
            className="max-h-72 overflow-y-auto p-1"
          >
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">
                {emptyLabel}
              </p>
            ) : (
              filtered.map((option) => {
                const active = option.id === value;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => choose(option.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
                      active && "bg-muted font-medium",
                    )}
                  >
                    <CheckIcon
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0",
                        active ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
