"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Edit01Icon,
  Lock01Icon,
  PlusIcon,
  Rocket01Icon,
  Trash02Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import type { TranslateFn } from "./helpers";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  closeDevelopmentPlanAction,
  createDevelopmentPlanAction,
  submitDevelopmentPlanAction,
  updateDevelopmentPlanAction,
} from "@/lib/performance/ui-actions";
import {
  buildDevelopmentPlanItems,
  closeDevelopmentPlanFormSchema,
  developmentPlanFormSchema,
  resolvePerformanceActionError,
  type CloseDevelopmentPlanFormValues,
  type DevelopmentPlanFormValues,
} from "./schemas";
import type {
  CompetencyView,
  DevelopmentPlanItemView,
  DevelopmentPlanView,
  EmployeeOption,
  PerformanceCycleView,
} from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_OPTION = "__none__";

function emptyItem() {
  return {
    action: "",
    type: "",
    targetDate: "",
    successMeasure: "",
    competencyId: "",
  };
}

function planItems(value: unknown): Array<{
  action: string;
  type: string;
  targetDate: string;
  successMeasure: string;
  competencyId: string;
}> {
  if (!Array.isArray(value)) return [emptyItem()];
  const items = value
    .filter(
      (item): item is DevelopmentPlanItemView =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => ({
      action: typeof item.action === "string" ? item.action : "",
      type: typeof item.type === "string" ? item.type : "",
      targetDate: typeof item.targetDate === "string" ? item.targetDate : "",
      successMeasure:
        typeof item.successMeasure === "string" ? item.successMeasure : "",
      competencyId:
        typeof item.competencyId === "string" ? item.competencyId : "",
    }));
  return items.length > 0 ? items : [emptyItem()];
}

