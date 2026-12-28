"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

export function LeaveTypeDialog({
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
  const [open, setOpen] = useState(false);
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
  useEffect(() => {
    if (open) form.reset(defaultsFor(mode, leaveType));
  }, [open, mode, leaveType, form]);
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const createHook = useAction(createLeaveTypeAction, {
    onSuccess: () => {
      toast.success(t("messages.created"));
      setOpen(false);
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
      setOpen(false);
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
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={mode === "create" ? "default" : "outline"}
          size="sm"
        >
          {mode === "create" ? <PlusIcon /> : <Edit01Icon />}
          {mode === "create" ? t("new") : tAll("common.edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>
              {mode === "create" ? t("createTitle") : t("editTitle")}
            </DialogTitle>
            <DialogDescription>
              {mode === "create"
                ? t("createDescription")
                : t("editDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <input type="hidden" {...form.register("clientRequestId")} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.code}>
                  <FieldLabel htmlFor="leave-type-code">
                    {t("fields.code")}
                  </FieldLabel>
                  <Input
                    id="leave-type-code"
                    className="font-mono uppercase"
                    autoComplete="off"
                    aria-invalid={!!form.formState.errors.code}
                    {...form.register("code")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.codeHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.code?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor="leave-type-name">
                    {t("fields.name")}
                  </FieldLabel>
                  <Input
                    id="leave-type-name"
                    autoComplete="off"
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.unit}>
                  <FieldLabel htmlFor="leave-type-unit">
                    {t("fields.unit")}
                  </FieldLabel>
                  <Select
                    value={unit}
                    onValueChange={(value) =>
                      form.setValue("unit", value as LeaveTypeUnitFormValue, {
                        shouldValidate: true,
                      })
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
                <Field data-invalid={!!form.formState.errors.accrualMethod}>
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
                    <SelectTrigger id="leave-type-accrual" className="w-full">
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
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.annualQuota}>
                  <FieldLabel htmlFor="leave-type-annual-quota">
                    {t("fields.annualQuota")}
                  </FieldLabel>
                  <Input
                    id="leave-type-annual-quota"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    aria-invalid={!!form.formState.errors.annualQuota}
                    {...form.register("annualQuota")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.annualQuotaHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.annualQuota?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.carryForwardCap}>
                  <FieldLabel htmlFor="leave-type-carry-cap">
                    {t("fields.carryForwardCap")}
                  </FieldLabel>
                  <Input
                    id="leave-type-carry-cap"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    aria-invalid={!!form.formState.errors.carryForwardCap}
                    {...form.register("carryForwardCap")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.carryForwardCapHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.carryForwardCap?.message)}
                  </FieldError>
                </Field>
              </div>
              <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                <p className="text-sm font-medium">
                  {t("fields.expiryPolicy")}
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field
                    data-invalid={!!form.formState.errors.expiryCarryForwardPct}
                  >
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
                      aria-invalid={
                        !!form.formState.errors.expiryCarryForwardPct
                      }
                      {...form.register("expiryCarryForwardPct")}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.expiryCarryForwardPct?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.expiryMonthDay}>
                    <FieldLabel htmlFor="leave-type-expiry-date">
                      {t("fields.expiryMonthDay")}
                    </FieldLabel>
                    <Input
                      id="leave-type-expiry-date"
                      placeholder="03-31"
                      aria-invalid={!!form.formState.errors.expiryMonthDay}
                      {...form.register("expiryMonthDay")}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.expiryMonthDay?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field
                    data-invalid={!!form.formState.errors.attachmentOverDays}
                  >
                    <FieldLabel htmlFor="leave-type-attachment-days">
                      {t("fields.attachmentOverDays")}
                    </FieldLabel>
                    <Input
                      id="leave-type-attachment-days"
                      type="number"
                      min={0}
                      step="1"
                      inputMode="numeric"
                      aria-invalid={!!form.formState.errors.attachmentOverDays}
                      {...form.register("attachmentOverDays")}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.attachmentOverDays?.message,
                      )}
                    </FieldError>
                  </Field>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="flex flex-col gap-1">
                    <FieldLabel htmlFor="leave-type-paid">
                      {t("fields.paid")}
                    </FieldLabel>
                    <p className="text-xs text-muted-foreground">
                      {t("fields.paidHint")}
                    </p>
                  </div>
                  <Switch
                    id="leave-type-paid"
                    checked={Boolean(paid)}
                    onCheckedChange={(checked) =>
                      form.setValue("paid", checked, { shouldValidate: true })
                    }
                  />
                </div>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="flex flex-col gap-1">
                    <FieldLabel htmlFor="leave-type-attachment">
                      {t("fields.requiresAttachment")}
                    </FieldLabel>
                    <p className="text-xs text-muted-foreground">
                      {t("fields.requiresAttachmentHint")}
                    </p>
                  </div>
                  <Switch
                    id="leave-type-attachment"
                    checked={Boolean(requiresAttachment)}
                    onCheckedChange={(checked) =>
                      form.setValue("requiresAttachment", checked, {
                        shouldValidate: true,
                      })
                    }
                  />
                </div>
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="flex flex-col gap-1">
                    <FieldLabel htmlFor="leave-type-payroll">
                      {t("fields.payrollImpact")}
                    </FieldLabel>
                    <p className="text-xs text-muted-foreground">
                      {t("fields.payrollImpactHint")}
                    </p>
                  </div>
                  <Switch
                    id="leave-type-payroll"
                    checked={Boolean(payrollImpact)}
                    onCheckedChange={(checked) =>
                      form.setValue("payrollImpact", checked, {
                        shouldValidate: true,
                      })
                    }
                  />
                </div>
              </div>
              {employmentTypes.length > 0 ? (
                <Field>
                  <FieldLabel>{t("fields.eligibleEmploymentTypes")}</FieldLabel>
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
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                >
                  {tAll("common.cancel")}
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? <Spinner /> : null}
                  {mode === "create"
                    ? t("actions.submitCreate")
                    : t("actions.submitSave")}
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
