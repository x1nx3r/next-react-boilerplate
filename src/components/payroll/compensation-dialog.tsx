"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import {
  AddRowButton,
  RepeatableRowEditor,
} from "@/components/common/repeatable-row-editor";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { PerformanceEmployeePicker } from "@/components/performance/employee-picker";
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
import { createCompensationAction } from "@/lib/payroll/ui-actions";
import {
  generateClientRequestId,
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import { compensationFormSchema, type CompensationFormValues } from "./schemas";
import type { PayrollCompensationEmployee } from "./types";

type Translate = (key: string) => string;

function defaults(): CompensationFormValues {
  return {
    employeeId: "",
    effectiveDate: new Date().toISOString().slice(0, 10),
    baseSalary: "",
    allowances: [],
    clientRequestId: generateClientRequestId(),
  };
}

export function CompensationDialog({
  employees,
}: {
  employees: readonly PayrollCompensationEmployee[];
}) {
  const router = useRouter();
  const t = useTranslations("payroll.compensations");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CompensationFormValues>({
    resolver: zodResolver(compensationFormSchema),
    defaultValues: defaults(),
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "allowances",
  });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );
  useEffect(() => {
    if (open) form.reset(defaults());
  }, [open, form]);
  const action = useAction(createCompensationAction, {
    onSuccess: () => {
      toast.success(t("messages.created"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      ),
  });
  const employeeOptions = employees.map((employee) => ({
    id: employee.id,
    label: employee.label,
  }));
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" disabled={employees.length === 0}>
          <PlusIcon />
          {t("new")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("createTitle")}</DialogTitle>
            <DialogDescription>{t("createDescription")}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit((values) => action.execute(values))}
            noValidate
          >
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <input type="hidden" {...form.register("clientRequestId")} />
              <FormSection title={t("sections.employeeSalary")}>
                <Field data-invalid={!!form.formState.errors.employeeId}>
                  <FieldLabel htmlFor="compensation-employee">
                    {t("fields.employee")}
                  </FieldLabel>
                  <PerformanceEmployeePicker
                    id="compensation-employee"
                    options={employeeOptions}
                    value={employeeId}
                    onValueChange={(value) =>
                      form.setValue("employeeId", value, {
                        shouldValidate: true,
                      })
                    }
                    placeholder={t("fields.employeePlaceholder")}
                    searchPlaceholder={tAll("common.search")}
                    emptyLabel={tAll("common.noResults")}
                    invalid={!!form.formState.errors.employeeId}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.employeeId?.message)}
                  </FieldError>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.effectiveDate}>
                    <FieldLabel htmlFor="compensation-effective-date">
                      {t("fields.effectiveDate")}
                    </FieldLabel>
                    <Input
                      id="compensation-effective-date"
                      type="date"
                      aria-invalid={!!form.formState.errors.effectiveDate}
                      {...form.register("effectiveDate")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.effectiveDate?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.baseSalary}>
                    <FieldLabel htmlFor="compensation-base-salary">
                      {t("fields.baseSalary")}
                    </FieldLabel>
                    <Input
                      id="compensation-base-salary"
                      type="number"
                      min={0}
                      step="0.01"
                      inputMode="decimal"
                      aria-invalid={!!form.formState.errors.baseSalary}
                      {...form.register("baseSalary")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.baseSalary?.message)}
                    </FieldError>
                  </Field>
                </div>
              </FormSection>
              <FormSection
                title={t("sections.allowances")}
                description={t("fields.allowancesHint")}
                actions={
                  <AddRowButton
                    onClick={() => append({ code: "", amount: "" })}
                  >
                    {t("actions.addAllowance")}
                  </AddRowButton>
                }
              >
                {fields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("fields.noAllowances")}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {fields.map((field, index) => {
                      const rowErrors =
                        form.formState.errors.allowances?.[index];
                      return (
                        <RepeatableRowEditor
                          key={field.id}
                          index={index}
                          title={`${t("fields.allowanceCode")} ${index + 1}`}
                          actions={
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`${t("actions.removeAllowance")} ${index + 1}`}
                              onClick={() => remove(index)}
                            >
                              <Trash02Icon />
                            </Button>
                          }
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field data-invalid={!!rowErrors?.code}>
                              <FieldLabel
                                htmlFor={`compensation-allowance-${field.id}-code`}
                              >
                                {t("fields.allowanceCode")}
                              </FieldLabel>
                              <Input
                                id={`compensation-allowance-${field.id}-code`}
                                autoComplete="off"
                                aria-invalid={!!rowErrors?.code}
                                {...form.register(`allowances.${index}.code`)}
                              />
                              <FieldError>
                                {fieldError(rowErrors?.code?.message)}
                              </FieldError>
                            </Field>
                            <Field data-invalid={!!rowErrors?.amount}>
                              <FieldLabel
                                htmlFor={`compensation-allowance-${field.id}-amount`}
                              >
                                {t("fields.allowanceAmount")}
                              </FieldLabel>
                              <Input
                                id={`compensation-allowance-${field.id}-amount`}
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                aria-invalid={!!rowErrors?.amount}
                                {...form.register(`allowances.${index}.amount`)}
                              />
                              <FieldError>
                                {fieldError(rowErrors?.amount?.message)}
                              </FieldError>
                            </Field>
                          </div>
                        </RepeatableRowEditor>
                      );
                    })}
                  </div>
                )}
              </FormSection>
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
                  {t("actions.submitCreate")}
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
