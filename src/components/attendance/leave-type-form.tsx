"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection, FormSectionGrid } from "@/components/common/form-section";
import { FormTabs } from "@/components/common/form-tabs";
import { Button } from "@/components/ui/button";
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
import {
  createLeaveTypeAction,
  updateLeaveTypeAction,
} from "@/lib/attendance/ui-actions";
import {
  generateClientRequestId,
  translateAttendanceFieldError,
} from "./helpers";
import {
  LEAVE_TYPE_ACCRUAL_METHODS,
  LEAVE_TYPE_UNITS,
  leaveTypeFormSchema,
  resolveAttendanceActionError,
  type LeaveTypeAccrualMethodFormValue,
  type LeaveTypeFormValues,
  type LeaveTypeUnitFormValue,
} from "./schemas";
import type { LeaveTypeView } from "./types";

type Translate = (key: string) => string;
type TabValue = "general" | "accrual" | "eligibility";

function defaultsFor(
  mode: "create" | "edit",
  leaveType?: LeaveTypeView,
): LeaveTypeFormValues {
  if (mode === "edit" && leaveType) {
    return {
      code: leaveType.code,
      name: leaveType.name,
      unit: leaveType.unit,
      paid: leaveType.paid,
      accrualMethod: leaveType.accrualMethod,
      annualQuota: leaveType.annualQuota ?? "",
      carryForwardCap: leaveType.carryForwardCap ?? "",
      expiryCarryForwardPct: leaveType.expiryCarryForwardPct ?? "",
      expiryMonthDay: leaveType.expiryMonthDay ?? "",
      attachmentOverDays: leaveType.attachmentOverDays ?? "",
      requiresAttachment: leaveType.requiresAttachment,
      payrollImpact: leaveType.payrollImpact,
      eligibleEmploymentTypes: leaveType.eligibleEmploymentTypes,
      clientRequestId: generateClientRequestId("leave-type"),
    };
  }
  return {
    code: "",
    name: "",
    unit: "DAY",
    paid: true,
    accrualMethod: "ANNUAL_GRANT",
    annualQuota: "12",
    carryForwardCap: "",
    expiryCarryForwardPct: "",
    expiryMonthDay: "",
    attachmentOverDays: "",
    requiresAttachment: false,
    payrollImpact: false,
    eligibleEmploymentTypes: [],
    clientRequestId: generateClientRequestId("leave-type"),
  };
}

