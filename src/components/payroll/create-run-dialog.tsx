"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { createRunAction } from "@/lib/payroll/ui-actions";
import type { Route } from "next";
import {
  formatPayrollPeriodOptionLabel,
  generateClientRequestId,
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import { createRunFormSchema, type CreateRunFormValues } from "./schemas";
import type { PayrollPeriodOption } from "./types";

type Translate = (key: string) => string;

function buildDefaults(periods: PayrollPeriodOption[]): CreateRunFormValues {
  const preferred =
    periods.find((period) => period.status === "CLOSED") ?? periods[0];
  return {
    periodId: preferred?.id ?? "",
    runType: "REGULAR",
    reason: "",
    clientRequestId: generateClientRequestId(),
  };
}

export function CreateRunDialog({
  periods,
  locale,
}: {
  periods: PayrollPeriodOption[];
  locale: string;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.runs.createDialog");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<{
    message: string;
    context: string;
  } | null>(null);
  const periodsKey = periods
    .map((period) => `${period.id}:${period.status}`)
    .join(",");
  const formContext = `${open ? "open" : "closed"}:${periodsKey}`;
  const visibleFormError =
    formError?.context === formContext ? formError.message : null;
  const form = useForm<CreateRunFormValues>({
    resolver: zodResolver(createRunFormSchema),
    defaultValues: buildDefaults(periods),
  });
  useEffect(() => {
    form.reset(buildDefaults(periods));
    // Reset whenever the dialog opens or the available periods change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, periodsKey, form]);
  const periodId = useWatch({ control: form.control, name: "periodId" });
  const runType = useWatch({ control: form.control, name: "runType" });
  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );
  const action = useAction(createRunAction, {
    onSuccess: ({ data }) => {
      toast.success(t("success"));
      setOpen(false);
      setFormError(null);
      router.refresh();
      if (data?.runId) {
        router.push(`/payroll/runs/${data.runId}` as Route);
      }
    },
    onError: ({ error }) =>
      setFormError({
        message: (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
        context: formContext,
      }),
  });
  function onSubmit(values: CreateRunFormValues) {
    setFormError(null);
    action.execute(values);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={periods.length === 0}>
          <PlusIcon />
          {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={visibleFormError} />
              <input type="hidden" {...form.register("clientRequestId")} />
              <Field data-invalid={!!form.formState.errors.periodId}>
                <FieldLabel htmlFor="payroll-run-period">
                  {t("period")}
                </FieldLabel>
                <Select
                  value={periodId ?? ""}
                  onValueChange={(value) =>
                    form.setValue("periodId", value, { shouldValidate: true })
                  }
                >
                  <SelectTrigger id="payroll-run-period" className="w-full">
                    <SelectValue placeholder={t("periodPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {periods.map((period) => (
                      <SelectItem key={period.id} value={period.id}>
                        {formatPayrollPeriodOptionLabel(
                          period,
                          locale,
                          tPayroll as unknown as Translate,
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t("regularHint")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.periodId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.runType}>
                <FieldLabel htmlFor="payroll-run-type">
                  {t("runType")}
                </FieldLabel>
                <Select
                  value={runType}
                  onValueChange={(value) =>
                    form.setValue(
                      "runType",
                      value as CreateRunFormValues["runType"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger id="payroll-run-type" className="w-full">
                    <SelectValue placeholder={t("runTypePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="REGULAR">
                      {tPayroll("runTypes.REGULAR")}
                    </SelectItem>
                    <SelectItem value="SPECIAL">
                      {tPayroll("runTypes.SPECIAL")}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.runType?.message)}
                </FieldError>
              </Field>
              {runType === "SPECIAL" ? (
                <Field data-invalid={!!form.formState.errors.reason}>
                  <FieldLabel htmlFor="payroll-run-reason">
                    {t("reason")}
                  </FieldLabel>
                  <Textarea
                    id="payroll-run-reason"
                    aria-invalid={!!form.formState.errors.reason}
                    {...form.register("reason")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("reasonHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.reason?.message)}
                  </FieldError>
                </Field>
              ) : null}
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={action.isPending}
              >
                {tAll("common.cancel")}
              </Button>
              <Button type="submit" disabled={action.isPending}>
                {action.isPending ? <Spinner /> : null}
                {t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
