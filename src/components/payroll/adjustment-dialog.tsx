"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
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
import { createAdjustmentAction } from "@/lib/payroll/ui-actions";
import {
  formatAdjustableRunOptionLabel,
  generateClientRequestId,
  resolvePayrollActionError,
  translatePayrollFieldError,
} from "./helpers";
import {
  adjustmentFormSchema,
  type AdjustmentFormValues,
  type AdjustmentTypeValue,
} from "./schemas";
import type { AdjustableRunOption } from "./types";

type Translate = (key: string) => string;

function buildDefaults(runs: AdjustableRunOption[]): AdjustmentFormValues {
  const firstRun = runs[0];
  return {
    runId: firstRun?.id ?? "",
    employeeId: firstRun?.employees[0]?.id ?? "",
    adjustmentType: "EARNING",
    amount: "",
    reason: "",
    expectedVersion: firstRun?.expectedVersion ?? 0,
    clientRequestId: generateClientRequestId(),
  };
}

export function AdjustmentDialog({
  runs,
  locale,
  triggerVariant = "default",
  triggerSize = "sm",
}: {
  runs: AdjustableRunOption[];
  locale: string;
  triggerVariant?: "default" | "outline";
  triggerSize?: "default" | "sm";
}) {
  const router = useRouter();
  const t = useTranslations("payroll.adjustments.dialog");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<{
    message: string;
    context: string;
  } | null>(null);
  const runsKey = runs
    .map(
      (run) =>
        `${run.id}:${run.expectedVersion}:${run.employees.map((e) => e.id).join(".")}`,
    )
    .join(",");
  const formContext = `${open ? "open" : "closed"}:${runsKey}`;
  const visibleFormError =
    formError?.context === formContext ? formError.message : null;
  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: buildDefaults(runs),
  });
  useEffect(() => {
    form.reset(buildDefaults(runs));
    // Reset whenever the dialog opens or the adjustable runs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, runsKey, form]);
  const runId = useWatch({ control: form.control, name: "runId" });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const adjustmentType = useWatch({
    control: form.control,
    name: "adjustmentType",
  });
  const selectedRun = runs.find((run) => run.id === runId) ?? null;
  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );
  const action = useAction(createAdjustmentAction, {
    onSuccess: () => {
      toast.success(t("success"));
      setOpen(false);
      setFormError(null);
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError({
        message: (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
        context: formContext,
      });
      router.refresh();
    },
  });
  function handleRunChange(value: string) {
    const run = runs.find((option) => option.id === value);
    form.setValue("runId", value, { shouldValidate: true });
    form.setValue("employeeId", run?.employees[0]?.id ?? "", {
      shouldValidate: true,
    });
    form.setValue("expectedVersion", run?.expectedVersion ?? 0);
  }
  function onSubmit(values: AdjustmentFormValues) {
    setFormError(null);
    action.execute(values);
  }
  const noEmployees = !selectedRun || selectedRun.employees.length === 0;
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
          variant={triggerVariant}
          size={triggerSize}
          disabled={runs.length === 0}
        >
          <PlusIcon />
          {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={visibleFormError} />
              <FormSection
                title={t("sections.target")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <input type="hidden" {...form.register("clientRequestId")} />
                <input type="hidden" {...form.register("expectedVersion")} />
                <Field data-invalid={!!form.formState.errors.runId}>
                  <FieldLabel htmlFor="payroll-adj-run">{t("run")}</FieldLabel>
                  <Select value={runId ?? ""} onValueChange={handleRunChange}>
                    <SelectTrigger id="payroll-adj-run" className="w-full">
                      <SelectValue placeholder={t("runPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {runs.map((run) => (
                        <SelectItem key={run.id} value={run.id}>
                          {formatAdjustableRunOptionLabel(
                            run,
                            locale,
                            tPayroll as unknown as Translate,
                          )}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.runId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.employeeId}>
                  <FieldLabel htmlFor="payroll-adj-employee">
                    {t("employee")}
                  </FieldLabel>
                  <Select
                    value={employeeId ?? ""}
                    onValueChange={(value) =>
                      form.setValue("employeeId", value, {
                        shouldValidate: true,
                      })
                    }
                    disabled={noEmployees}
                  >
                    <SelectTrigger id="payroll-adj-employee" className="w-full">
                      <SelectValue placeholder={t("employeePlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(selectedRun?.employees ?? []).map((employee) => (
                        <SelectItem key={employee.id} value={employee.id}>
                          {employee.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {noEmployees ? (
                    <p className="text-xs text-muted-foreground">
                      {t("noEmployees")}
                    </p>
                  ) : null}
                  <FieldError>
                    {fieldError(form.formState.errors.employeeId?.message)}
                  </FieldError>
                </Field>
                {selectedRun ? (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    {t("selectedRunValue", {
                      run: formatAdjustableRunOptionLabel(
                        selectedRun,
                        locale,
                        tPayroll as unknown as Translate,
                      ),
                    })}
                  </p>
                ) : null}
              </FormSection>
              <FormSection
                title={t("sections.adjustment")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.adjustmentType}>
                    <FieldLabel htmlFor="payroll-adj-type">
                      {t("type")}
                    </FieldLabel>
                    <Select
                      value={adjustmentType}
                      onValueChange={(value) =>
                        form.setValue(
                          "adjustmentType",
                          value as AdjustmentTypeValue,
                          { shouldValidate: true },
                        )
                      }
                    >
                      <SelectTrigger id="payroll-adj-type" className="w-full">
                        <SelectValue placeholder={t("typePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EARNING">
                          {tPayroll("adjustmentTypes.EARNING")}
                        </SelectItem>
                        <SelectItem value="DEDUCTION">
                          {tPayroll("adjustmentTypes.DEDUCTION")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(
                        form.formState.errors.adjustmentType?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.amount}>
                    <FieldLabel htmlFor="payroll-adj-amount">
                      {t("amount")}
                    </FieldLabel>
                    <Input
                      id="payroll-adj-amount"
                      inputMode="decimal"
                      placeholder="500000"
                      aria-invalid={!!form.formState.errors.amount}
                      {...form.register("amount")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("amountHint")}
                    </p>
                    <FieldError>
                      {fieldError(form.formState.errors.amount?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field
                  data-invalid={!!form.formState.errors.reason}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor="payroll-adj-reason">
                    {t("reason")}
                  </FieldLabel>
                  <Textarea
                    id="payroll-adj-reason"
                    aria-invalid={!!form.formState.errors.reason}
                    {...form.register("reason")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.reason?.message)}
                  </FieldError>
                </Field>
              </FormSection>
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={action.isPending}
              >
                {tAll("common.cancel")}
              </Button>
              <Button type="submit" disabled={action.isPending || noEmployees}>
                {action.isPending ? <Spinner /> : null}
                {t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
