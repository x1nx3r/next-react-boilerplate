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
import { FormSection } from "@/components/common/form-section";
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
import { WORK_DAYS } from "@/lib/attendance/rules";
import {
  changeScheduleAction,
  createScheduleAction,
} from "@/lib/attendance/ui-actions";
import { attendanceDayKey, translateAttendanceFieldError } from "./helpers";
import {
  resolveAttendanceActionError,
  scheduleFormSchema,
  type ScheduleFormValues,
} from "./schemas";
import type {
  CompanyOption,
  EmployeeOption,
  EmployeeOrgUnitOption,
  ScheduleView,
  ShiftView,
} from "./types";

type Translate = (key: string) => string;

function addDaysToKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days))
    .toISOString()
    .slice(0, 10);
}

function companyToday(
  companies: readonly CompanyOption[],
  companyId: string,
): string {
  const timezone =
    companies.find((company) => company.id === companyId)?.timezone ||
    "Asia/Jakarta";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function scopeDefaults(
  companyId: string,
  schedule?: ScheduleView,
): Pick<
  ScheduleFormValues,
  "companyId" | "scopeType" | "employeeId" | "orgUnitIds"
> {
  if (schedule) {
    return {
      companyId: schedule.companyId,
      scopeType: schedule.scopeType,
      employeeId: schedule.employeeId ?? "",
      orgUnitIds: schedule.orgUnitIds,
    };
  }
  return {
    companyId,
    scopeType: "COMPANY",
    employeeId: "",
    orgUnitIds: [],
  };
}

function defaultEffectiveFrom(
  companies: readonly CompanyOption[],
  companyId: string,
  schedule?: ScheduleView,
): string {
  const today = companyToday(companies, companyId);
  const tomorrow = addDaysToKey(today, 1);
  if (!schedule) return today;
  return schedule.effectiveFrom >= tomorrow
    ? addDaysToKey(schedule.effectiveFrom, 1)
    : tomorrow;
}

function defaultsFor(
  companies: readonly CompanyOption[],
  schedule?: ScheduleView,
): ScheduleFormValues {
  const companyId = schedule?.companyId ?? companies[0]?.id ?? "";
  const scope = scopeDefaults(companyId, schedule);
  if (schedule) {
    return {
      ...scope,
      shiftId: schedule.shiftId,
      effectiveFrom: defaultEffectiveFrom(companies, companyId, schedule),
      effectiveTo: schedule.effectiveTo ?? "",
      workDays: schedule.workDays,
    };
  }
  return {
    ...scope,
    shiftId: null,
    effectiveFrom: defaultEffectiveFrom(companies, companyId),
    effectiveTo: "",
    workDays: [1, 2, 3, 4, 5],
  };
}

export function ScheduleDialog({
  mode,
  schedule,
  companies,
  employees,
  orgUnits,
  shifts,
}: {
  mode: "create" | "change";
  schedule?: ScheduleView;
  companies: readonly CompanyOption[];
  employees: readonly EmployeeOption[];
  orgUnits: readonly EmployeeOrgUnitOption[];
  shifts: readonly ShiftView[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.scheduleDialog");
  const tOrg = useTranslations("attendance");
  const tDays = useTranslations("attendance.days");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ScheduleFormValues>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: defaultsFor(companies, schedule),
  });
  useEffect(() => {
    if (open) {
      form.reset(defaultsFor(companies, schedule));
    }
  }, [open, companies, schedule, form]);
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const scopeType = useWatch({ control: form.control, name: "scopeType" });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const orgUnitIds =
    useWatch({ control: form.control, name: "orgUnitIds" }) ?? [];
  const shiftId = useWatch({ control: form.control, name: "shiftId" });
  const workDays = useWatch({ control: form.control, name: "workDays" }) ?? [];
  const companyEmployees = employees.filter(
    (employee) =>
      !companyId || !employee.companyId || employee.companyId === companyId,
  );
  const companyOrgUnits = orgUnits.filter(
    (unit) => !companyId || unit.companyId === companyId,
  );
  const companyShifts = shifts.filter(
    (shift) => !companyId || !shift.companyId || shift.companyId === companyId,
  );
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
  function toggleOrgUnit(unitId: string, checked: boolean) {
    const next = checked
      ? [...new Set([...orgUnitIds, unitId])]
      : orgUnitIds.filter((value) => value !== unitId);
    form.setValue("orgUnitIds", next, { shouldValidate: true });
  }
  function onCompanyChange(value: string) {
    form.setValue("companyId", value, { shouldValidate: true });
    form.setValue("employeeId", "", { shouldValidate: false });
    form.setValue("orgUnitIds", [], { shouldValidate: false });
    form.setValue("shiftId", null, { shouldValidate: false });
  }
  const createHook = useAction(createScheduleAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.scheduleCreated"));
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
  const changeHook = useAction(changeScheduleAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.scheduleChanged"));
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
    mode === "create" ? createHook.isPending : changeHook.isPending;
  function onSubmit(values: ScheduleFormValues) {
    setFormError(null);
    if (mode === "change" && schedule) {
      changeHook.execute({ ...values, scheduleId: schedule.id });
      return;
    }
    createHook.execute(values);
  }
  const title = mode === "create" ? t("createTitle") : t("changeTitle");
  const description =
    mode === "create" ? t("createDescription") : t("changeDescription");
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
            {t("change")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("sections.scope")}>
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`schedule-${mode}-company`}>
                    {t("company")}
                  </FieldLabel>
                  <Select
                    value={companyId}
                    onValueChange={onCompanyChange}
                    disabled={mode === "change"}
                  >
                    <SelectTrigger
                      id={`schedule-${mode}-company`}
                      className="w-full"
                    >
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
                <Field data-invalid={!!form.formState.errors.scopeType}>
                  <FieldLabel htmlFor={`schedule-${mode}-scope`}>
                    {t("scope")}
                  </FieldLabel>
                  <Select
                    value={scopeType}
                    onValueChange={(value) =>
                      form.setValue(
                        "scopeType",
                        value as ScheduleFormValues["scopeType"],
                        { shouldValidate: true },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`schedule-${mode}-scope`}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPANY">
                        {t("scopes.COMPANY")}
                      </SelectItem>
                      <SelectItem value="ORG_UNIT">
                        {t("scopes.ORG_UNIT")}
                      </SelectItem>
                      <SelectItem value="EMPLOYEE">
                        {t("scopes.EMPLOYEE")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {t("scopeHint")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.scopeType?.message)}
                  </FieldError>
                </Field>
                {scopeType === "ORG_UNIT" ? (
                  <Field data-invalid={!!form.formState.errors.orgUnitIds}>
                    <FieldLabel>{t("orgUnits")}</FieldLabel>
                    {companyOrgUnits.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {t("noOrgUnits")}
                      </p>
                    ) : (
                      <div className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-lg border border-border p-3">
                        {companyOrgUnits.map((unit) => {
                          const checked = orgUnitIds.includes(unit.id);
                          return (
                            <label
                              key={unit.id}
                              htmlFor={`schedule-${mode}-unit-${unit.id}`}
                              className="flex items-center gap-2 text-sm"
                            >
                              <Checkbox
                                id={`schedule-${mode}-unit-${unit.id}`}
                                checked={checked}
                                onCheckedChange={(value) =>
                                  toggleOrgUnit(unit.id, value === true)
                                }
                              />
                              <span>{unit.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <FieldError>
                      {fieldError(form.formState.errors.orgUnitIds?.message)}
                    </FieldError>
                  </Field>
                ) : null}
                {scopeType === "EMPLOYEE" ? (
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
                    >
                      <SelectTrigger
                        id={`schedule-${mode}-employee`}
                        className="w-full"
                      >
                        <SelectValue placeholder={t("employeePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {companyEmployees.map((employee) => (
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
                ) : null}
              </FormSection>
              <FormSection
                title={t("sections.timing")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <Field
                  data-invalid={!!form.formState.errors.shiftId}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor={`schedule-${mode}-shift`}>
                    {t("shift")}
                  </FieldLabel>
                  <Select
                    value={shiftId ?? "none"}
                    onValueChange={(value) =>
                      form.setValue(
                        "shiftId",
                        value === "none" ? null : value,
                        {
                          shouldValidate: true,
                        },
                      )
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
                      {companyShifts.map((shift) => (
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
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                    <FieldLabel htmlFor={`schedule-${mode}-from`}>
                      {t("effectiveFrom")}
                    </FieldLabel>
                    <Input
                      id={`schedule-${mode}-from`}
                      type="date"
                      min={defaultEffectiveFrom(
                        companies,
                        companyId,
                        mode === "change" ? schedule : undefined,
                      )}
                      aria-invalid={!!form.formState.errors.effectiveFrom}
                      {...form.register("effectiveFrom")}
                    />
                    {mode === "change" ? (
                      <p className="text-xs text-muted-foreground">
                        {t("changeEffectiveHint")}
                      </p>
                    ) : null}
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
              </FormSection>
              <FormSection title={t("sections.workingDays")}>
                <Field data-invalid={!!form.formState.errors.workDays}>
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3 sm:grid-cols-4">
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
              </FormSection>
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
              {mode === "create" ? t("submitCreate") : t("submitChange")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
