"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { EmployeeLeaveQuotaOverrideView } from "@/lib/attendance/employee-policies";
import { setEmployeeLeaveQuotaOverrideAction } from "@/lib/attendance/ui-actions";
import { translateAttendanceFieldError } from "./helpers";
import {
  employeeLeaveQuotaFormSchema,
  resolveAttendanceActionError,
  type EmployeeLeaveQuotaFormValues,
} from "./schemas";

type Translate = (key: string) => string;

function defaults(
  employeeId: string,
  leaveTypeId: string,
  periodYear: number,
  override: EmployeeLeaveQuotaOverrideView | null,
  baseQuota: number | null,
): EmployeeLeaveQuotaFormValues {
  return {
    employeeId,
    leaveTypeId,
    periodYear: String(override?.periodYear ?? periodYear),
    annualQuota: String(override?.annualQuota ?? baseQuota ?? 0),
    reason: override?.reason ?? "",
    expectedVersion:
      override?.version === undefined ? "" : String(override.version),
  };
}

export function EmployeeLeaveQuotaDialog({
  employeeId,
  leaveTypeId,
  leaveTypeLabel,
  periodYear,
  override,
  baseQuota,
  onSaved,
}: {
  employeeId: string;
  leaveTypeId: string;
  leaveTypeLabel: string;
  periodYear: number;
  override: EmployeeLeaveQuotaOverrideView | null;
  baseQuota: number | null;
  onSaved?: () => void;
}) {
  const t = useTranslations("attendance.employeePolicy");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EmployeeLeaveQuotaFormValues>({
    resolver: zodResolver(employeeLeaveQuotaFormSchema),
    defaultValues: defaults(
      employeeId,
      leaveTypeId,
      periodYear,
      override,
      baseQuota,
    ),
  });
  useEffect(() => {
    if (open) {
      form.reset(
        defaults(employeeId, leaveTypeId, periodYear, override, baseQuota),
      );
    }
  }, [open, employeeId, leaveTypeId, periodYear, override, baseQuota, form]);
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(setEmployeeLeaveQuotaOverrideAction, {
    onSuccess: () => {
      toast.success(t("leave.messages.saved"));
      setOpen(false);
      onSaved?.();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Edit01Icon />
          {override ? tAll("common.edit") : t("leave.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("leave.title")}</DialogTitle>
            <DialogDescription>
              {t("leave.descriptionDialog", { leaveType: leaveTypeLabel })}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit((values) => {
              setFormError(null);
              action.execute(values);
            })}
            noValidate
          >
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <input type="hidden" {...form.register("employeeId")} />
              <input type="hidden" {...form.register("leaveTypeId")} />
              <input type="hidden" {...form.register("expectedVersion")} />
              <Field data-invalid={!!form.formState.errors.periodYear}>
                <FieldLabel htmlFor="employee-leave-quota-period-year">
                  {t("leave.fields.periodYear")}
                </FieldLabel>
                <Input
                  id="employee-leave-quota-period-year"
                  type="number"
                  min={2000}
                  max={2100}
                  step={1}
                  aria-invalid={!!form.formState.errors.periodYear}
                  {...form.register("periodYear")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.periodYear?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.annualQuota}>
                <FieldLabel htmlFor="employee-leave-quota-annual">
                  {t("leave.fields.annualQuota")}
                </FieldLabel>
                <Input
                  id="employee-leave-quota-annual"
                  type="number"
                  min={0}
                  max={366}
                  step="0.01"
                  inputMode="decimal"
                  aria-invalid={!!form.formState.errors.annualQuota}
                  {...form.register("annualQuota")}
                />
                <p className="text-xs text-muted-foreground">
                  {t("leave.fields.annualQuotaHint")}
                </p>
                <FieldError>
                  {fieldError(form.formState.errors.annualQuota?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="employee-leave-quota-reason">
                  {t("fields.reason")}
                </FieldLabel>
                <Textarea
                  id="employee-leave-quota-reason"
                  rows={2}
                  aria-invalid={!!form.formState.errors.reason}
                  {...form.register("reason")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
                </FieldError>
              </Field>
              <DialogFooter>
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
                  {tAll("common.save")}
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
