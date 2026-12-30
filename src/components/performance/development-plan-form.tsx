"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
} from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormPageActions,
  FormSection,
  FormSectionGrid,
} from "@/components/common/form-section";
import { FormTabs } from "@/components/common/form-tabs";
import { FormWizard } from "@/components/common/form-wizard";
import {
  AddRowButton,
  RepeatableRowEditor,
} from "@/components/common/repeatable-row-editor";
import { PerformanceEmployeePicker } from "./employee-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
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
  createDevelopmentPlanAction,
  updateDevelopmentPlanAction,
} from "@/lib/performance/ui-actions";
import {
  buildDevelopmentPlanItems,
  developmentPlanFormSchema,
  resolvePerformanceActionError,
  type DevelopmentPlanFormValues,
} from "./schemas";
import type { TranslateFn } from "./helpers";
import type {
  CompetencyView,
  DevelopmentPlanItemView,
  DevelopmentPlanView,
  EmployeeOption,
  PerformanceCycleView,
} from "./types";
import { useClientRequestId } from "./use-client-request-id";

const NONE_OPTION = "__none__";
type StepValue = "setup" | "items" | "review";

function emptyItem() {
  return {
    action: "",
    type: "",
    targetDate: "",
    successMeasure: "",
    competencyId: "",
  };
}