export function LeaveTypeForm({
  mode,
  leaveType,
  employmentTypes,
}: {
  mode: "create" | "edit";
  leaveType?: LeaveTypeView;
  employmentTypes: readonly { code: string; name: string }[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.leaveTypes");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [activeTab, setActiveTab] = useState<TabValue>("general");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LeaveTypeFormValues>({
    resolver: zodResolver(leaveTypeFormSchema),
    defaultValues: defaultsFor(mode, leaveType),
  });
  const unit = useWatch({ control: form.control, name: "unit" });
  const accrualMethod = useWatch({
    control: form.control,
    name: "accrualMethod",
  });
  const paid = useWatch({ control: form.control, name: "paid" });
  const requiresAttachment = useWatch({
    control: form.control,
    name: "requiresAttachment",
  });
  const payrollImpact = useWatch({
    control: form.control,
    name: "payrollImpact",
  });
  const eligibleTypes =
    useWatch({ control: form.control, name: "eligibleEmploymentTypes" }) ?? [];
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const createHook = useAction(createLeaveTypeAction, {
    onSuccess: () => {
      toast.success(t("messages.created"));
      router.push("/leave/types" as Route);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateLeaveTypeAction, {
    onSuccess: () => {
      toast.success(t("messages.updated"));
      router.push("/leave/types" as Route);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  const pending = createHook.isPending || updateHook.isPending;
  function toggleType(code: string, checked: boolean) {
    const next = checked
      ? [...new Set([...eligibleTypes, code])]
      : eligibleTypes.filter((value) => value !== code);
    form.setValue("eligibleEmploymentTypes", next, { shouldValidate: true });
  }
  function onSubmit(values: LeaveTypeFormValues) {
    setFormError(null);
    if (mode === "edit" && leaveType) {
      updateHook.execute({ ...values, leaveTypeId: leaveType.id });
      return;
    }
    createHook.execute(values);
  }
  const errors = form.formState.errors;
  const errorCount = (fields: readonly string[]) =>
    fields.filter((field) =>
      Boolean((errors as Record<string, unknown>)[field]),
    ).length;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <FormAlert message={formError} />
        <input type="hidden" {...form.register("clientRequestId")} />
        <FormTabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as TabValue)}
          items={[
            {
              value: "general",
              label: t("tabs.general"),
              error: errorCount([
                "code",
                "name",
                "unit",
                "paid",
                "payrollImpact",
              ]),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field data-invalid={!!errors.code}>
                      <FieldLabel htmlFor="leave-type-code">
                        {t("fields.code")}
                      </FieldLabel>
                      <Input
                        id="leave-type-code"
                        className="font-mono uppercase"
                        autoComplete="off"
                        aria-invalid={!!errors.code}
                        {...form.register("code")}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("fields.codeHint")}
                      </p>
                      <FieldError>
                        {fieldError(errors.code?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.name}>
                      <FieldLabel htmlFor="leave-type-name">
                        {t("fields.name")}
                      </FieldLabel>
                      <Input
                        id="leave-type-name"
                        autoComplete="off"
                        aria-invalid={!!errors.name}
                        {...form.register("name")}
                      />
                      <FieldError>
                        {fieldError(errors.name?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.unit}>
                      <FieldLabel htmlFor="leave-type-unit">
                        {t("fields.unit")}
                      </FieldLabel>
                      <Select
                        value={unit}
                        onValueChange={(value) =>
                          form.setValue(
                            "unit",
                            value as LeaveTypeUnitFormValue,
                            { shouldValidate: true },
                          )
                        }
                      >
                        <SelectTrigger id="leave-type-unit" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEAVE_TYPE_UNITS.map((value) => (
                            <SelectItem key={value} value={value}>
                              {t(`units.${value}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="leave-type-paid">
                        {t("fields.paid")}
                      </FieldLabel>
                      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                        <Switch
                          id="leave-type-paid"
                          checked={Boolean(paid)}
                          onCheckedChange={(checked) =>
                            form.setValue("paid", checked, {
                              shouldValidate: true,
                            })
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("fields.paidHint")}
                        </p>
                      </div>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="leave-type-payroll">
                        {t("fields.payrollImpact")}
                      </FieldLabel>
                      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                        <Switch
                          id="leave-type-payroll"
                          checked={Boolean(payrollImpact)}
                          onCheckedChange={(checked) =>
                            form.setValue("payrollImpact", checked, {
                              shouldValidate: true,
                            })
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("fields.payrollImpactHint")}
                        </p>
                      </div>
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
            {
              value: "accrual",
              label: t("tabs.accrual"),
              error: errorCount([
                "accrualMethod",
                "annualQuota",
                "carryForwardCap",
                "expiryCarryForwardPct",
                "expiryMonthDay",
                "attachmentOverDays",
              ]),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field data-invalid={!!errors.accrualMethod}>
                      <FieldLabel htmlFor="leave-type-accrual">
                        {t("fields.accrualMethod")}
                      </FieldLabel>
                      <Select
                        value={accrualMethod}
                        onValueChange={(value) =>
                          form.setValue(
                            "accrualMethod",
                            value as LeaveTypeAccrualMethodFormValue,
                            { shouldValidate: true },
                          )
                        }
                      >
                        <SelectTrigger
                          id="leave-type-accrual"
                          className="w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEAVE_TYPE_ACCRUAL_METHODS.map((value) => (
                            <SelectItem key={value} value={value}>
                              {t(`accrualMethods.${value}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field data-invalid={!!errors.annualQuota}>
                      <FieldLabel htmlFor="leave-type-annual-quota">
                        {t("fields.annualQuota")}
                      </FieldLabel>
                      <Input
                        id="leave-type-annual-quota"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        aria-invalid={!!errors.annualQuota}
                        {...form.register("annualQuota")}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("fields.annualQuotaHint")}
                      </p>
                      <FieldError>
                        {fieldError(errors.annualQuota?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.carryForwardCap}>
                      <FieldLabel htmlFor="leave-type-carry-cap">
                        {t("fields.carryForwardCap")}
                      </FieldLabel>
                      <Input
                        id="leave-type-carry-cap"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        aria-invalid={!!errors.carryForwardCap}
                        {...form.register("carryForwardCap")}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("fields.carryForwardCapHint")}
                      </p>
                      <FieldError>
                        {fieldError(errors.carryForwardCap?.message)}
                      </FieldError>
                    </Field>
                  </FormSectionGrid>
                  <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                    <p className="text-sm font-medium">
                      {t("fields.expiryPolicy")}
                    </p>
                    <FormSectionGrid className="sm:grid-cols-3">
                      <Field data-invalid={!!errors.expiryCarryForwardPct}>
                        <FieldLabel htmlFor="leave-type-expiry-pct">
                          {t("fields.expiryCarryForwardPct")}
                        </FieldLabel>
                        <Input
                          id="leave-type-expiry-pct"
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          inputMode="decimal"
                          aria-invalid={!!errors.expiryCarryForwardPct}
                          {...form.register("expiryCarryForwardPct")}
                        />
                        <FieldError>
                          {fieldError(errors.expiryCarryForwardPct?.message)}
                        </FieldError>
                      </Field>
                      <Field data-invalid={!!errors.expiryMonthDay}>
                        <FieldLabel htmlFor="leave-type-expiry-date">
                          {t("fields.expiryMonthDay")}
                        </FieldLabel>
                        <Input
                          id="leave-type-expiry-date"
                          placeholder="03-31"
                          aria-invalid={!!errors.expiryMonthDay}
                          {...form.register("expiryMonthDay")}
                        />
                        <FieldError>
                          {fieldError(errors.expiryMonthDay?.message)}
                        </FieldError>
                      </Field>
                      <Field data-invalid={!!errors.attachmentOverDays}>
                        <FieldLabel htmlFor="leave-type-attachment-days">
                          {t("fields.attachmentOverDays")}
                        </FieldLabel>
                        <Input
                          id="leave-type-attachment-days"
                          type="number"
                          min={0}
                          step="1"
                          inputMode="numeric"
                          aria-invalid={!!errors.attachmentOverDays}
                          {...form.register("attachmentOverDays")}
                        />
                        <FieldError>
                          {fieldError(errors.attachmentOverDays?.message)}
                        </FieldError>
                      </Field>
                    </FormSectionGrid>
                  </div>
                </FormSection>
              ),
            },
            {
              value: "eligibility",
              label: t("tabs.eligibility"),
              error: errorCount([
                "requiresAttachment",
                "eligibleEmploymentTypes",
              ]),
              content: (
                <FormSection className="gap-5">
                  <Field>
                    <FieldLabel htmlFor="leave-type-attachment">
                      {t("fields.requiresAttachment")}
                    </FieldLabel>
                    <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                      <Switch
                        id="leave-type-attachment"
                        checked={Boolean(requiresAttachment)}
                        onCheckedChange={(checked) =>
                          form.setValue("requiresAttachment", checked, {
                            shouldValidate: true,
                          })
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("fields.requiresAttachmentHint")}
                      </p>
                    </div>
                  </Field>
                  {employmentTypes.length > 0 ? (
                    <Field>
                      <FieldLabel>
                        {t("fields.eligibleEmploymentTypes")}
                      </FieldLabel>
                      <p className="text-xs text-muted-foreground">
                        {t("fields.eligibleEmploymentTypesHint")}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {employmentTypes.map((type) => (
                          <label
                            key={type.code}
                            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm"
                          >
                            <Checkbox
                              checked={eligibleTypes.includes(type.code)}
                              onCheckedChange={(checked) =>
                                toggleType(type.code, checked === true)
                              }
                            />
                            <span>
                              {type.name}{" "}
                              <span className="font-mono text-xs text-muted-foreground">
                                {type.code}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </Field>
                  ) : null}
                </FormSection>
              ),
            },
          ]}
        />
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button asChild variant="outline" disabled={pending}>
            <Link href={"/leave/types" as Route}>{tAll("common.cancel")}</Link>
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner /> : null}
            {mode === "create"
              ? t("actions.submitCreate")
              : t("actions.submitSave")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
