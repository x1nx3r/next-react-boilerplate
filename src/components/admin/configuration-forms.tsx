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
import { Checkbox } from "@/components/ui/checkbox";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  updateDocumentsSettingsAction,
  updateEmploymentSettingsAction,
  updateNotificationSettingsAction,
  updateOrganizationSettingsAction,
  updatePerformanceSettingsAction,
} from "@/lib/platform/configuration-actions";
import {
  CONTRACT_ALERT_UNITS,
  SELF_SERVICE_FIELD_OPTIONS,
  documentsConfigFormSchema,
  employmentConfigFormSchema,
  notificationConfigFormSchema,
  organizationConfigFormSchema,
  performanceConfigFormSchema,
  type ContractAlertUnit,
  type DocumentsFormValues,
  type EmploymentFormValues,
  type NotificationFormValues,
  type OrganizationFormValues,
  type PerformanceFormValues,
  type SelfServiceField,
} from "./configuration-settings";

type Translate = (key: string) => string;

function useFieldError() {
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  return (message?: string) => {
    if (!message) return undefined;
    if (message.startsWith("validation.")) {
      return translateFieldError(message, tValidation as unknown as Translate);
    }
    return (tAll as unknown as Translate)(message);
  };
}

function ApplyCard({
  form,
  companyId,
  pending,
}: {
  form: {
    register: (name: "effectiveFrom" | "reason") => object;
    formState: { errors: Record<string, { message?: string } | undefined> };
  };
  companyId: string | null;
  pending: boolean;
}) {
  const t = useTranslations("admin.configuration");
  const fieldError = useFieldError();
  return (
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
            <FieldLabel htmlFor="config-effective-from">
              {t("fields.effectiveFrom")}
            </FieldLabel>
            <Input
              id="config-effective-from"
              type="date"
              aria-invalid={!!form.formState.errors.effectiveFrom}
              {...form.register("effectiveFrom")}
            />
            <FieldError>
              {fieldError(form.formState.errors.effectiveFrom?.message)}
            </FieldError>
          </Field>
          <Field data-invalid={!!form.formState.errors.reason}>
            <FieldLabel htmlFor="config-reason">
              {t("fields.reason")}
            </FieldLabel>
            <Textarea
              id="config-reason"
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
          {companyId ? t("notes.companyOverride") : t("notes.tenantDefault")}
        </p>
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner /> : null}
            {t("actions.save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function SwitchField({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
      <div className="flex flex-col gap-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function actionErrorMessage(error: { serverError?: string }): string {
  return error.serverError ?? "errors.unexpected";
}

export function OrganizationConfigForm({
  defaultValues,
}: {
  defaultValues: OrganizationFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("admin.configuration");
  const tAll = useTranslations();
  const fieldError = useFieldError();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationConfigFormSchema),
    defaultValues,
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const action = useAction(updateOrganizationSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => setFormError(actionErrorMessage(error)),
  });
  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setFormError(null);
        action.execute(values);
      })}
      noValidate
    >
      <FieldGroup className="gap-6">
        <FormAlert
          message={formError ? (tAll as unknown as Translate)(formError) : null}
        />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("tabs.organization")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.organization")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field data-invalid={!!form.formState.errors.max_org_depth}>
                <FieldLabel htmlFor="config-max-org-depth">
                  {t("fields.max_org_depth")}
                </FieldLabel>
                <Input
                  id="config-max-org-depth"
                  type="number"
                  min={1}
                  step="1"
                  aria-invalid={!!form.formState.errors.max_org_depth}
                  {...form.register("max_org_depth")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.max_org_depth")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.max_org_depth?.message)}
                </FieldError>
              </Field>
            </div>
          </CardContent>
        </Card>
        <ApplyCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}

