"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ChevronDownIcon,
  SearchMdIcon,
  XIcon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type {
  DataTableColumnMeta,
  DataTableFilter,
  TableFilterKind,
} from "@/lib/table/columns";
import { setTableFilterParam, type TableFilterValue } from "@/lib/table/query";
import { summarizeFilterValue } from "@/lib/table/summary";
import {
  applyDatePreset,
  DATE_PRESETS,
  isRangeOrdered,
  todayDateString,
  type DatePreset,
} from "@/lib/table/temporal";
import { useTableUrlUpdater } from "./use-table-url";

type FilterControlVariant = "cell" | "panel";

type FilterOfKind<K extends TableFilterKind> = Extract<
  DataTableFilter,
  { kind: K }
>;

type ValueOfKind<K extends TableFilterValue["kind"]> = Extract<
  TableFilterValue,
  { kind: K }
>;

const EMPTY_VALUES: readonly string[] = [];

function sameValues(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function ColumnFilterControl({
  column,
  value,
  variant = "cell",
}: {
  column: DataTableColumnMeta;
  value?: TableFilterValue;
  variant?: FilterControlVariant;
}) {
  const filter = column.filter;
  if (!filter) return null;
  switch (filter.kind) {
    case "text":
      return (
        <TextFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "text" ? value : undefined}
          variant={variant}
        />
      );
    case "enum":
      return (
        <ListFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "enum" ? value : undefined}
          variant={variant}
        />
      );
    case "reference":
      return (
        <ListFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "reference" ? value : undefined}
          variant={variant}
        />
      );
    case "date":
      return (
        <TemporalFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "date" ? value : undefined}
          variant={variant}
        />
      );
    case "datetime":
      return (
        <TemporalFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "datetime" ? value : undefined}
          variant={variant}
        />
      );
    case "number":
      return (
        <NumberFilterControl
          column={column}
          filter={filter}
          value={value?.kind === "number" ? value : undefined}
          variant={variant}
        />
      );
    case "boolean":
      return (
        <BooleanFilterControl
          column={column}
          value={value?.kind === "boolean" ? value : undefined}
          variant={variant}
        />
      );
  }
}

function TextFilterControl({
  column,
  filter,
  value,
  variant,
}: {
  column: DataTableColumnMeta;
  filter: FilterOfKind<"text">;
  value?: ValueOfKind<"text">;
  variant: FilterControlVariant;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const inputId = useId();
  const initial = value?.value ?? "";
  const [text, setText] = useState(initial);
  const committedRef = useRef(initial);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(text);

  const commit = useCallback(
    (next: string) => {
      const trimmed = next.trim();
      if (trimmed === committedRef.current) return;
      committedRef.current = trimmed;
      update((params) =>
        setTableFilterParam(
          params,
          column.key,
          trimmed ? { kind: "text", value: trimmed } : null,
        ),
      );
    },
    [column.key, update],
  );
  const commitRef = useRef(commit);

  useEffect(() => {
    valueRef.current = text;
  }, [text]);

  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  useEffect(() => {
    if (initial === committedRef.current) return;
    const previousCommitted = committedRef.current;
    committedRef.current = initial;
    if (initial === "" || valueRef.current === previousCommitted) {
      setText(initial);
    }
  }, [initial]);

  useEffect(() => {
    if (text.trim() === committedRef.current) return;
    const timer = setTimeout(() => {
      timerRef.current = null;
      commitRef.current(text);
    }, 300);
    timerRef.current = timer;
    return () => clearTimeout(timer);
  }, [text]);

  function flush() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    commit(text);
  }

  function reset() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    committedRef.current = "";
    setText("");
    update((params) => setTableFilterParam(params, column.key, null));
  }

  const input = (
    <div className="relative">
      <Input
        id={inputId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            flush();
          }
        }}
        placeholder={filter.placeholder ?? t("searchPlaceholder")}
        maxLength={filter.maxLength ?? 120}
        autoComplete="off"
        aria-label={
          variant === "cell"
            ? t("filterColumn", { column: column.header })
            : undefined
        }
        className={cn(
          variant === "cell" ? "h-8 min-w-28 pr-7 text-sm" : "h-9 pr-8",
        )}
      />
      {text ? (
        <button
          type="button"
          onClick={reset}
          aria-label={t("clearColumnFilter", { column: column.header })}
          className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon aria-hidden="true" className="size-3.5" />
        </button>
      ) : null}
    </div>
  );

  if (variant === "cell") return input;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId}>{column.header}</Label>
      {input}
    </div>
  );
}

