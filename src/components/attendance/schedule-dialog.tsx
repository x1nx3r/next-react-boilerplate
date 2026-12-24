"use client";
import { useState } from "react";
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
import { WORK_DAYS } from "@/lib/attendance/rules";
import {
  createScheduleAction,
  updateScheduleAction,
} from "@/lib/attendance/ui-actions";
import { attendanceDayKey, translateAttendanceFieldError } from "./helpers";
import {
  resolveAttendanceActionError,
  scheduleFormSchema,
  type ScheduleFormValues,
} from "./schemas";
import type { EmployeeOption, ScheduleView, ShiftView } from "./types";

type Translate = (key: string) => string;

export function ScheduleDialog({
  mode,
  schedule,
  employees,
  shifts,
}: {
  mode: "create" | "edit";
  schedule?: ScheduleView;
  employees: EmployeeOption[];
  shifts: ShiftView[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.scheduleDialog");
  const tOrg = useTranslations("attendance");
  const tDays = useTranslations("attendance.days");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues:
      mode === "edit" && schedule
        ? {
            employeeId: schedule.employeeId,
            shiftId: schedule.shiftId,
            effectiveFrom: schedule.effectiveFrom,
            effectiveTo: schedule.effectiveTo ?? "",
            workDays: schedule.workDays,
            active: schedule.active,
          }
        : {
            employeeId: employees[0]?.id ?? "",
            shiftId: null,
            effectiveFrom: today,
            effectiveTo: "",
            workDays: [1, 2, 3, 4, 5],
            active: true,
          },
  });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const shiftId = useWatch({ control: form.control, name: "shiftId" });
  const workDays = useWatch({ control: form.control, name: "workDays" }) ?? [];
  const active = useWatch({ control: form.control, name: "active" });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );
  function toggleDay(day: number, checked: boolean) {
    const next = checked
      ? [...new Set([...workDays, day])].sort((a, b) => a - b)
      : workDays.filter((value) => value !== day);
    form.setValue("workDays", next, { shouldValidate: true });
  }
  const createHook = useAction(createScheduleAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.scheduleCreated"));
      form.reset();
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
  const updateHook = useAction(updateScheduleAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.scheduleUpdated"));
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
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  function onSubmit(values: ScheduleFormValues) {
    setFormError(null);
    if (mode === "edit" && schedule) {
      updateHook.execute({
        scheduleId: schedule.id,
        shiftId: values.shiftId,
        effectiveFrom: values.effectiveFrom,
        effectiveTo: values.effectiveTo,
        workDays: values.workDays,
        active: values.active,
      });
      return;
    }
    createHook.execute(values);
  }
  const title = mode === "create" ? t("createTitle") : t("editTitle");
  const description =
    mode === "create" ? t("createDescription") : t("editDescription");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <PlusIcon />
            {t("create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.employeeId}>
                <FieldLabel htmlFor={`schedule-${mode}-employee`}>
                  {t("employee")}
                </FieldLabel>
                <Select
                  value={employeeId ?? ""}
                  onValueChange={(value) =>
                    form.setValue("employeeId", value, {
                      shouldValidate: true,
                    })
                  }
                  disabled={mode === "edit"}
                >
                  <SelectTrigger
                    id={`schedule-${mode}-employee`}
                    className="w-full"
                  >
                    <SelectValue placeholder={t("employeePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((employee) => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.employeeId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.shiftId}>
                <FieldLabel htmlFor={`schedule-${mode}-shift`}>
                  {t("shift")}
                </FieldLabel>
                <Select
                  value={shiftId ?? "none"}
                  onValueChange={(value) =>
                    form.setValue("shiftId", value === "none" ? null : value, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger
                    id={`schedule-${mode}-shift`}
                    className="w-full"
                  >
                    <SelectValue placeholder={t("shiftPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("shiftNone")}</SelectItem>
                    {shifts.map((shift) => (
                      <SelectItem key={shift.id} value={shift.id}>
                        {shift.code} — {shift.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.shiftId?.message)}
                </FieldError>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                  <FieldLabel htmlFor={`schedule-${mode}-from`}>
                    {t("effectiveFrom")}
                  </FieldLabel>
                  <Input
                    id={`schedule-${mode}-from`}
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveFrom}
                    {...form.register("effectiveFrom")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveFrom?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.effectiveTo}>
                  <FieldLabel htmlFor={`schedule-${mode}-to`}>
                    {t("effectiveTo")}
                  </FieldLabel>
                  <Input
                    id={`schedule-${mode}-to`}
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveTo}
                    {...form.register("effectiveTo")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveTo?.message)}
                  </FieldError>
                </Field>
              </div>
              <Field data-invalid={!!form.formState.errors.workDays}>
                <FieldLabel>{t("workDays")}</FieldLabel>
                <div className="flex flex-wrap gap-3">
                  {WORK_DAYS.map((day) => (
                    <label
                      key={day}
                      htmlFor={`schedule-${mode}-day-${day}`}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id={`schedule-${mode}-day-${day}`}
                        checked={workDays.includes(day)}
                        onCheckedChange={(checked) =>
                          toggleDay(day, checked === true)
                        }
                      />
                      {tDays(attendanceDayKey(day))}
                    </label>
                  ))}
                </div>
                <FieldError>
                  {fieldError(form.formState.errors.workDays?.message)}
                </FieldError>
              </Field>
              {mode === "edit" ? (
                <Field
                  orientation="horizontal"
                  data-invalid={!!form.formState.errors.active}
                >
                  <FieldLabel htmlFor={`schedule-${mode}-active`}>
                    {t("active")}
                  </FieldLabel>
                  <Switch
                    id={`schedule-${mode}-active`}
                    checked={active}
                    onCheckedChange={(checked) =>
                      form.setValue("active", checked, { shouldValidate: true })
                    }
                  />
                </Field>
              ) : null}
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={isPending}
            >
              {isPending ? <Spinner /> : null}
              {mode === "create" ? t("submitCreate") : t("submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