export function EmploymentConfigForm({
  defaultValues,
}: {
  defaultValues: EmploymentFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("admin.configuration");
  const tAll = useTranslations();
  const fieldError = useFieldError();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EmploymentFormValues>({
    resolver: zodResolver(employmentConfigFormSchema),
    defaultValues,
  });
  const domains = useFieldArray({
    control: form.control,
    name: "allowed_email_domains",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const unit = useWatch({ control: form.control, name: "contract_alert_unit" });
  const workingWeek =
    useWatch({ control: form.control, name: "working_week" }) ?? [];
  const selfServiceFields =
    useWatch({ control: form.control, name: "self_service_fields" }) ?? [];
  const onboardingGate = useWatch({
    control: form.control,
    name: "onboarding_gate_activation",
  });
  const action = useAction(updateEmploymentSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => setFormError(actionErrorMessage(error)),
  });
  function toggleWeek(day: number, checked: boolean) {
    const next = checked
      ? [...new Set([...workingWeek, day])].sort((a, b) => a - b)
      : workingWeek.filter((value) => value !== day);
    form.setValue("working_week", next, { shouldValidate: true });
  }
  function toggleSelfService(field: SelfServiceField, checked: boolean) {
    const next = checked
      ? [...new Set([...selfServiceFields, field])]
      : selfServiceFields.filter((value) => value !== field);
    form.setValue("self_service_fields", next, { shouldValidate: true });
  }
  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setFormError(null);
        action.execute(values);
      })}
      noValidate
    >
      <FieldGroup className="gap-6">
        <FormAlert
          message={formError ? (tAll as unknown as Translate)(formError) : null}
        />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("tabs.employment")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.employment")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                data-invalid={!!form.formState.errors.probation_default_days}
              >
                <FieldLabel htmlFor="config-probation-days">
                  {t("fields.probation_default_days")}
                </FieldLabel>
                <Input
                  id="config-probation-days"
                  type="number"
                  min={0}
                  step="1"
                  aria-invalid={!!form.formState.errors.probation_default_days}
                  {...form.register("probation_default_days")}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.probation_default_days?.message,
                  )}
                </FieldError>
              </Field>
              <Field
                data-invalid={!!form.formState.errors.contract_alert_amount}
              >
                <FieldLabel htmlFor="config-contract-alert-amount">
                  {t("fields.contract_alert_amount")}
                </FieldLabel>
                <Input
                  id="config-contract-alert-amount"
                  type="number"
                  min={1}
                  step="1"
                  aria-invalid={!!form.formState.errors.contract_alert_amount}
                  {...form.register("contract_alert_amount")}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.contract_alert_amount?.message,
                  )}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.contract_alert_unit}>
                <FieldLabel htmlFor="config-contract-alert-unit">
                  {t("fields.contract_alert_unit")}
                </FieldLabel>
                <Select
                  value={unit}
                  onValueChange={(value) =>
                    form.setValue(
                      "contract_alert_unit",
                      value as ContractAlertUnit,
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="config-contract-alert-unit"
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTRACT_ALERT_UNITS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {t(`options.contractUnits.${value}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field data-invalid={!!form.formState.errors.working_week}>
              <FieldLabel>{t("fields.working_week")}</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                  <label
                    key={day}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={workingWeek.includes(day)}
                      onCheckedChange={(checked) =>
                        toggleWeek(day, checked === true)
                      }
                    />
                    <span>
                      {(t as unknown as Translate)(`weekdays.${day}`)}
                    </span>
                  </label>
                ))}
              </div>
              <FieldError>
                {fieldError(form.formState.errors.working_week?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.self_service_fields}>
              <FieldLabel>{t("fields.self_service_fields")}</FieldLabel>
              <p className="text-xs text-muted-foreground">
                {t("hints.self_service_fields")}
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SELF_SERVICE_FIELD_OPTIONS.map((field) => (
                  <label
                    key={field}
                    className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    <Checkbox
                      checked={selfServiceFields.includes(field)}
                      onCheckedChange={(checked) =>
                        toggleSelfService(field, checked === true)
                      }
                    />
                    <span>{t(`options.selfService.${field}`)}</span>
                  </label>
                ))}
              </div>
              <FieldError>
                {fieldError(form.formState.errors.self_service_fields?.message)}
              </FieldError>
            </Field>
            <SwitchField
              id="config-onboarding-gate"
              label={t("fields.onboarding_gate_activation")}
              hint={t("hints.onboarding_gate_activation")}
              checked={Boolean(onboardingGate)}
              onCheckedChange={(checked) =>
                form.setValue("onboarding_gate_activation", checked, {
                  shouldValidate: true,
                })
              }
            />
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">
                    {t("fields.allowed_email_domains")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("hints.allowed_email_domains")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => domains.append({ domain: "" })}
                >
                  <PlusIcon />
                  {t("actions.addDomain")}
                </Button>
              </div>
              {domains.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("empty.noDomains")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {domains.fields.map((field, index) => {
                    const rowErrors =
                      form.formState.errors.allowed_email_domains?.[index];
                    return (
                      <div key={field.id} className="flex items-end gap-2">
                        <Field data-invalid={!!rowErrors?.domain}>
                          <FieldLabel
                            htmlFor={`config-domain-${field.id}`}
                            className="sr-only"
                          >
                            {t("fields.domain")}
                          </FieldLabel>
                          <Input
                            id={`config-domain-${field.id}`}
                            placeholder={t("fields.domainPlaceholder")}
                            aria-invalid={!!rowErrors?.domain}
                            {...form.register(
                              `allowed_email_domains.${index}.domain`,
                            )}
                          />
                          <FieldError>
                            {fieldError(rowErrors?.domain?.message)}
                          </FieldError>
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${t("actions.removeDomain")} ${index + 1}`}
                          onClick={() => domains.remove(index)}
                        >
                          <Trash02Icon />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
        <ApplyCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}

export function PerformanceConfigForm({
  defaultValues,
}: {
  defaultValues: PerformanceFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("admin.configuration");
  const tAll = useTranslations();
  const fieldError = useFieldError();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PerformanceFormValues>({
    resolver: zodResolver(performanceConfigFormSchema),
    defaultValues,
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const calibration = useWatch({
    control: form.control,
    name: "calibration_enabled",
  });
  const enable360 = useWatch({ control: form.control, name: "enable_360" });
  const tenPoint = useWatch({
    control: form.control,
    name: "allow_ten_point_scale",
  });
  const peerAnonymous = useWatch({
    control: form.control,
    name: "peer_anonymous",
  });
  const action = useAction(updatePerformanceSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => setFormError(actionErrorMessage(error)),
  });
  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setFormError(null);
        action.execute(values);
      })}
      noValidate
    >
      <FieldGroup className="gap-6">
        <FormAlert
          message={formError ? (tAll as unknown as Translate)(formError) : null}
        />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("tabs.performance")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.performance")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field data-invalid={!!form.formState.errors.rating_scale}>
                <FieldLabel htmlFor="config-rating-scale">
                  {t("fields.rating_scale")}
                </FieldLabel>
                <Input
                  id="config-rating-scale"
                  type="number"
                  min={1}
                  max={10}
                  step="1"
                  aria-invalid={!!form.formState.errors.rating_scale}
                  {...form.register("rating_scale")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.rating_scale")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.rating_scale?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.default_kpi_weight}>
                <FieldLabel htmlFor="config-kpi-weight">
                  {t("fields.default_kpi_weight")}
                </FieldLabel>
                <Input
                  id="config-kpi-weight"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  aria-invalid={!!form.formState.errors.default_kpi_weight}
                  {...form.register("default_kpi_weight")}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.default_kpi_weight?.message,
                  )}
                </FieldError>
              </Field>
              <Field
                data-invalid={!!form.formState.errors.default_competency_weight}
              >
                <FieldLabel htmlFor="config-competency-weight">
                  {t("fields.default_competency_weight")}
                </FieldLabel>
                <Input
                  id="config-competency-weight"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  aria-invalid={
                    !!form.formState.errors.default_competency_weight
                  }
                  {...form.register("default_competency_weight")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.default_weights")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.default_competency_weight?.message,
                  )}
                </FieldError>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SwitchField
                id="config-calibration"
                label={t("fields.calibration_enabled")}
                checked={Boolean(calibration)}
                onCheckedChange={(checked) =>
                  form.setValue("calibration_enabled", checked, {
                    shouldValidate: true,
                  })
                }
              />
              <SwitchField
                id="config-enable-360"
                label={t("fields.enable_360")}
                checked={Boolean(enable360)}
                onCheckedChange={(checked) =>
                  form.setValue("enable_360", checked, {
                    shouldValidate: true,
                  })
                }
              />
              <SwitchField
                id="config-ten-point"
                label={t("fields.allow_ten_point_scale")}
                hint={t("hints.allow_ten_point_scale")}
                checked={Boolean(tenPoint)}
                onCheckedChange={(checked) =>
                  form.setValue("allow_ten_point_scale", checked, {
                    shouldValidate: true,
                  })
                }
              />
              <SwitchField
                id="config-peer-anonymous"
                label={t("fields.peer_anonymous")}
                hint={t("hints.peer_anonymous")}
                checked={Boolean(peerAnonymous)}
                onCheckedChange={(checked) =>
                  form.setValue("peer_anonymous", checked, {
                    shouldValidate: true,
                  })
                }
              />
            </div>
          </CardContent>
        </Card>
        <ApplyCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}

