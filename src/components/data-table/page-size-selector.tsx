"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
import {
  TABLE_PAGE_SIZE_MAX,
  TABLE_PAGE_SIZE_MIN,
  TABLE_PAGE_SIZE_PRESETS,
  TABLE_PAGE_SIZE_STEP,
  buildTablePageSizeHref,
  clampTablePageSize,
} from "@/lib/table/pagination";

function parseDraft(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < TABLE_PAGE_SIZE_MIN ||
    parsed > TABLE_PAGE_SIZE_MAX
  ) {
    return null;
  }
  return parsed;
}

type PageSizeSelectorProps = {
  pageSize: number;
  defaultPageSize: number;
  basePath: string;
  baseSearch?: string;
  className?: string;
};

function PageSizeForm({
  pageSize,
  defaultPageSize,
  basePath,
  baseSearch = "",
  className,
}: PageSizeSelectorProps) {
  const t = useTranslations("table");
  const router = useRouter();
  const inputId = useId();
  const [draft, setDraft] = useState(String(pageSize));
  const draftValue = parseDraft(draft);
  const canApply = draftValue !== null && draftValue !== pageSize;

  function hrefForSize(size: number): string {
    return buildTablePageSizeHref({
      basePath,
      baseSearch,
      pageSize: size,
      defaultPageSize,
    });
  }

  function applySize(size: number) {
    const normalized = clampTablePageSize(size, pageSize);
    setDraft(String(normalized));
    if (normalized === pageSize) return;
    router.push(hrefForSize(normalized) as Route, { scroll: false });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftValue === null) return;
    applySize(draftValue);
  }

  function step(delta: number) {
    const base = draftValue ?? pageSize;
    applySize(base + delta);
  }

  return (
    <div
      data-slot="table-page-size"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <label htmlFor={inputId} className="text-sm text-muted-foreground">
        {t("pageSize.label")}
      </label>
      <div
        role="group"
        aria-label={t("pageSize.presets")}
        className="flex items-center gap-0.5"
      >
        {TABLE_PAGE_SIZE_PRESETS.map((preset) => {
          const active = pageSize === preset;
          return (
            <Button
              key={preset}
              asChild
              variant={active ? "secondary" : "ghost"}
              size="sm"
              className="min-w-9 px-2 tabular-nums"
            >
              <Link
                href={hrefForSize(preset) as Route}
                aria-current={active ? "true" : undefined}
                onClick={() => setDraft(String(preset))}
              >
                {preset}
              </Link>
            </Button>
          );
        })}
      </div>
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1"
        noValidate
      >
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => step(-TABLE_PAGE_SIZE_STEP)}
          disabled={pageSize <= TABLE_PAGE_SIZE_MIN}
          aria-label={t("pageSize.decrease")}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <Input
          id={inputId}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-invalid={draft.trim().length > 0 && draftValue === null}
          aria-label={t("pageSize.custom")}
          className="h-8 w-14 px-2 text-center text-sm tabular-nums"
        />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={() => step(TABLE_PAGE_SIZE_STEP)}
          disabled={pageSize >= TABLE_PAGE_SIZE_MAX}
          aria-label={t("pageSize.increase")}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={!canApply}
        >
          {t("apply")}
        </Button>
      </form>
    </div>
  );
}

/**
 * Rows-per-page selector shared by cursor and offset tables. Presets are real
 * links so they work before hydration and keep the current filters/sort in
 * the URL; steppers and the custom field navigate through the router.
 */
export function PageSizeSelector(props: PageSizeSelectorProps) {
  return <PageSizeForm key={props.pageSize} {...props} />;
}