function planItems(value: unknown) {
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

export function DevelopmentPlanForm({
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
  const [activeStep, setActiveStep] = useState<StepValue>("setup");
  const [formError, setFormError] = useState<string | null>(null);
  const { keyFor, reset } = useClientRequestId();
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
    form.reset(defaults);
    reset();
  }, [defaults, form, reset]);
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const cycleId = useWatch({ control: form.control, name: "cycleId" });
  const submitNow = useWatch({ control: form.control, name: "submit" });
  const itemsWatch = useWatch({ control: form.control, name: "items" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createDevelopmentPlanAction, {
    onSuccess: () => {
      toast.success(t("messages.planCreated"));
      setFormError(null);
      reset();
      router.push("/performance/development" as Route);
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
      setFormError(null);
      reset();
      router.push("/performance/development" as Route);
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
  function onInvalid(errors: FieldErrors<DevelopmentPlanFormValues>) {
    if (errors.employeeId || errors.cycleId) setActiveStep("setup");
    else if (errors.items) setActiveStep("items");
  }
  const errors = form.formState.errors;
  const employeeLabel =
    employees.find((employee) => employee.id === plan?.employeeId)?.label ??
    employees.find((employee) => employee.id === employeeId)?.label ??
    "—";
  const cycleLabel =
    cycles.find((cycle) => cycle.id === (plan?.cycleId ?? cycleId))?.name ??
    t("development.noCycle");
  const setupSection = (
    <FormSection title={t("development.createTitle")}>
      {mode === "edit" && plan ? (
        <>
          <input type="hidden" {...form.register("employeeId")} />
          <input type="hidden" {...form.register("cycleId")} />
          <p className="text-sm text-muted-foreground">{employeeLabel}</p>
        </>
      ) : (
        <FormSectionGrid>
          <Field data-invalid={!!errors.employeeId}>
            <FieldLabel htmlFor="plan-employee">
              {t("cycles.employee")}
            </FieldLabel>
            <PerformanceEmployeePicker
              id="plan-employee"
              options={employees}
              value={employeeId ?? ""}
              onValueChange={(value) =>
                form.setValue("employeeId", value, { shouldValidate: true })
              }
              placeholder={t("cycles.employeePlaceholder")}
              searchPlaceholder={tAll("common.search")}
              emptyLabel={tAll("common.noResults")}
              invalid={!!errors.employeeId}
            />
            <FieldError>{fieldError(errors.employeeId?.message)}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="plan-cycle">
              {t("development.cycle")}
            </FieldLabel>
            <Select
              value={cycleId || NONE_OPTION}
              onValueChange={(value) =>
                form.setValue("cycleId", value === NONE_OPTION ? "" : value, {
                  shouldValidate: true,
                })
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
        </FormSectionGrid>
      )}
    </FormSection>
  );
  const itemsSection = (
    <FormSection
      title={t("development.items")}
      actions={
        <AddRowButton onClick={() => append(emptyItem())}>
          {t("development.addItem")}
        </AddRowButton>
      }
    >
      {fields.map((field, index) => {
        const itemErrors = errors.items?.[index];
        return (
          <RepeatableRowEditor
            key={field.id}
            index={index}
            title={`${t("development.itemAction")} ${index + 1}`}
            actions={
              fields.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(index)}
                >
                  <Trash02Icon />
                  {t("development.removeItem")}
                </Button>
              ) : null
            }
          >
            <FormSectionGrid>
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
                <FieldError>{fieldError(itemErrors?.type?.message)}</FieldError>
              </Field>
            </FormSectionGrid>
            <FormSectionGrid>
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
                          <SelectItem key={competency.id} value={competency.id}>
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
            </FormSectionGrid>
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
          </RepeatableRowEditor>
        );
      })}
      {errors.items?.message ? (
        <FieldError>{fieldError(errors.items.message)}</FieldError>
      ) : null}
    </FormSection>
  );
  const reviewSection = (
    <FormSection title={tAll("common.review")}>
      <FormSectionGrid>
        <Field>
          <FieldLabel>{t("cycles.employee")}</FieldLabel>
          <p className="text-sm">{employeeLabel}</p>
        </Field>
        <Field>
          <FieldLabel>{t("development.cycle")}</FieldLabel>
          <p className="text-sm">{cycleLabel}</p>
        </Field>
      </FormSectionGrid>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("development.items")}</p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {(itemsWatch ?? []).map((item, index) => (
            <li key={index}>
              {item?.action} · {item?.type}
              {item?.targetDate ? ` · ${item.targetDate}` : ""}
            </li>
          ))}
        </ul>
      </div>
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
      {submitNow && mode === "create" ? (
        <p className="text-xs text-muted-foreground">
          {t("development.submitHint")}
        </p>
      ) : null}
    </FormSection>
  );
  const sections: Record<StepValue, ReactNode> = {
    setup: setupSection,
    items: itemsSection,
    review: reviewSection,
  };
  const steps = [
    {
      value: "setup" as const,
      label: t("development.steps.setup"),
      error: errors.employeeId || errors.cycleId ? 1 : 0,
    },
    {
      value: "items" as const,
      label: t("development.steps.items"),
      error: errors.items ? 1 : 0,
    },
    {
      value: "review" as const,
      label: t("development.steps.review"),
    },
  ];
  return (
    <form
      onSubmit={form.handleSubmit(onSubmit, onInvalid)}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormAlert message={formError} />
      {mode === "create" ? (
        <FormWizard
          steps={steps}
          value={activeStep}
          onValueChange={(value) => setActiveStep(value as StepValue)}
        >
          {sections[activeStep]}
        </FormWizard>
      ) : (
        <FormTabs
          value={activeStep}
          onValueChange={(value) => setActiveStep(value as StepValue)}
          items={steps.map((step) => ({
            ...step,
            content: sections[step.value],
          }))}
        />
      )}
      <FormPageActions className="-mx-4 border-t border-border sm:-mx-6">
        {mode === "create" && activeStep !== "setup" ? (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setActiveStep(activeStep === "review" ? "items" : "setup")
            }
            disabled={isPending}
          >
            {tAll("common.back")}
          </Button>
        ) : (
          <Button asChild variant="outline" disabled={isPending}>
            <Link href={"/performance/development" as Route}>
              {tAll("common.cancel")}
            </Link>
          </Button>
        )}
        {mode === "create" && activeStep !== "review" ? (
          <Button
            type="button"
            onClick={() =>
              setActiveStep(activeStep === "setup" ? "items" : "review")
            }
          >
            {tAll("common.next")}
          </Button>
        ) : (
          <Button type="submit" disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {mode === "create"
              ? t("development.submitCreate")
              : t("development.submitSave")}
          </Button>
        )}
      </FormPageActions>
    </form>
  );
}
