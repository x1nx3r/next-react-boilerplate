"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { updatePayrollSettingsAction } from "@/lib/payroll/ui-actions";
import {
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import {
  BPJS_FORM_CATEGORIES,
  MONTHLYIZATION_METHODS,
  PRORATION_METHODS,
  PTKP_FORM_STATUSES,
  TAX_METHODS,
  payrollSettingsFormSchema,
  type PayrollSettingsFormValues,
} from "./settings";

type Translate = (key: string) => string;

export function PayrollSettingsForm({
  defaultValues,
}: {
  defaultValues: PayrollSettingsFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.settings");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PayrollSettingsFormValues>({
    resolver: zodResolver(payrollSettingsFormSchema),
    defaultValues,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "ter_table",
  });
  const paymentEnabled = useWatch({
    control: form.control,
    name: "payment_enabled",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const prorationMethod = useWatch({
    control: form.control,
    name: "proration_method",
  });
  const taxMethod = useWatch({ control: form.control, name: "tax_method" });
  const monthlyizationMethod = useWatch({
    control: form.control,
    name: "monthlyization_method",
  });

  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );

  const action = useAction(updatePayrollSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        const current = form.getValues();
        form.reset({ ...current, reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      );
    },
  });

  function onSubmit(values: PayrollSettingsFormValues) {
    setFormError(null);
    action.execute(values);
  }

  const terRootError = (
    form.formState.errors.ter_table as { message?: string } | undefined
  )?.message;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-6">
        <FormAlert message={formError} />
        <input type="hidden" {...form.register("companyId")} />

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">
                {t("sections.calculation")}
              </h2>
            </CardTitle>
            <CardDescription>{t("descriptions.calculation")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field data-invalid={!!form.formState.errors.proration_method}>
                <FieldLabel htmlFor="payroll-setting-proration">
                  {t("fields.proration_method")}
                </FieldLabel>
                <Select
                  value={prorationMethod}
                  onValueChange={(value) =>
                    form.setValue(
                      "proration_method",
                      value as PayrollSettingsFormValues["proration_method"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="payroll-setting-proration"
                    className="w-full"
                    aria-invalid={!!form.formState.errors.proration_method}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRORATION_METHODS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`options.proration.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.proration_method?.message)}
                </FieldError>
              </Field>

              <Field data-invalid={!!form.formState.errors.tax_method}>
                <FieldLabel htmlFor="payroll-setting-tax">
                  {t("fields.tax_method")}
                </FieldLabel>
                <Select
                  value={taxMethod}
                  onValueChange={(value) =>
                    form.setValue(
                      "tax_method",
                      value as PayrollSettingsFormValues["tax_method"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="payroll-setting-tax"
                    className="w-full"
                    aria-invalid={!!form.formState.errors.tax_method}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAX_METHODS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`options.tax.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.tax_method?.message)}
                </FieldError>
              </Field>

              <Field
                data-invalid={!!form.formState.errors.monthlyization_method}
              >
                <FieldLabel htmlFor="payroll-setting-monthlyization">
                  {t("fields.monthlyization_method")}
                </FieldLabel>
                <Select
                  value={monthlyizationMethod}
                  onValueChange={(value) =>
                    form.setValue(
                      "monthlyization_method",
                      value as PayrollSettingsFormValues["monthlyization_method"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="payroll-setting-monthlyization"
                    className="w-full"
                    aria-invalid={!!form.formState.errors.monthlyization_method}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHLYIZATION_METHODS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`options.monthlyization.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(
                    form.formState.errors.monthlyization_method?.message,
                  )}
                </FieldError>
              </Field>

              <Field data-invalid={!!form.formState.errors.variance_threshold}>
                <FieldLabel htmlFor="payroll-setting-variance">
                  {t("fields.variance_threshold")}
                </FieldLabel>
                <Input
                  id="payroll-setting-variance"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  aria-invalid={!!form.formState.errors.variance_threshold}
                  {...form.register("variance_threshold")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.variance_threshold")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.variance_threshold?.message,
                  )}
                </FieldError>
              </Field>

              <Field
                data-invalid={!!form.formState.errors.payslip_password_policy}
              >
                <FieldLabel htmlFor="payroll-setting-payslip-policy">
                  {t("fields.payslip_password_policy")}
                </FieldLabel>
                <Input
                  id="payroll-setting-payslip-policy"
                  className="font-mono uppercase"
                  aria-invalid={!!form.formState.errors.payslip_password_policy}
                  {...form.register("payslip_password_policy")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.payslip_password_policy")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.payslip_password_policy?.message,
                  )}
                </FieldError>
              </Field>

              <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="payroll-setting-payment">
                    {t("fields.payment_enabled")}
                  </FieldLabel>
                  <p className="text-xs text-muted-foreground">
                    {t("hints.payment_enabled")}
                  </p>
                </div>
                <Switch
                  id="payroll-setting-payment"
                  checked={Boolean(paymentEnabled)}
                  onCheckedChange={(checked) =>
                    form.setValue("payment_enabled", checked, {
                      shouldValidate: true,
                    })
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("sections.bpjs")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.bpjs")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {BPJS_FORM_CATEGORIES.map((category) => (
              <div
                key={category}
                className="flex flex-col gap-3 rounded-lg border border-border p-4"
              >
                <p className="text-sm font-medium">
                  {t(`bpjsCategories.${category}`)}
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field
                    data-invalid={
                      !!form.formState.errors.bpjs_rates?.[category]?.employee
                    }
                  >
                    <FieldLabel htmlFor={`bpjs-${category}-employee`}>
                      {t("fields.employeeRate")}
                    </FieldLabel>
                    <Input
                      id={`bpjs-${category}-employee`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      inputMode="decimal"
                      aria-invalid={
                        !!form.formState.errors.bpjs_rates?.[category]?.employee
                      }
                      {...form.register(`bpjs_rates.${category}.employee`)}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.bpjs_rates?.[category]?.employee
                          ?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field
                    data-invalid={
                      !!form.formState.errors.bpjs_rates?.[category]?.employer
                    }
                  >
                    <FieldLabel htmlFor={`bpjs-${category}-employer`}>
                      {t("fields.employerRate")}
                    </FieldLabel>
                    <Input
                      id={`bpjs-${category}-employer`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      inputMode="decimal"
                      aria-invalid={
                        !!form.formState.errors.bpjs_rates?.[category]?.employer
                      }
                      {...form.register(`bpjs_rates.${category}.employer`)}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.bpjs_rates?.[category]?.employer
                          ?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field
                    data-invalid={
                      !!form.formState.errors.bpjs_rates?.[category]?.cap
                    }
                  >
                    <FieldLabel htmlFor={`bpjs-${category}-cap`}>
                      {t("fields.cap")}
                    </FieldLabel>
                    <Input
                      id={`bpjs-${category}-cap`}
                      type="number"
                      min={0}
                      step="1"
                      inputMode="decimal"
                      placeholder={t("fields.noCapPlaceholder")}
                      aria-invalid={
                        !!form.formState.errors.bpjs_rates?.[category]?.cap
                      }
                      {...form.register(`bpjs_rates.${category}.cap`)}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.bpjs_rates?.[category]?.cap
                          ?.message,
                      )}
                    </FieldError>
                  </Field>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("sections.ptkp")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.ptkp")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PTKP_FORM_STATUSES.map((status) => (
                <Field
                  key={status}
                  data-invalid={!!form.formState.errors.ptkp_table?.[status]}
                >
                  <FieldLabel htmlFor={`ptkp-${status.replace("/", "-")}`}>
                    {status}
                  </FieldLabel>
                  <Input
                    id={`ptkp-${status.replace("/", "-")}`}
                    type="number"
                    min={0}
                    step="1"
                    inputMode="decimal"
                    aria-invalid={!!form.formState.errors.ptkp_table?.[status]}
                    {...form.register(`ptkp_table.${status}`)}
                  />
                  <FieldError>
                    {fieldError(
                      form.formState.errors.ptkp_table?.[status]?.message,
                    )}
                  </FieldError>
                </Field>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <CardTitle>
                <h2 className="text-lg font-medium">{t("sections.ter")}</h2>
              </CardTitle>
              <CardDescription>{t("descriptions.ter")}</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append({ min: "", max: "", rate: "" })}
            >
              <PlusIcon />
              {t("actions.addBracket")}
            </Button>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {fields.map((field, index) => {
              const rowErrors = form.formState.errors.ter_table?.[index];
              return (
                <div
                  key={field.id}
                  className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end"
                >
                  <Field data-invalid={!!rowErrors?.min}>
                    <FieldLabel htmlFor={`ter-${field.id}-min`}>
                      {t("fields.terMin")}
                    </FieldLabel>
                    <Input
                      id={`ter-${field.id}-min`}
                      type="number"
                      min={0}
                      step="1"
                      inputMode="decimal"
                      aria-invalid={!!rowErrors?.min}
                      {...form.register(`ter_table.${index}.min`)}
                    />
                    <FieldError>
                      {fieldError(rowErrors?.min?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!rowErrors?.max}>
                    <FieldLabel htmlFor={`ter-${field.id}-max`}>
                      {t("fields.terMax")}
                    </FieldLabel>
                    <Input
                      id={`ter-${field.id}-max`}
                      type="number"
                      min={0}
                      step="1"
                      inputMode="decimal"
                      placeholder={t("fields.noCapPlaceholder")}
                      aria-invalid={!!rowErrors?.max}
                      {...form.register(`ter_table.${index}.max`)}
                    />
                    <FieldError>
                      {fieldError(rowErrors?.max?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!rowErrors?.rate}>
                    <FieldLabel htmlFor={`ter-${field.id}-rate`}>
                      {t("fields.terRate")}
                    </FieldLabel>
                    <Input
                      id={`ter-${field.id}-rate`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.0001"
                      inputMode="decimal"
                      aria-invalid={!!rowErrors?.rate}
                      {...form.register(`ter_table.${index}.rate`)}
                    />
                    <FieldError>
                      {fieldError(rowErrors?.rate?.message)}
                    </FieldError>
                  </Field>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={fields.length <= 1}
                    aria-label={`${t("actions.removeBracket")} ${index + 1}`}
                    onClick={() => remove(index)}
                  >
                    <Trash02Icon />
                  </Button>
                </div>
              );
            })}
            {terRootError ? (
              <FieldError>{fieldError(terRootError)}</FieldError>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("sections.apply")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.apply")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                <FieldLabel htmlFor="payroll-setting-effective-from">
                  {t("fields.effectiveFrom")}
                </FieldLabel>
                <Input
                  id="payroll-setting-effective-from"
                  type="date"
                  aria-invalid={!!form.formState.errors.effectiveFrom}
                  {...form.register("effectiveFrom")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.effectiveFrom?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="payroll-setting-reason">
                  {t("fields.reason")}
                </FieldLabel>
                <Textarea
                  id="payroll-setting-reason"
                  rows={2}
                  placeholder={t("fields.reasonPlaceholder")}
                  aria-invalid={!!form.formState.errors.reason}
                  {...form.register("reason")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
                </FieldError>
              </Field>
            </div>
            <p className="text-sm text-muted-foreground">
              {companyId
                ? t("notes.companyOverride")
                : t("notes.tenantDefault")}
            </p>
            <div className="flex justify-end">
              <Button type="submit" disabled={action.isPending}>
                {action.isPending ? <Spinner /> : null}
                {t("actions.save")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </FieldGroup>
    </form>
  );
}
