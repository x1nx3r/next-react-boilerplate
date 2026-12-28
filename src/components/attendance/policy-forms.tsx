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
import {
  updateAttendancePolicySettingsAction,
  updateLeavePolicySettingsAction,
} from "@/lib/attendance/ui-actions";
import { translateAttendanceFieldError } from "./helpers";
import { resolveAttendanceActionError } from "./schemas";
import {
  LEAVE_APPROVAL_TIERS,
  attendancePolicyFormSchema,
  leavePolicyFormSchema,
  type AttendancePolicyFormValues,
  type LeavePolicyFormValues,
  type LeaveApprovalTier,
} from "./policy-settings";
import {
  WFH_QUOTA_PERIODS,
  type WfhQuotaPeriodValue,
} from "@/lib/attendance/wfh-quota";

type Translate = (key: string) => string;

function ApplyChangesCard({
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
  const t = useTranslations("attendance.policy");
  const tAttendance = useTranslations("attendance");
  const tValidation = useTranslations("validation");
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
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
            <FieldLabel htmlFor="policy-effective-from">
              {t("fields.effectiveFrom")}
            </FieldLabel>
            <Input
              id="policy-effective-from"
              type="date"
              aria-invalid={!!form.formState.errors.effectiveFrom}
              {...form.register("effectiveFrom")}
            />
            <FieldError>
              {fieldError(form.formState.errors.effectiveFrom?.message)}
            </FieldError>
          </Field>
          <Field data-invalid={!!form.formState.errors.reason}>
            <FieldLabel htmlFor="policy-reason">
              {t("fields.reason")}
            </FieldLabel>
            <Textarea
              id="policy-reason"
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

export function AttendancePolicyForm({
  defaultValues,
}: {
  defaultValues: AttendancePolicyFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("attendance.policy");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<AttendancePolicyFormValues>({
    resolver: zodResolver(attendancePolicyFormSchema),
    defaultValues,
  });
  const holidays = useFieldArray({
    control: form.control,
    name: "holidays",
  });
  const devices = useFieldArray({
    control: form.control,
    name: "device_registry",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const photoRequired = useWatch({
    control: form.control,
    name: "photo_required",
  });
  const wfhEnabled = useWatch({ control: form.control, name: "wfh_enabled" });
  const wfhQuotaPeriod = useWatch({
    control: form.control,
    name: "wfh_quota_period",
  });
  const offlineEnabled = useWatch({
    control: form.control,
    name: "offline_enabled",
  });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(updateAttendancePolicySettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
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
        <FormAlert message={formError} />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">
                {t("sections.attendance")}
              </h2>
            </CardTitle>
            <CardDescription>{t("descriptions.attendance")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field
                data-invalid={!!form.formState.errors.late_tolerance_minutes}
              >
                <FieldLabel htmlFor="policy-late-tolerance">
                  {t("fields.lateToleranceMinutes")}
                </FieldLabel>
                <Input
                  id="policy-late-tolerance"
                  type="number"
                  min={0}
                  step="1"
                  aria-invalid={!!form.formState.errors.late_tolerance_minutes}
                  {...form.register("late_tolerance_minutes")}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.late_tolerance_minutes?.message,
                  )}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.geofence_radius_m}>
                <FieldLabel htmlFor="policy-geofence-radius">
                  {t("fields.geofenceRadiusM")}
                </FieldLabel>
                <Input
                  id="policy-geofence-radius"
                  type="number"
                  min={1}
                  step="1"
                  aria-invalid={!!form.formState.errors.geofence_radius_m}
                  {...form.register("geofence_radius_m")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.geofence_radius_m?.message)}
                </FieldError>
              </Field>
              <Field
                data-invalid={!!form.formState.errors.correction_window_days}
              >
                <FieldLabel htmlFor="policy-correction-window">
                  {t("fields.correctionWindowDays")}
                </FieldLabel>
                <Input
                  id="policy-correction-window"
                  type="number"
                  min={0}
                  step="1"
                  aria-invalid={!!form.formState.errors.correction_window_days}
                  {...form.register("correction_window_days")}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.correction_window_days?.message,
                  )}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.wfh_quota_period}>
                <FieldLabel htmlFor="policy-wfh-quota-period">
                  {t("fields.wfhQuotaPeriod")}
                </FieldLabel>
                <Select
                  value={wfhQuotaPeriod}
                  onValueChange={(value) =>
                    form.setValue(
                      "wfh_quota_period",
                      value as WfhQuotaPeriodValue,
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="policy-wfh-quota-period"
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WFH_QUOTA_PERIODS.map((period) => (
                      <SelectItem key={period} value={period}>
                        {t(`wfhQuotaPeriods.${period}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t("fields.wfhQuotaPeriodHint")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.wfh_quota_period?.message)}
                </FieldError>
              </Field>
              {wfhQuotaPeriod === "WEEKLY" ? (
                <Field
                  data-invalid={!!form.formState.errors.wfh_weekly_quota_days}
                >
                  <FieldLabel htmlFor="policy-wfh-weekly-quota">
                    {t("fields.wfhWeeklyQuotaDays")}
                  </FieldLabel>
                  <Input
                    id="policy-wfh-weekly-quota"
                    type="number"
                    min={0}
                    step="1"
                    aria-invalid={!!form.formState.errors.wfh_weekly_quota_days}
                    {...form.register("wfh_weekly_quota_days")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.wfhWeeklyQuotaHint")}
                  </p>
                  <FieldError>
                    {fieldError(
                      form.formState.errors.wfh_weekly_quota_days?.message,
                    )}
                  </FieldError>
                </Field>
              ) : (
                <Field
                  data-invalid={!!form.formState.errors.wfh_monthly_quota_days}
                >
                  <FieldLabel htmlFor="policy-wfh-quota">
                    {t("fields.wfhMonthlyQuotaDays")}
                  </FieldLabel>
                  <Input
                    id="policy-wfh-quota"
                    type="number"
                    min={0}
                    step="1"
                    aria-invalid={
                      !!form.formState.errors.wfh_monthly_quota_days
                    }
                    {...form.register("wfh_monthly_quota_days")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.wfhMonthlyQuotaHint")}
                  </p>
                  <FieldError>
                    {fieldError(
                      form.formState.errors.wfh_monthly_quota_days?.message,
                    )}
                  </FieldError>
                </Field>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="policy-photo-required">
                    {t("fields.photoRequired")}
                  </FieldLabel>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.photoRequiredHint")}
                  </p>
                </div>
                <Switch
                  id="policy-photo-required"
                  checked={Boolean(photoRequired)}
                  onCheckedChange={(checked) =>
                    form.setValue("photo_required", checked, {
                      shouldValidate: true,
                    })
                  }
                />
              </div>
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="policy-wfh-enabled">
                    {t("fields.wfhEnabled")}
                  </FieldLabel>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.wfhEnabledHint")}
                  </p>
                </div>
                <Switch
                  id="policy-wfh-enabled"
                  checked={Boolean(wfhEnabled)}
                  onCheckedChange={(checked) =>
                    form.setValue("wfh_enabled", checked, {
                      shouldValidate: true,
                    })
                  }
                />
              </div>
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="policy-offline-enabled">
                    {t("fields.offlineEnabled")}
                  </FieldLabel>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.offlineEnabledHint")}
                  </p>
                </div>
                <Switch
                  id="policy-offline-enabled"
                  checked={Boolean(offlineEnabled)}
                  onCheckedChange={(checked) =>
                    form.setValue("offline_enabled", checked, {
                      shouldValidate: true,
                    })
                  }
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">{t("fields.holidays")}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.holidaysHint")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => holidays.append({ date: "" })}
                >
                  <PlusIcon />
                  {t("actions.addHoliday")}
                </Button>
              </div>
              {holidays.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("fields.noHolidays")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {holidays.fields.map((field, index) => {
                    const rowErrors = form.formState.errors.holidays?.[index];
                    return (
                      <div key={field.id} className="flex items-end gap-2">
                        <Field data-invalid={!!rowErrors?.date}>
                          <FieldLabel
                            htmlFor={`policy-holiday-${field.id}`}
                            className="sr-only"
                          >
                            {t("fields.holidayDate")}
                          </FieldLabel>
                          <Input
                            id={`policy-holiday-${field.id}`}
                            type="date"
                            aria-invalid={!!rowErrors?.date}
                            {...form.register(`holidays.${index}.date`)}
                          />
                          <FieldError>
                            {fieldError(rowErrors?.date?.message)}
                          </FieldError>
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${t("actions.removeHoliday")} ${index + 1}`}
                          onClick={() => holidays.remove(index)}
                        >
                          <Trash02Icon />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">
                    {t("fields.deviceRegistry")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.deviceRegistryHint")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => devices.append({ deviceId: "" })}
                >
                  <PlusIcon />
                  {t("actions.addDevice")}
                </Button>
              </div>
              {devices.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("fields.noDevices")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {devices.fields.map((field, index) => {
                    const rowErrors =
                      form.formState.errors.device_registry?.[index];
                    return (
                      <div key={field.id} className="flex items-end gap-2">
                        <Field data-invalid={!!rowErrors?.deviceId}>
                          <FieldLabel
                            htmlFor={`policy-device-${field.id}`}
                            className="sr-only"
                          >
                            {t("fields.deviceId")}
                          </FieldLabel>
                          <Input
                            id={`policy-device-${field.id}`}
                            placeholder={t("fields.deviceIdPlaceholder")}
                            aria-invalid={!!rowErrors?.deviceId}
                            {...form.register(
                              `device_registry.${index}.deviceId`,
                            )}
                          />
                          <FieldError>
                            {fieldError(rowErrors?.deviceId?.message)}
                          </FieldError>
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${t("actions.removeDevice")} ${index + 1}`}
                          onClick={() => devices.remove(index)}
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
        <ApplyChangesCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}

export function LeavePolicyForm({
  defaultValues,
}: {
  defaultValues: LeavePolicyFormValues;
}) {
  const router = useRouter();
  const t = useTranslations("attendance.policy");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LeavePolicyFormValues>({
    resolver: zodResolver(leavePolicyFormSchema),
    defaultValues,
  });
  const tiers = useFieldArray({
    control: form.control,
    name: "approval_tiers",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const allowBackdated = useWatch({
    control: form.control,
    name: "allow_backdated",
  });
  const tierValues = useWatch({
    control: form.control,
    name: "approval_tiers",
  });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(updateLeavePolicySettingsAction, {
    onSuccess: ({ data }) => {
      const saved = data?.saved ?? 0;
      toast.success(t(saved > 0 ? "messages.saved" : "messages.noChanges"));
      setFormError(null);
      if (saved > 0) {
        form.reset({ ...form.getValues(), reason: "" });
        router.refresh();
      }
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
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
        <FormAlert message={formError} />
        <input type="hidden" {...form.register("companyId")} />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="text-lg font-medium">{t("sections.leave")}</h2>
            </CardTitle>
            <CardDescription>{t("descriptions.leave")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-1">
                  <p className="text-sm font-medium">
                    {t("fields.approvalTiers")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("fields.approvalTiersHint")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => tiers.append({ tier: "MANAGER" })}
                >
                  <PlusIcon />
                  {t("actions.addTier")}
                </Button>
              </div>
              {tiers.fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("fields.noTiers")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {tiers.fields.map((field, index) => {
                    const rowErrors =
                      form.formState.errors.approval_tiers?.[index];
                    const current = tierValues?.[index]?.tier ?? field.tier;
                    return (
                      <div key={field.id} className="flex items-end gap-2">
                        <Field data-invalid={!!rowErrors?.tier}>
                          <FieldLabel
                            htmlFor={`policy-tier-${field.id}`}
                            className="sr-only"
                          >
                            {t("fields.approvalTiers")}
                          </FieldLabel>
                          <Select
                            value={current}
                            onValueChange={(value) =>
                              form.setValue(
                                `approval_tiers.${index}.tier`,
                                value as LeaveApprovalTier,
                                { shouldValidate: true },
                              )
                            }
                          >
                            <SelectTrigger
                              id={`policy-tier-${field.id}`}
                              className="w-full sm:w-72"
                              aria-invalid={!!rowErrors?.tier}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {LEAVE_APPROVAL_TIERS.map((tier) => (
                                <SelectItem key={tier} value={tier}>
                                  {t(`options.tiers.${tier}`)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FieldError>
                            {fieldError(rowErrors?.tier?.message)}
                          </FieldError>
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${t("actions.removeTier")} ${index + 1}`}
                          onClick={() => tiers.remove(index)}
                        >
                          <Trash02Icon />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                data-invalid={!!form.formState.errors.carry_forward_default_pct}
              >
                <FieldLabel htmlFor="policy-carry-forward-pct">
                  {t("fields.carryForwardDefaultPct")}
                </FieldLabel>
                <Input
                  id="policy-carry-forward-pct"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  aria-invalid={
                    !!form.formState.errors.carry_forward_default_pct
                  }
                  {...form.register("carry_forward_default_pct")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("fields.carryForwardDefaultPctHint")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.carry_forward_default_pct?.message,
                  )}
                </FieldError>
              </Field>
              <Field
                data-invalid={!!form.formState.errors.carry_forward_expiry}
              >
                <FieldLabel htmlFor="policy-carry-forward-expiry">
                  {t("fields.carryForwardExpiry")}
                </FieldLabel>
                <Input
                  id="policy-carry-forward-expiry"
                  placeholder="03-31"
                  aria-invalid={!!form.formState.errors.carry_forward_expiry}
                  {...form.register("carry_forward_expiry")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("fields.carryForwardExpiryHint")}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.carry_forward_expiry?.message,
                  )}
                </FieldError>
              </Field>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3 sm:max-w-md">
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="policy-allow-backdated">
                  {t("fields.allowBackdated")}
                </FieldLabel>
                <p className="text-xs text-muted-foreground">
                  {t("fields.allowBackdatedHint")}
                </p>
              </div>
              <Switch
                id="policy-allow-backdated"
                checked={Boolean(allowBackdated)}
                onCheckedChange={(checked) =>
                  form.setValue("allow_backdated", checked, {
                    shouldValidate: true,
                  })
                }
              />
            </div>
          </CardContent>
        </Card>
        <ApplyChangesCard
          form={form as never}
          companyId={companyId}
          pending={action.isPending}
        />
      </FieldGroup>
    </form>
  );
}
