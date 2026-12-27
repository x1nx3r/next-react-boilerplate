"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { requestExportAction } from "@/lib/reporting/ui-actions";
import {
  resolveReportingActionError,
  type ReportFilterValues,
} from "./helpers";
import {
  exportRequestFormSchema,
  type ExportRequestFormValues,
} from "./schemas";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";
export type ExportReportOption = { value: string; label: string };
export function ExportRequestDialog({
  reportKey,
  reportTitle,
  reportOptions,
  filters,
  disabled = false,
  disabledReason,
  triggerLabel,
  triggerVariant = "default",
}: {
  reportKey?: string;
  reportTitle?: string;
  reportOptions?: ExportReportOption[];
  filters: ReportFilterValues;
  disabled?: boolean;
  disabledReason?: string | null;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
}) {
  const router = useRouter();
  const t = useTranslations("reports");
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const optionsKey = JSON.stringify(reportOptions ?? []);
  const filtersKey = JSON.stringify(filters);
  const defaultReportKey = reportKey ?? reportOptions?.[0]?.value ?? "";
  const targetKey = JSON.stringify([reportKey ?? "", optionsKey, filtersKey]);
  const [formError, setFormError] = useTargetedMessage(targetKey);
  const form = useForm<ExportRequestFormValues>({
    resolver: zodResolver(exportRequestFormSchema),
    defaultValues: {
      reportKey: defaultReportKey,
      format: "XLSX",
    },
  });
  useEffect(() => {
    const options = JSON.parse(optionsKey) as ExportReportOption[];
    form.reset({
      reportKey: reportKey ?? options[0]?.value ?? "",
      format: "XLSX",
    });
    reset();
  }, [reportKey, optionsKey, filtersKey, form, reset]);
  const hook = useAction(requestExportAction, {
    onSuccess: () => {
      toast.success(t("export.queued"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveReportingActionError(error.serverError),
        ),
      ),
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const label = triggerLabel ?? t("export.trigger");
  if (disabled) {
    return (
      <Button
        type="button"
        variant={triggerVariant}
        disabled
        title={disabledReason ?? t("export.unavailable")}
      >
        <Download01Icon aria-hidden="true" />
        {label}
      </Button>
    );
  }
  function onSubmit(values: ExportRequestFormValues) {
    setFormError(null);
    const payload = {
      reportKey: values.reportKey.trim(),
      format: values.format,
      filters,
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const reportError = fieldError(form.formState.errors.reportKey?.message);
  const formatError = fieldError(form.formState.errors.format?.message);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant={triggerVariant}>
          <Download01Icon aria-hidden="true" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogErrorBoundary
          fallbackMessage={(tAll as unknown as (key: string) => string)(
            "errors.unexpected",
          )}
        >
          <DialogHeader>
            <DialogTitle>{t("export.dialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("export.dialogDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              {reportKey ? (
                <Field>
                  <FieldLabel>{t("export.report")}</FieldLabel>
                  <p className="text-sm text-foreground">
                    {reportTitle ?? reportKey}
                  </p>
                </Field>
              ) : (
                <Field>
                  <FieldLabel htmlFor="report-export-report">
                    {t("export.report")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="reportKey"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="report-export-report"
                          aria-invalid={Boolean(
                            form.formState.errors.reportKey,
                          )}
                        >
                          <SelectValue
                            placeholder={t("export.reportPlaceholder")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {(reportOptions ?? []).map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <FieldError>{reportError}</FieldError>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="report-export-format">
                  {t("export.format")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="format"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="report-export-format"
                        aria-invalid={Boolean(form.formState.errors.format)}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="XLSX">
                          {t("export.formatXlsx")}
                        </SelectItem>
                        <SelectItem value="HTML">
                          {t("export.formatHtml")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError>{formatError}</FieldError>
              </Field>
              <FormAlert message={formError} />
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={hook.isPending}>
                {hook.isPending ? <Spinner /> : null}
                {t("export.submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
