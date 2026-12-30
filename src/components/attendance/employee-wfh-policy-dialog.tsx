"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Settings01Icon } from "@x1nx3r/altics-react-icons";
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
import { Textarea } from "@/components/ui/textarea";
import { setEmployeeWfhPolicyAction } from "@/lib/attendance/ui-actions";
import { translateAttendanceFieldError } from "./helpers";
import {
  employeeWfhPolicyFormSchema,
  resolveAttendanceActionError,
  type EmployeeWfhPolicyFormValues,
} from "./schemas";

type Translate = (key: string) => string;

function defaults(
  employeeId: string,
  effectiveFrom: string,
): EmployeeWfhPolicyFormValues {
  return {
    employeeId,
    effectiveFrom,
    wfhEnabled: "INHERIT",
    quotaPeriod: "INHERIT",
    quotaDays: "",
    reason: "",
  };
}

export function EmployeeWfhPolicyDialog({
  employeeId,
  today,
}: {
  employeeId: string;
  today: string;
}) {
  const router = useRouter();
  const t = useTranslations("attendance.employeePolicy");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EmployeeWfhPolicyFormValues>({
    resolver: zodResolver(employeeWfhPolicyFormSchema),
    defaultValues: defaults(employeeId, today),
  });
  useEffect(() => {
    if (open) {
      form.reset(defaults(employeeId, today));
    }
  }, [open, employeeId, today, form]);
  const wfhEnabled = useWatch({
    control: form.control,
    name: "wfhEnabled",
  });
  const quotaPeriod = useWatch({
    control: form.control,
    name: "quotaPeriod",
  });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(setEmployeeWfhPolicyAction, {
    onSuccess: () => {
      toast.success(t("wfh.messages.saved"));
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
        <Button type="button" variant="outline" size="sm">
          <Settings01Icon />
          {t("wfh.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("wfh.title")}</DialogTitle>
            <DialogDescription>{t("wfh.description")}</DialogDescription>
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
              <FormSection title={t("wfh.sections.policy")}>
                <input type="hidden" {...form.register("employeeId")} />
                <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                  <FieldLabel htmlFor="employee-wfh-effective-from">
                    {t("fields.effectiveFrom")}
                  </FieldLabel>
                  <Input
                    id="employee-wfh-effective-from"
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveFrom}
                    {...form.register("effectiveFrom")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveFrom?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.wfhEnabled}>
                  <FieldLabel htmlFor="employee-wfh-enabled">
                    {t("wfh.fields.access")}
                  </FieldLabel>
                  <Select
                    value={wfhEnabled}
                    onValueChange={(value) =>
                      form.setValue(
                        "wfhEnabled",
                        value as EmployeeWfhPolicyFormValues["wfhEnabled"],
                        { shouldValidate: true },
                      )
                    }
                  >
                    <SelectTrigger id="employee-wfh-enabled" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INHERIT">
                        {t("options.inherit")}
                      </SelectItem>
                      <SelectItem value="ALLOWED">
                        {t("options.allowed")}
                      </SelectItem>
                      <SelectItem value="NOT_ALLOWED">
                        {t("options.notAllowed")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.wfhEnabled?.message)}
                  </FieldError>
                </Field>
                {wfhEnabled !== "NOT_ALLOWED" ? (
                  <>
                    <Field data-invalid={!!form.formState.errors.quotaPeriod}>
                      <FieldLabel htmlFor="employee-wfh-period">
                        {t("wfh.fields.quotaPeriod")}
                      </FieldLabel>
                      <Select
                        value={quotaPeriod}
                        onValueChange={(value) =>
                          form.setValue(
                            "quotaPeriod",
                            value as EmployeeWfhPolicyFormValues["quotaPeriod"],
                            { shouldValidate: true },
                          )
                        }
                      >
                        <SelectTrigger
                          id="employee-wfh-period"
                          className="w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INHERIT">
                            {t("options.inherit")}
                          </SelectItem>
                          <SelectItem value="MONTHLY">
                            {t("periods.MONTHLY")}
                          </SelectItem>
                          <SelectItem value="WEEKLY">
                            {t("periods.WEEKLY")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        {t("wfh.fields.quotaPeriodHint")}
                      </p>
                      <FieldError>
                        {fieldError(form.formState.errors.quotaPeriod?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!form.formState.errors.quotaDays}>
                      <FieldLabel htmlFor="employee-wfh-quota-days">
                        {t("wfh.fields.quotaDays")}
                      </FieldLabel>
                      <Input
                        id="employee-wfh-quota-days"
                        type="number"
                        min={0}
                        max={31}
                        step={1}
                        placeholder={t("options.inheritPlaceholder")}
                        aria-invalid={!!form.formState.errors.quotaDays}
                        {...form.register("quotaDays")}
                      />
                      <p className="text-xs text-muted-foreground">
                        {t("wfh.fields.quotaDaysHint")}
                      </p>
                      <FieldError>
                        {fieldError(form.formState.errors.quotaDays?.message)}
                      </FieldError>
                    </Field>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("wfh.quotaDisabledHint")}
                  </p>
                )}
              </FormSection>
              <FormSection title={t("wfh.sections.reason")}>
                <Field data-invalid={!!form.formState.errors.reason}>
                  <FieldLabel htmlFor="employee-wfh-reason">
                    {t("fields.reason")}
                  </FieldLabel>
                  <Textarea
                    id="employee-wfh-reason"
                    rows={2}
                    aria-invalid={!!form.formState.errors.reason}
                    {...form.register("reason")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.reason?.message)}
                  </FieldError>
                </Field>
              </FormSection>
            </FieldGroup>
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
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
