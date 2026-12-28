"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Scale01Icon } from "@x1nx3r/altics-react-icons";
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
import { Textarea } from "@/components/ui/textarea";
import { adjustLeaveBalanceAction } from "@/lib/attendance/ui-actions";
import {
  generateClientRequestId,
  translateAttendanceFieldError,
} from "./helpers";
import {
  adjustLeaveBalanceFormSchema,
  resolveAttendanceActionError,
  type AdjustLeaveBalanceFormValues,
} from "./schemas";

type Translate = (key: string) => string;

function defaults(
  employeeId: string,
  leaveTypeId: string,
): AdjustLeaveBalanceFormValues {
  return {
    employeeId,
    leaveTypeId,
    periodYear: String(new Date().getUTCFullYear()),
    delta: "",
    reason: "",
    clientRequestId: generateClientRequestId("leave-balance"),
  };
}

export function LeaveBalanceDialog({
  employee,
  leaveTypes,
}: {
  employee: { id: string; label: string };
  leaveTypes: readonly { id: string; label: string }[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.leaveBalance");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const firstLeaveTypeId = leaveTypes[0]?.id ?? "";
  const form = useForm<AdjustLeaveBalanceFormValues>({
    resolver: zodResolver(adjustLeaveBalanceFormSchema),
    defaultValues: defaults(employee.id, firstLeaveTypeId),
  });
  useEffect(() => {
    if (open) form.reset(defaults(employee.id, firstLeaveTypeId));
  }, [open, employee.id, firstLeaveTypeId, form]);
  const leaveTypeId = useWatch({ control: form.control, name: "leaveTypeId" });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(adjustLeaveBalanceAction, {
    onSuccess: () => {
      toast.success(t("messages.adjusted"));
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
          variant="outline"
          size="sm"
          disabled={leaveTypes.length === 0}
        >
          <Scale01Icon />
          {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>
              {t("description")} {employee.label}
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
              <input type="hidden" {...form.register("clientRequestId")} />
              <Field data-invalid={!!form.formState.errors.leaveTypeId}>
                <FieldLabel htmlFor="leave-balance-type">
                  {t("fields.leaveType")}
                </FieldLabel>
                <Select
                  value={leaveTypeId}
                  onValueChange={(value) =>
                    form.setValue("leaveTypeId", value, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger id="leave-balance-type" className="w-full">
                    <SelectValue
                      placeholder={t("fields.leaveTypePlaceholder")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {leaveTypes.map((leaveType) => (
                      <SelectItem key={leaveType.id} value={leaveType.id}>
                        {leaveType.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.leaveTypeId?.message)}
                </FieldError>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.periodYear}>
                  <FieldLabel htmlFor="leave-balance-year">
                    {t("fields.periodYear")}
                  </FieldLabel>
                  <Input
                    id="leave-balance-year"
                    type="number"
                    min={2000}
                    max={2100}
                    step="1"
                    inputMode="numeric"
                    aria-invalid={!!form.formState.errors.periodYear}
                    {...form.register("periodYear")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.periodYear?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.delta}>
                  <FieldLabel htmlFor="leave-balance-delta">
                    {t("fields.delta")}
                  </FieldLabel>
                  <Input
                    id="leave-balance-delta"
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    aria-invalid={!!form.formState.errors.delta}
                    {...form.register("delta")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("fields.deltaHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.delta?.message)}
                  </FieldError>
                </Field>
              </div>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="leave-balance-reason">
                  {t("fields.reason")}
                </FieldLabel>
                <Textarea
                  id="leave-balance-reason"
                  rows={3}
                  placeholder={t("fields.reasonPlaceholder")}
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
                  variant="ghost"
                  disabled={action.isPending}
                  onClick={() => setOpen(false)}
                >
                  {tAll("common.cancel")}
                </Button>
                <Button type="submit" disabled={action.isPending}>
                  {action.isPending ? <Spinner /> : null}
                  {t("actions.submit")}
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
