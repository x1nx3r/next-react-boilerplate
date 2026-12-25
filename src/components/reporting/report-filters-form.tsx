"use client";
import { useEffect, useMemo, useRef, useTransition } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  FilterFunnel01Icon,
  RefreshCcw01Icon,
} from "@x1nx3r/altics-react-icons";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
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
            return (
              <Field key={key}>
                <FieldLabel htmlFor={`report-filter-${key}`}>
                  {t(`filters.${key}`)}
                </FieldLabel>
                <Input
                  id={`report-filter-${key}`}
                  type={filterInputType(key)}
                  step={filterInputType(key) === "number" ? 1 : undefined}
                  aria-invalid={Boolean(form.formState.errors[key])}
                  {...form.register(key)}
                />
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