function ListFilterControl({
  column,
  filter,
  value,
  variant,
}: {
  column: DataTableColumnMeta;
  filter: FilterOfKind<"enum"> | FilterOfKind<"reference">;
  value?: ValueOfKind<"enum"> | ValueOfKind<"reference">;
  variant: FilterControlVariant;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const searchId = useId();
  const listId = useId();
  const initial = value?.values ?? EMPTY_VALUES;
  const [selected, setSelected] = useState<string[]>([...initial]);
  const selectedRef = useRef<string[]>([...initial]);
  const lastSentRef = useRef<string[]>([...initial]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    if (sameValues(initial, lastSentRef.current)) return;
    if (initial.length === 0) {
      selectedRef.current = [];
      lastSentRef.current = [];
      // Project a URL-driven clear back into the editable facet selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected([]);
      return;
    }
    if (sameValues(selectedRef.current, lastSentRef.current)) {
      const next = [...initial];
      selectedRef.current = next;
      lastSentRef.current = next;
      // Project a URL-driven navigation (back/forward, external clear) into
      // the facet selection when no local edit is pending.
      setSelected(next);
    }
  }, [initial]);

  function send(next: string[]) {
    selectedRef.current = next;
    lastSentRef.current = [...next];
    const filterValue: TableFilterValue =
      filter.kind === "enum"
        ? { kind: "enum", values: next }
        : { kind: "reference", values: next };
    update((params) =>
      setTableFilterParam(
        params,
        column.key,
        next.length > 0 ? filterValue : null,
      ),
    );
  }

  function toggle(optionValue: string) {
    const nextSet = new Set(selectedRef.current);
    if (nextSet.has(optionValue)) nextSet.delete(optionValue);
    else nextSet.add(optionValue);
    const next = filter.options
      .map((option) => option.value)
      .filter((item) => nextSet.has(item));
    selectedRef.current = next;
    setSelected(next);
    send(next);
  }

  function clear() {
    if (selectedRef.current.length === 0) return;
    selectedRef.current = [];
    lastSentRef.current = [];
    setSelected([]);
    update((params) => setTableFilterParam(params, column.key, null));
  }

  const options = filter.options;
  const searchTerm = search.trim().toLowerCase();
  const filtered = searchTerm
    ? options.filter(
        (option) =>
          option.label.toLowerCase().includes(searchTerm) ||
          option.value.toLowerCase().includes(searchTerm),
      )
    : options;
  const showSearch =
    filter.kind === "reference"
      ? (filter.searchable ?? options.length > 6)
      : options.length > 6;

  let triggerText = t("any");
  if (selected.length === 1) {
    triggerText =
      options.find((option) => option.value === selected[0])?.label ??
      selected[0];
  } else if (selected.length > 1) {
    triggerText = t("selectedCount", { count: selected.length });
  }

  const body = (
    <>
      {showSearch ? (
        <div className="relative">
          <SearchMdIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={searchId}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchOptions")}
            aria-label={t("searchOptions")}
            autoComplete="off"
            className="h-8 pl-8"
          />
        </div>
      ) : null}
      <div
        id={listId}
        role="group"
        aria-label={t("filterColumn", { column: column.header })}
        className="flex max-h-64 flex-col gap-0.5 overflow-y-auto p-1"
      >
        {filtered.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">
            {t("noOptions")}
          </p>
        ) : (
          filtered.map((option, index) => {
            const checked = selected.includes(option.value);
            const optionId = `${listId}-${index}`;
            return (
              <label
                key={option.value}
                htmlFor={optionId}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted/60",
                  checked && "bg-primary/5",
                )}
              >
                <Checkbox
                  id={optionId}
                  checked={checked}
                  aria-label={option.label}
                  onCheckedChange={() => toggle(option.value)}
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.count !== undefined ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {option.count}
                  </span>
                ) : null}
              </label>
            );
          })
        )}
      </div>
      {selected.length > 0 ? (
        <div className="flex items-center justify-end border-t border-border pt-1">
          <Button type="button" variant="ghost" size="xs" onClick={clear}>
            {t("clear")}
          </Button>
        </div>
      ) : null}
    </>
  );

  if (variant === "panel") {
    return (
      <div className="flex flex-col gap-1.5">
        <Label>{column.header}</Label>
        <div className="flex flex-col gap-1.5 rounded-lg border border-border p-1.5">
          {body}
        </div>
      </div>
    );
  }

  const hasSelection = selected.length > 0;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("filterColumn", { column: column.header })}
          className={cn(
            "h-8 w-full max-w-48 min-w-28 justify-between px-2.5 font-normal",
            hasSelection && "border-primary/50 bg-primary/5",
          )}
        >
          <span
            className={cn("truncate", !hasSelection && "text-muted-foreground")}
          >
            {triggerText}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 gap-1.5 p-2"
      >
        {body}
      </PopoverContent>
    </Popover>
  );
}

