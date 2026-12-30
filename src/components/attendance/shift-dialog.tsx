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
import { FormSection } from "@/components/common/form-section";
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
import { Switch } from "@/components/ui/switch";
import { minutesToTime } from "@/lib/attendance/rules";
import {
  createShiftAction,
  updateShiftAction,
} from "@/lib/attendance/ui-actions";
import { parseRequiredNumber, translateAttendanceFieldError } from "./helpers";
import {
  resolveAttendanceActionError,
  shiftFormSchema,
  type ShiftFormValues,
} from "./schemas";
import type { CompanyOption, ShiftView } from "./types";

type Translate = (key: string) => string;

export function ShiftDialog({
  mode,
  shift,
  companies,
}: {
  mode: "create" | "edit";
  shift?: ShiftView;
  companies: CompanyOption[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.shiftDialog");
  const tOrg = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ShiftFormValues>({
    resolver: zodResolver(shiftFormSchema),
    defaultValues:
      mode === "edit" && shift
        ? {
            code: shift.code,
            name: shift.name,
            companyId: shift.companyId,
            startTime: minutesToTime(shift.startMinute),
            endTime: minutesToTime(shift.endMinute),
            crossesMidnight: shift.crossesMidnight,
            breakMinutes: shift.breakMinutes,
            lateToleranceMinutes: shift.lateToleranceMinutes,
            active: shift.active,
          }
        : {
            code: "",
            name: "",
            companyId: companies[0]?.id ?? null,
            startTime: "08:00",
            endTime: "17:00",
            crossesMidnight: false,
            breakMinutes: 0,
            lateToleranceMinutes: 0,
            active: true,
          },
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const crossesMidnight = useWatch({
    control: form.control,
    name: "crossesMidnight",
  });
  const active = useWatch({ control: form.control, name: "active" });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );
  const createHook = useAction(createShiftAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.shiftCreated"));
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
  const updateHook = useAction(updateShiftAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.shiftUpdated"));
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
  function onSubmit(values: ShiftFormValues) {
    setFormError(null);
    if (mode === "edit" && shift) {
      updateHook.execute({ shiftId: shift.id, ...values });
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection
                title={t("sections.identity")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.code}>
                    <FieldLabel htmlFor={`shift-${mode}-code`}>
                      {t("code")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-code`}
                      aria-invalid={!!form.formState.errors.code}
                      {...form.register("code")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.code?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.name}>
                    <FieldLabel htmlFor={`shift-${mode}-name`}>
                      {t("name")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-name`}
                      aria-invalid={!!form.formState.errors.name}
                      {...form.register("name")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.name?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`shift-${mode}-company`}>
                    {t("company")}
                  </FieldLabel>
                  <Select
                    value={companyId ?? "none"}
                    onValueChange={(value) =>
                      form.setValue(
                        "companyId",
                        value === "none" ? null : value,
                        { shouldValidate: true },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`shift-${mode}-company`}
                      className="w-full"
                    >
                      <SelectValue placeholder={t("companyPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("companyNone")}</SelectItem>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.companyId?.message)}
                  </FieldError>
                </Field>
              </FormSection>
              <FormSection
                title={t("sections.schedule")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.startTime}>
                    <FieldLabel htmlFor={`shift-${mode}-start`}>
                      {t("startTime")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-start`}
                      type="time"
                      aria-invalid={!!form.formState.errors.startTime}
                      {...form.register("startTime")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.startTime?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.endTime}>
                    <FieldLabel htmlFor={`shift-${mode}-end`}>
                      {t("endTime")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-end`}
                      type="time"
                      aria-invalid={!!form.formState.errors.endTime}
                      {...form.register("endTime")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.endTime?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field
                  orientation="horizontal"
                  data-invalid={!!form.formState.errors.crossesMidnight}
                >
                  <FieldLabel htmlFor={`shift-${mode}-midnight`}>
                    {t("crossesMidnight")}
                  </FieldLabel>
                  <Switch
                    id={`shift-${mode}-midnight`}
                    checked={crossesMidnight}
                    onCheckedChange={(checked) =>
                      form.setValue("crossesMidnight", checked, {
                        shouldValidate: true,
                      })
                    }
                  />
                </Field>
                <FieldError>
                  {fieldError(form.formState.errors.crossesMidnight?.message)}
                </FieldError>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  {t("crossesMidnightHint")}
                </p>
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.breakMinutes}>
                    <FieldLabel htmlFor={`shift-${mode}-break`}>
                      {t("breakMinutes")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-break`}
                      type="number"
                      min={0}
                      step={1}
                      aria-invalid={!!form.formState.errors.breakMinutes}
                      {...form.register("breakMinutes", {
                        setValueAs: parseRequiredNumber,
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.breakMinutes?.message)}
                    </FieldError>
                  </Field>
                  <Field
                    data-invalid={!!form.formState.errors.lateToleranceMinutes}
                  >
                    <FieldLabel htmlFor={`shift-${mode}-late`}>
                      {t("lateToleranceMinutes")}
                    </FieldLabel>
                    <Input
                      id={`shift-${mode}-late`}
                      type="number"
                      min={0}
                      step={1}
                      aria-invalid={
                        !!form.formState.errors.lateToleranceMinutes
                      }
                      {...form.register("lateToleranceMinutes", {
                        setValueAs: parseRequiredNumber,
                      })}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.lateToleranceMinutes?.message,
                      )}
                    </FieldError>
                  </Field>
                </div>
                {mode === "edit" ? (
                  <Field
                    orientation="horizontal"
                    data-invalid={!!form.formState.errors.active}
                  >
                    <FieldLabel htmlFor={`shift-${mode}-active`}>
                      {t("active")}
                    </FieldLabel>
                    <Switch
                      id={`shift-${mode}-active`}
                      checked={active}
                      onCheckedChange={(checked) =>
                        form.setValue("active", checked, {
                          shouldValidate: true,
                        })
                      }
                    />
                  </Field>
                ) : null}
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
              {mode === "create" ? t("submitCreate") : t("submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
