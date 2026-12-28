"use client";
import { useEffect, useMemo, useRef, useTransition } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChevronDownIcon,
  FilterFunnel01Icon,
  RefreshCcw01Icon,
} from "@x1nx3r/altics-react-icons";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { filterInputType, reportHref, type TranslateFn } from "./helpers";
import { reportFilterSelectOptions } from "./filter-controls";
import { reportFiltersFormSchema } from "./schemas";
export function ReportFiltersForm({
  reportKey,
  filterKeys,
  defaultValues,
}: {
  reportKey: string;
  filterKeys: readonly string[];
  defaultValues: Record<string, string>;
}) {
  const router = useRouter();
  const t = useTranslations("reports") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [isPending, startTransition] = useTransition();
  const valuesKey = JSON.stringify(
    filterKeys.map((key) => [key, defaultValues[key] ?? ""]),
  );
  const schema = useMemo(
    () => reportFiltersFormSchema(filterKeys),
    [filterKeys],
  );
  const form = useForm<Record<string, string | undefined>>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      JSON.parse(valuesKey) as Array<[string, string]>,
    ),
  });
  const { reset } = form;
  const resetSignatureRef = useRef(`${reportKey}:${valuesKey}`);
  useEffect(() => {
    const signature = `${reportKey}:${valuesKey}`;
    if (resetSignatureRef.current === signature) return;
    resetSignatureRef.current = signature;
    reset(Object.fromEntries(JSON.parse(valuesKey) as Array<[string, string]>));
  }, [reportKey, valuesKey, reset]);
  function onSubmit(values: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    for (const key of filterKeys) {
      const value = (values[key] ?? "").trim();
      if (value.length > 0) params.set(key, value);
    }
    const search = params.toString();
    const href = search
      ? `${reportHref(reportKey)}?${search}`
      : reportHref(reportKey);
    startTransition(() => router.push(href as Route));
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filterKeys.map((key) => {
            const message = form.formState.errors[key]?.message;
            const translated = translateFieldError(
              message,
              tValidation as unknown as (key: string) => string,
            );
            const selectOptions = reportFilterSelectOptions(reportKey, key);
            const inputType = filterInputType(key);
            return (
              <Field key={key}>
                <FieldLabel htmlFor={`report-filter-${key}`}>
                  {t(`filters.${key}`)}
                </FieldLabel>
                {selectOptions ? (
                  <div className="relative">
                    <select
                      id={`report-filter-${key}`}
                      aria-invalid={Boolean(form.formState.errors[key])}
                      className={cn(
                        "h-9 w-full min-w-0 appearance-none rounded-lg border border-input bg-transparent py-1 pr-8 pl-3 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
                      )}
                      {...form.register(key)}
                    >
                      <option value="">{tAll("common.all")}</option>
                      {selectOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {tAll(option.labelKey)}
                        </option>
                      ))}
                    </select>
                    <ChevronDownIcon
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                  </div>
                ) : (
                  <Input
                    id={`report-filter-${key}`}
                    type={inputType}
                    step={inputType === "number" ? 1 : undefined}
                    aria-invalid={Boolean(form.formState.errors[key])}
                    {...form.register(key)}
                  />
                )}
                <FieldError>{translated}</FieldError>
              </Field>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Spinner />
            ) : (
              <FilterFunnel01Icon aria-hidden="true" />
            )}
            {t("detail.applyFilters")}
          </Button>
          <Button type="button" variant="ghost" asChild>
            <Link href={reportHref(reportKey) as Route}>
              <RefreshCcw01Icon aria-hidden="true" />
              {t("detail.resetFilters")}
            </Link>
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