export function DocumentsConfigForm({
  defaultValues,
}: {
  defaultValues: DocumentsFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("admin.configuration");
  const tAll = useTranslations();
  const fieldError = useFieldError();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DocumentsFormValues>({
    resolver: zodResolver(documentsConfigFormSchema),
    defaultValues,
  });
  const types = useFieldArray({
    control: form.control,
    name: "reusable_document_types",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const action = useAction(updateDocumentsSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => setFormError(actionErrorMessage(error)),
  });
  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setFormError(null);
        action.execute(values);
      })}
      noValidate
    >
      <FieldGroup className="gap-6">
        <FormAlert
          message={formError ? (tAll as unknown as Translate)(formError) : null}
        />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("tabs.documents")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.documents")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.max_upload_mb}>
                <FieldLabel htmlFor="config-max-upload">
                  {t("fields.max_upload_mb")}
                </FieldLabel>
                <Input
                  id="config-max-upload"
                  type="number"
                  min={1}
                  step="1"
                  aria-invalid={!!form.formState.errors.max_upload_mb}
                  {...form.register("max_upload_mb")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.max_upload_mb")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.max_upload_mb?.message)}
                </FieldError>
              </Field>
              <Field
                data-invalid={!!form.formState.errors.export_retention_hours}
              >
                <FieldLabel htmlFor="config-export-retention">
                  {t("fields.export_retention_hours")}
                </FieldLabel>
                <Input
                  id="config-export-retention"
                  type="number"
                  min={1}
                  step="1"
                  aria-invalid={!!form.formState.errors.export_retention_hours}
                  {...form.register("export_retention_hours")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("hints.export_retention_hours")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.export_retention_hours?.message,
                  )}
                </FieldError>
              </Field>
            </div>
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">
                    {t("fields.reusable_document_types")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("hints.reusable_document_types")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => types.append({ code: "" })}
                >
                  <PlusIcon />
                  {t("actions.addDocumentType")}
                </Button>
              </div>
              {types.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("empty.noDocumentTypes")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {types.fields.map((field, index) => {
                    const rowErrors =
                      form.formState.errors.reusable_document_types?.[index];
                    return (
                      <div key={field.id} className="flex items-end gap-2">
                        <Field data-invalid={!!rowErrors?.code}>
                          <FieldLabel
                            htmlFor={`config-doc-type-${field.id}`}
                            className="sr-only"
                          >
                            {t("fields.documentCode")}
                          </FieldLabel>
                          <Input
                            id={`config-doc-type-${field.id}`}
                            className="font-mono uppercase"
                            placeholder={t("fields.documentCodePlaceholder")}
                            aria-invalid={!!rowErrors?.code}
                            {...form.register(
                              `reusable_document_types.${index}.code`,
                            )}
                          />
                          <FieldError>
                            {fieldError(rowErrors?.code?.message)}
                          </FieldError>
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${t("actions.removeDocumentType")} ${index + 1}`}
                          onClick={() => types.remove(index)}
                        >
                          <Trash02Icon />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
        <ApplyCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}

export function NotificationConfigForm({
  defaultValues,
}: {
  defaultValues: NotificationFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("admin.configuration");
  const tAll = useTranslations();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<NotificationFormValues>({
    resolver: zodResolver(notificationConfigFormSchema),
    defaultValues,
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const emailEnabled = useWatch({
    control: form.control,
    name: "email_enabled",
  });
  const action = useAction(updateNotificationSettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) => setFormError(actionErrorMessage(error)),
  });
  return (
    <form
      onSubmit={form.handleSubmit((values) => {
        setFormError(null);
        action.execute(values);
      })}
      noValidate
    >
      <FieldGroup className="gap-6">
        <FormAlert
          message={formError ? (tAll as unknown as Translate)(formError) : null}
        />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("tabs.notification")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.notification")}</CardDescription>
          </CardHeader>
          <CardContent>
            <SwitchField
              id="config-email-enabled"
              label={t("fields.email_enabled")}
              hint={t("hints.email_enabled")}
              checked={Boolean(emailEnabled)}
              onCheckedChange={(checked) =>
                form.setValue("email_enabled", checked, {
                  shouldValidate: true,
                })
              }
            />
          </CardContent>
        </Card>
        <ApplyCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}
