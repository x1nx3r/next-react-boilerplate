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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { openPeriodAction } from "@/lib/payroll/ui-actions";
import {
  currentPeriodMonth,
  generateClientRequestId,
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import { openPeriodFormSchema, type OpenPeriodFormValues } from "./schemas";
import type { PayrollCompanyOption } from "./types";

type Translate = (key: string) => string;

function buildDefaults(
  companies: PayrollCompanyOption[],
): OpenPeriodFormValues {
  return {
    companyId: companies[0]?.id ?? "",
    periodMonth: currentPeriodMonth(),
    cutOffDate: "",
    timezone: "",
    clientRequestId: generateClientRequestId(),
  };
}

export function OpenPeriodDialog({
  companies,
}: {
  companies: PayrollCompanyOption[];
}) {
  const router = useRouter();
  const t = useTranslations("payroll.periods.dialog");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<{
    message: string;
    context: string;
  } | null>(null);
  const companiesKey = companies.map((company) => company.id).join(",");
  const formContext = `${open ? "open" : "closed"}:${companiesKey}`;
  const visibleFormError =
    formError?.context === formContext ? formError.message : null;
  const form = useForm<OpenPeriodFormValues>({
    resolver: zodResolver(openPeriodFormSchema),
    defaultValues: buildDefaults(companies),
  });
  useEffect(() => {
    form.reset(buildDefaults(companies));
    // Reset whenever the dialog opens or the company options change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, companiesKey, form]);
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );
  const action = useAction(openPeriodAction, {
    onSuccess: () => {
      toast.success(t("success"));
      setOpen(false);
      setFormError(null);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError({
        message: (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
        context: formContext,
      }),
  });
  function onSubmit(values: OpenPeriodFormValues) {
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
        <Button type="button" size="sm" disabled={companies.length === 0}>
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
              <Field data-invalid={!!form.formState.errors.companyId}>
                <FieldLabel htmlFor="payroll-popen-company">
                  {t("company")}
                </FieldLabel>
                <Select
                  value={companyId ?? ""}
                  onValueChange={(value) =>
                    form.setValue("companyId", value, { shouldValidate: true })
                  }
                >
                  <SelectTrigger id="payroll-popen-company" className="w-full">
                    <SelectValue placeholder={t("companyPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((company) => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.code} — {company.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.companyId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.periodMonth}>
                <FieldLabel htmlFor="payroll-popen-month">
                  {t("periodMonth")}
                </FieldLabel>
                <Input
                  id="payroll-popen-month"
                  type="month"
                  placeholder="2026-12"
                  aria-invalid={!!form.formState.errors.periodMonth}
                  {...form.register("periodMonth")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.periodMonth?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.cutOffDate}>
                <FieldLabel htmlFor="payroll-popen-cutoff">
                  {t("cutOffDate")}
                </FieldLabel>
                <Input
                  id="payroll-popen-cutoff"
                  type="date"
                  aria-invalid={!!form.formState.errors.cutOffDate}
                  {...form.register("cutOffDate")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("cutOffHint")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.cutOffDate?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.timezone}>
                <FieldLabel htmlFor="payroll-popen-timezone">
                  {t("timezone")}
                </FieldLabel>
                <Input
                  id="payroll-popen-timezone"
                  placeholder="Asia/Jakarta"
                  aria-invalid={!!form.formState.errors.timezone}
                  {...form.register("timezone")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("timezoneHint")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.timezone?.message)}
                </FieldError>
              </Field>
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