export function DevelopmentPlanDialog({
  mode,
  plan,
  employees,
  cycles,
  competencies,
}: {
  mode: "create" | "edit";
  plan?: DevelopmentPlanView;
  employees: EmployeeOption[];
  cycles: PerformanceCycleView[];
  competencies: CompetencyView[];
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      mode,
      plan?.id,
      employees.map((employee) => employee.id),
      cycles.map((cycle) => cycle.id),
    ]),
  );
  const defaults = useMemo<DevelopmentPlanFormValues>(
    () => ({
      employeeId: plan?.employeeId ?? employees[0]?.id ?? "",
      cycleId: plan?.cycleId ?? "",
      items: plan ? planItems(plan.items) : [emptyItem()],
      submit: false,
    }),
    [plan, employees],
  );
  const form = useForm<DevelopmentPlanFormValues>({
    resolver: zodResolver(developmentPlanFormSchema),
    defaultValues: defaults,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });
  useEffect(() => {
    form.reset({
      employeeId: plan?.employeeId ?? employees[0]?.id ?? "",
      cycleId: plan?.cycleId ?? "",
      items: plan ? planItems(plan.items) : [emptyItem()],
      submit: false,
    });
    reset();
  }, [mode, plan, plan?.id, employees, cycles, competencies, form, reset]);
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const cycleId = useWatch({ control: form.control, name: "cycleId" });
  const submitNow = useWatch({ control: form.control, name: "submit" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createDevelopmentPlanAction, {
    onSuccess: () => {
      toast.success(t("messages.planCreated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateDevelopmentPlanAction, {
    onSuccess: () => {
      toast.success(t("messages.planUpdated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  function onSubmit(values: DevelopmentPlanFormValues) {
    setFormError(null);
    const items = buildDevelopmentPlanItems(values.items);
    if (mode === "edit" && plan) {
      const payload = { planId: plan.id, items };
      updateHook.execute({
        ...payload,
        client_request_id: keyFor(JSON.stringify(payload)),
      });
      return;
    }
    const payload = {
      employeeId: values.employeeId,
      ...(values.cycleId ? { cycleId: values.cycleId } : {}),
      items,
      submit: values.submit,
    };
    createHook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const errors = form.formState.errors;
  const title =
    mode === "create"
      ? t("development.createTitle")
      : t("development.editTitle");
  const description =
    mode === "create"
      ? t("development.createDescription")
      : t("development.editDescription");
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
            {t("development.create")}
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
              {mode === "edit" && plan ? (
                <>
                  <input type="hidden" {...form.register("employeeId")} />
                  <input type="hidden" {...form.register("cycleId")} />
                  <p className="text-sm text-muted-foreground">
                    {employees.find(
                      (employee) => employee.id === plan.employeeId,
                    )?.label ?? plan.employeeId}
                  </p>
                </>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!errors.employeeId}>
                    <FieldLabel htmlFor="plan-employee">
                      {t("cycles.employee")}
                    </FieldLabel>
                    <Select
                      value={employeeId ?? ""}
                      onValueChange={(value) =>
                        form.setValue("employeeId", value, {
                          shouldValidate: true,
                        })
                      }
                    >
                      <SelectTrigger id="plan-employee" className="w-full">
                        <SelectValue
                          placeholder={t("cycles.employeePlaceholder")}
                        />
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
                      {fieldError(errors.employeeId?.message)}
                    </FieldError>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="plan-cycle">
                      {t("development.cycle")}
                    </FieldLabel>
                    <Select
                      value={cycleId || NONE_OPTION}
                      onValueChange={(value) =>
                        form.setValue(
                          "cycleId",
                          value === NONE_OPTION ? "" : value,
                        )
                      }
                    >
                      <SelectTrigger id="plan-cycle" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_OPTION}>
                          {t("development.noCycle")}
                        </SelectItem>
                        {cycles.map((cycle) => (
                          <SelectItem key={cycle.id} value={cycle.id}>
                            {cycle.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              )}
              {fields.map((field, index) => {
                const itemErrors = errors.items?.[index];
                return (
                  <div
                    key={field.id}
                    className="flex flex-col gap-4 rounded-lg border p-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field data-invalid={!!itemErrors?.action}>
                        <FieldLabel htmlFor={`plan-item-${index}-action`}>
                          {t("development.itemAction")}
                        </FieldLabel>
                        <Input
                          id={`plan-item-${index}-action`}
                          aria-invalid={!!itemErrors?.action}
                          {...form.register(`items.${index}.action`)}
                        />
                        <FieldError>
                          {fieldError(itemErrors?.action?.message)}
                        </FieldError>
                      </Field>
                      <Field data-invalid={!!itemErrors?.type}>
                        <FieldLabel htmlFor={`plan-item-${index}-type`}>
                          {t("development.itemType")}
                        </FieldLabel>
                        <Input
                          id={`plan-item-${index}-type`}
                          aria-invalid={!!itemErrors?.type}
                          {...form.register(`items.${index}.type`)}
                        />
                        <FieldError>
                          {fieldError(itemErrors?.type?.message)}
                        </FieldError>
                      </Field>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field data-invalid={!!itemErrors?.targetDate}>
                        <FieldLabel htmlFor={`plan-item-${index}-date`}>
                          {t("development.itemTargetDate")}
                        </FieldLabel>
                        <Input
                          id={`plan-item-${index}-date`}
                          type="date"
                          aria-invalid={!!itemErrors?.targetDate}
                          {...form.register(`items.${index}.targetDate`)}
                        />
                        <FieldError>
                          {fieldError(itemErrors?.targetDate?.message)}
                        </FieldError>
                      </Field>
                      <Field data-invalid={!!itemErrors?.competencyId}>
                        <FieldLabel htmlFor={`plan-item-${index}-competency`}>
                          {t("development.itemCompetency")}
                        </FieldLabel>
                        <Controller
                          control={form.control}
                          name={`items.${index}.competencyId`}
                          render={({ field: competencyField }) => (
                            <Select
                              value={competencyField.value || NONE_OPTION}
                              onValueChange={(value) =>
                                competencyField.onChange(
                                  value === NONE_OPTION ? "" : value,
                                )
                              }
                            >
                              <SelectTrigger
                                id={`plan-item-${index}-competency`}
                                className="w-full"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE_OPTION}>
                                  {t("development.noCompetency")}
                                </SelectItem>
                                {competencies.map((competency) => (
                                  <SelectItem
                                    key={competency.id}
                                    value={competency.id}
                                  >
                                    {competency.code} — {competency.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <FieldError>
                          {fieldError(itemErrors?.competencyId?.message)}
                        </FieldError>
                      </Field>
                    </div>
                    <Field data-invalid={!!itemErrors?.successMeasure}>
                      <FieldLabel htmlFor={`plan-item-${index}-measure`}>
                        {t("development.itemSuccessMeasure")}
                      </FieldLabel>
                      <Textarea
                        id={`plan-item-${index}-measure`}
                        aria-invalid={!!itemErrors?.successMeasure}
                        {...form.register(`items.${index}.successMeasure`)}
                      />
                      <FieldError>
                        {fieldError(itemErrors?.successMeasure?.message)}
                      </FieldError>
                    </Field>
                    {fields.length > 1 ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(index)}
                        >
                          <Trash02Icon />
                          {t("development.removeItem")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {errors.items?.message ? (
                <FieldError>{fieldError(errors.items.message)}</FieldError>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append(emptyItem())}
                >
                  <PlusIcon />
                  {t("development.addItem")}
                </Button>
                {mode === "create" ? (
                  <Field orientation="horizontal" className="w-auto">
                    <FieldLabel htmlFor="plan-submit-now">
                      {t("development.submitNow")}
                    </FieldLabel>
                    <Controller
                      control={form.control}
                      name="submit"
                      render={({ field: submitField }) => (
                        <Switch
                          id="plan-submit-now"
                          checked={submitField.value}
                          onCheckedChange={submitField.onChange}
                        />
                      )}
                    />
                  </Field>
                ) : null}
              </div>
              {submitNow && mode === "create" ? (
                <p className="text-xs text-muted-foreground">
                  {t("development.submitHint")}
                </p>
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
              disabled={
                isPending || (mode === "create" && employees.length === 0)
              }
            >
              {isPending ? <Spinner /> : null}
              {mode === "create"
                ? t("development.submitCreate")
                : t("development.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function SubmitPlanDialog({ plan }: { plan: DevelopmentPlanView }) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(plan.id);
  useEffect(() => {
    reset();
  }, [plan.id, reset]);
  const hook = useAction(submitDevelopmentPlanAction, {
    onSuccess: () => {
      toast.success(t("messages.planSubmitted"));
      setOpen(false);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <Rocket01Icon />
          {t("development.submit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("development.submitTitle")}</DialogTitle>
            <DialogDescription>
              {t("development.submitDescription")}
            </DialogDescription>
          </DialogHeader>
          <FormAlert message={formError} />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={hook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={hook.isPending}
              onClick={() =>
                hook.execute({
                  planId: plan.id,
                  client_request_id: keyFor(`submit:${plan.id}`),
                })
              }
            >
              {hook.isPending ? <Spinner /> : null}
              {t("development.submitConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function CloseDevelopmentPlanDialog({
  plan,
}: {
  plan: DevelopmentPlanView;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(plan.id);
  const form = useForm<CloseDevelopmentPlanFormValues>({
    resolver: zodResolver(closeDevelopmentPlanFormSchema),
    defaultValues: { evaluationNote: "" },
  });
  useEffect(() => {
    form.reset({ evaluationNote: "" });
    reset();
  }, [plan.id, form, reset]);
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(closeDevelopmentPlanAction, {
    onSuccess: () => {
      toast.success(t("messages.planClosed"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  function onSubmit(values: CloseDevelopmentPlanFormValues) {
    setFormError(null);
    const payload = {
      planId: plan.id,
      ...(values.evaluationNote.trim()
        ? { evaluationNote: values.evaluationNote }
        : {}),
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Lock01Icon />
          {t("development.close")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("development.closeTitle")}</DialogTitle>
            <DialogDescription>
              {t("development.closeDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.evaluationNote}>
                <FieldLabel htmlFor={`plan-close-note-${plan.id}`}>
                  {t("development.evaluationNote")}
                </FieldLabel>
                <Textarea
                  id={`plan-close-note-${plan.id}`}
                  aria-invalid={!!form.formState.errors.evaluationNote}
                  {...form.register("evaluationNote")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.evaluationNote?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={hook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={hook.isPending}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("development.closeConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