function TemporalFilterControl({
  column,
  filter,
  value,
  variant,
}: {
  column: DataTableColumnMeta;
  filter: FilterOfKind<"date"> | FilterOfKind<"datetime">;
  value?: ValueOfKind<"date"> | ValueOfKind<"datetime">;
  variant: FilterControlVariant;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const id = useId();
  const [open, setOpen] = useState(false);
  const initialFrom = value?.from ?? "";
  const initialTo = value?.to ?? "";
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  useEffect(() => {
    // Project URL-confirmed bounds back into the editable draft when the
    // query changes externally (back/forward, clear filters).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFrom(initialFrom);
    setTo(initialTo);
  }, [initialFrom, initialTo]);

  const isDatetime = filter.kind === "datetime";
  const hasValue = Boolean(initialFrom || initialTo);
  const hasDraft = Boolean(from || to);
  const ordered = isRangeOrdered(from, to, filter.kind);
  const summary = value
    ? summarizeFilterValue(filter, value, { yes: t("yes"), no: t("no") })
    : t("any");

  function apply(nextFrom: string, nextTo: string) {
    if (!isRangeOrdered(nextFrom, nextTo, filter.kind)) return;
    if (!nextFrom && !nextTo && !hasValue) {
      setOpen(false);
      return;
    }
    const next: TableFilterValue =
      filter.kind === "datetime"
        ? {
            kind: "datetime",
            ...(nextFrom ? { from: nextFrom } : {}),
            ...(nextTo ? { to: nextTo } : {}),
          }
        : {
            kind: "date",
            ...(nextFrom ? { from: nextFrom } : {}),
            ...(nextTo ? { to: nextTo } : {}),
          };
    setFrom(nextFrom);
    setTo(nextTo);
    setOpen(false);
    update((params) =>
      setTableFilterParam(params, column.key, nextFrom || nextTo ? next : null),
    );
  }

  function clear() {
    if (!hasValue && !hasDraft) return;
    setFrom("");
    setTo("");
    setOpen(false);
    update((params) => setTableFilterParam(params, column.key, null));
  }

  function applyPreset(preset: DatePreset) {
    const range = applyDatePreset(preset, todayDateString());
    apply(
      isDatetime ? `${range.from}T00:00` : range.from,
      isDatetime ? `${range.to}T23:59` : range.to,
    );
  }

  const fields = (
    <div className="flex flex-col gap-2">
      <div
        role="group"
        aria-label={t("datePresets")}
        className="flex flex-wrap gap-1"
      >
        {DATE_PRESETS.map((preset) => (
          <Button
            key={preset.value}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => applyPreset(preset.value)}
            className="h-7 px-2 text-xs font-normal"
          >
            {t(preset.labelKey)}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <Label
          htmlFor={`${id}-from`}
          className="text-xs font-normal text-muted-foreground"
        >
          {t("from")}
        </Label>
        <Input
          id={`${id}-from`}
          type={isDatetime ? "datetime-local" : "date"}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          aria-label={`${column.header}: ${t("from")}`}
          className="h-8"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label
          htmlFor={`${id}-to`}
          className="text-xs font-normal text-muted-foreground"
        >
          {t("to")}
        </Label>
        <Input
          id={`${id}-to`}
          type={isDatetime ? "datetime-local" : "date"}
          value={to}
          onChange={(event) => setTo(event.target.value)}
          aria-label={`${column.header}: ${t("to")}`}
          className="h-8"
        />
      </div>
      {!ordered ? (
        <p role="alert" className="text-xs text-destructive">
          {t("invalidRange")}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={clear}
          disabled={!hasValue && !hasDraft}
        >
          {t("clear")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => apply(from, to)}
          disabled={!ordered || (!hasDraft && !hasValue)}
        >
          {t("apply")}
        </Button>
      </div>
    </div>
  );

  if (variant === "panel") {
    return (
      <div className="flex flex-col gap-1.5">
        <Label>{column.header}</Label>
        <div className="flex flex-col gap-1.5 rounded-lg border border-border p-2">
          {fields}
        </div>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("filterColumn", { column: column.header })}
          className={cn(
            "h-8 w-full max-w-48 min-w-32 justify-between px-2.5 font-normal",
            hasValue && "border-primary/50 bg-primary/5",
          )}
        >
          <span
            className={cn("truncate", !hasValue && "text-muted-foreground")}
          >
            {summary}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 p-2.5"
      >
        {fields}
      </PopoverContent>
    </Popover>
  );
}

function parseDraftNumber(raw: string): {
  parsed: number | undefined;
  invalid: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { parsed: undefined, invalid: false };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { parsed: undefined, invalid: true };
  return { parsed: value, invalid: false };
}

function NumberFilterControl({
  column,
  filter,
  value,
  variant,
}: {
  column: DataTableColumnMeta;
  filter: FilterOfKind<"number">;
  value?: ValueOfKind<"number">;
  variant: FilterControlVariant;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const id = useId();
  const [open, setOpen] = useState(false);
  const initialMin = value?.min !== undefined ? String(value.min) : "";
  const initialMax = value?.max !== undefined ? String(value.max) : "";
  const [min, setMin] = useState(initialMin);
  const [max, setMax] = useState(initialMax);

  useEffect(() => {
    // Project URL-confirmed bounds back into the editable draft when the
    // query changes externally (back/forward, clear filters).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMin(initialMin);
    setMax(initialMax);
  }, [initialMin, initialMax]);

  const hasValue = value !== undefined;
  const hasDraft = Boolean(min.trim() || max.trim());
  const minDraft = parseDraftNumber(min);
  const maxDraft = parseDraftNumber(max);
  const outOfBounds = (candidate: number | undefined) =>
    candidate !== undefined &&
    ((filter.min !== undefined && candidate < filter.min) ||
      (filter.max !== undefined && candidate > filter.max));
  const invalidNumber =
    minDraft.invalid ||
    maxDraft.invalid ||
    outOfBounds(minDraft.parsed) ||
    outOfBounds(maxDraft.parsed);
  const invalidRange =
    !invalidNumber &&
    minDraft.parsed !== undefined &&
    maxDraft.parsed !== undefined &&
    minDraft.parsed > maxDraft.parsed;
  const invalid = invalidNumber || invalidRange;
  const summary = value
    ? summarizeFilterValue(filter, value, { yes: t("yes"), no: t("no") })
    : t("any");

  function apply(nextMin: number | undefined, nextMax: number | undefined) {
    if (invalid) return;
    if (nextMin === undefined && nextMax === undefined && !hasValue) {
      setOpen(false);
      return;
    }
    setOpen(false);
    update((params) =>
      setTableFilterParam(
        params,
        column.key,
        nextMin === undefined && nextMax === undefined
          ? null
          : {
              kind: "number",
              ...(nextMin !== undefined ? { min: nextMin } : {}),
              ...(nextMax !== undefined ? { max: nextMax } : {}),
            },
      ),
    );
  }

  function clear() {
    if (!hasValue && !hasDraft) return;
    setMin("");
    setMax("");
    setOpen(false);
    update((params) => setTableFilterParam(params, column.key, null));
  }

  const fields = (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label
            htmlFor={`${id}-min`}
            className="text-xs font-normal text-muted-foreground"
          >
            {t("min")}
          </Label>
          <Input
            id={`${id}-min`}
            type="number"
            inputMode="decimal"
            min={filter.min}
            max={filter.max}
            step={filter.step ?? "any"}
            value={min}
            onChange={(event) => setMin(event.target.value)}
            aria-label={`${column.header}: ${t("min")}`}
            className="h-8 tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label
            htmlFor={`${id}-max`}
            className="text-xs font-normal text-muted-foreground"
          >
            {t("max")}
          </Label>
          <Input
            id={`${id}-max`}
            type="number"
            inputMode="decimal"
            min={filter.min}
            max={filter.max}
            step={filter.step ?? "any"}
            value={max}
            onChange={(event) => setMax(event.target.value)}
            aria-label={`${column.header}: ${t("max")}`}
            className="h-8 tabular-nums"
          />
        </div>
      </div>
      {invalidNumber ? (
        <p role="alert" className="text-xs text-destructive">
          {t("invalidNumber")}
        </p>
      ) : invalidRange ? (
        <p role="alert" className="text-xs text-destructive">
          {t("invalidRange")}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={clear}
          disabled={!hasValue && !hasDraft}
        >
          {t("clear")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => apply(minDraft.parsed, maxDraft.parsed)}
          disabled={invalid || (!hasDraft && !hasValue)}
        >
          {t("apply")}
        </Button>
      </div>
    </div>
  );

  if (variant === "panel") {
    return (
      <div className="flex flex-col gap-1.5">
        <Label>{column.header}</Label>
        <div className="flex flex-col gap-1.5 rounded-lg border border-border p-2">
          {fields}
        </div>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t("filterColumn", { column: column.header })}
          className={cn(
            "h-8 w-full max-w-44 min-w-28 justify-between px-2.5 font-normal",
            hasValue && "border-primary/50 bg-primary/5",
          )}
        >
          <span
            className={cn("truncate", !hasValue && "text-muted-foreground")}
          >
            {summary}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 p-2.5"
      >
        {fields}
      </PopoverContent>
    </Popover>
  );
}

function BooleanFilterControl({
  column,
  value,
  variant,
}: {
  column: DataTableColumnMeta;
  value?: ValueOfKind<"boolean">;
  variant: FilterControlVariant;
}) {
  const t = useTranslations("table");
  const update = useTableUrlUpdater();
  const labelId = useId();
  const current = value?.value;

  function choose(next: boolean | undefined) {
    if (next === current) return;
    update((params) =>
      setTableFilterParam(
        params,
        column.key,
        next === undefined ? null : { kind: "boolean", value: next },
      ),
    );
  }

  const options: {
    key: string;
    selected: boolean;
    label: string;
    next: boolean | undefined;
  }[] = [
    {
      key: "any",
      selected: current === undefined,
      label: t("any"),
      next: undefined,
    },
    { key: "yes", selected: current === true, label: t("yes"), next: true },
    { key: "no", selected: current === false, label: t("no"), next: false },
  ];

  const group = (
    <div
      role="group"
      aria-labelledby={variant === "panel" ? labelId : undefined}
      aria-label={
        variant === "cell"
          ? t("filterColumn", { column: column.header })
          : undefined
      }
      className="inline-flex w-fit items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={option.selected}
          onClick={() => choose(option.next)}
          className={cn(
            "inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            option.selected
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );

  if (variant === "cell") return group;

  return (
    <div className="flex flex-col gap-1.5">
      <Label id={labelId}>{column.header}</Label>
      {group}
    </div>
  );
}
