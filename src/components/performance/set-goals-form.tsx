"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormPageActions,
  FormSection,
  FormSectionGrid,
} from "@/components/common/form-section";
import {
  AddRowButton,
  RepeatableRowEditor,
} from "@/components/common/repeatable-row-editor";
import { PerformanceEmployeePicker } from "./employee-picker";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { setGoalsAction } from "@/lib/performance/ui-actions";
import {
  parseRequiredNumberInput,
  sumWeights,
  type TranslateFn,
} from "./helpers";
import {
  buildGoalActionPayload,
  resolvePerformanceActionError,
  setGoalsFormSchemaFor,
  type SetGoalsFormValues,
} from "./schemas";
import type { EmployeeOption } from "./types";
import { useClientRequestId } from "./use-client-request-id";

function emptyGoal(ratingScale: number) {
  const behavioral: Record<string, string> = {};
  for (let score = 1; score <= ratingScale; score += 1) {
    behavioral[String(score)] = "";
  }
  return {
    title: "",
    description: "",
    unit: "",
    weight: 100,
    targetValue: 0,
    measurementMethod: "",
    behavioral,
  };
}

export function SetGoalsForm({
  cycleId,
  ratingScale,
  employees,
  fixedEmployee,
}: {
  cycleId: string;
  ratingScale: number;
  employees: EmployeeOption[];
  fixedEmployee?: EmployeeOption;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const { keyFor, reset } = useClientRequestId();
  const schema = useMemo(
    () => setGoalsFormSchemaFor(ratingScale),
    [ratingScale],
  );
  const form = useForm<SetGoalsFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      employeeId: fixedEmployee?.id ?? employees[0]?.id ?? "",
      goals: [emptyGoal(ratingScale)],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "goals",
  });
  useEffect(() => {
    form.reset({
      employeeId: fixedEmployee?.id ?? employees[0]?.id ?? "",
      goals: [emptyGoal(ratingScale)],
    });
    reset();
  }, [cycleId, ratingScale, fixedEmployee?.id, employees, form, reset]);
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const goals = useWatch({ control: form.control, name: "goals" });
  const total = sumWeights((goals ?? []).map((goal) => goal?.weight));
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(setGoalsAction, {
    onSuccess: () => {
      toast.success(t("messages.goalsSaved"));
      setFormError(null);
      reset();
      router.push("/performance/team" as Route);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  function onSubmit(values: SetGoalsFormValues) {
    setFormError(null);
    const payload = {
      cycleId,
      employeeId: values.employeeId,
      goals: buildGoalActionPayload(values, ratingScale),
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const errors = form.formState.errors;
  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormAlert message={formError} />
      <FormSection
        title={t("goals.setTitle")}
        description={t("goals.setDescription")}
      >
        {fixedEmployee ? (
          <input type="hidden" {...form.register("employeeId")} />
        ) : (
          <Field data-invalid={!!errors.employeeId}>
            <FieldLabel htmlFor={`goals-employee-${cycleId}`}>
              {t("cycles.employee")}
            </FieldLabel>
            <PerformanceEmployeePicker
              id={`goals-employee-${cycleId}`}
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
        )}
        <p className="text-sm text-muted-foreground">
          {t("goals.weightTotal", { total })}
        </p>
      </FormSection>
      <FormSection
        title={t("goals.title")}
        actions={
          <AddRowButton onClick={() => append(emptyGoal(ratingScale))}>
            {t("goals.add")}
          </AddRowButton>
        }
      >
        {fields.map((field, index) => {
          const goalErrors = errors.goals?.[index];
          return (
            <RepeatableRowEditor
              key={field.id}
              index={index}
              title={`${t("goals.title")} ${index + 1}`}
              actions={
                fields.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(index)}
                  >
                    <Trash02Icon />
                    {t("goals.remove")}
                  </Button>
                ) : null
              }
            >
              <FieldGroup className="gap-4">
                <FormSectionGrid>
                  <Field data-invalid={!!goalErrors?.title}>
                    <FieldLabel htmlFor={`goal-${index}-title`}>
                      {t("goals.title")}
                    </FieldLabel>
                    <Input
                      id={`goal-${index}-title`}
                      aria-invalid={!!goalErrors?.title}
                      {...form.register(`goals.${index}.title`)}
                    />
                    <FieldError>
                      {fieldError(goalErrors?.title?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!goalErrors?.weight}>
                    <FieldLabel htmlFor={`goal-${index}-weight`}>
                      {t("goals.weight")}
                    </FieldLabel>
                    <Input
                      id={`goal-${index}-weight`}
                      type="number"
                      min={0}
                      max={100}
                      step={0.01}
                      aria-invalid={!!goalErrors?.weight}
                      {...form.register(`goals.${index}.weight`, {
                        setValueAs: parseRequiredNumberInput,
                      })}
                    />
                    <FieldError>
                      {fieldError(goalErrors?.weight?.message)}
                    </FieldError>
                  </Field>
                </FormSectionGrid>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field data-invalid={!!goalErrors?.targetValue}>
                    <FieldLabel htmlFor={`goal-${index}-target`}>
                      {t("goals.targetValue")}
                    </FieldLabel>
                    <Input
                      id={`goal-${index}-target`}
                      type="number"
                      step="any"
                      aria-invalid={!!goalErrors?.targetValue}
                      {...form.register(`goals.${index}.targetValue`, {
                        setValueAs: parseRequiredNumberInput,
                      })}
                    />
                    <FieldError>
                      {fieldError(goalErrors?.targetValue?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!goalErrors?.unit}>
                    <FieldLabel htmlFor={`goal-${index}-unit`}>
                      {t("goals.unit")}
                    </FieldLabel>
                    <Input
                      id={`goal-${index}-unit`}
                      aria-invalid={!!goalErrors?.unit}
                      {...form.register(`goals.${index}.unit`)}
                    />
                    <FieldError>
                      {fieldError(goalErrors?.unit?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!goalErrors?.measurementMethod}>
                    <FieldLabel htmlFor={`goal-${index}-method`}>
                      {t("goals.measurementMethod")}
                    </FieldLabel>
                    <Input
                      id={`goal-${index}-method`}
                      aria-invalid={!!goalErrors?.measurementMethod}
                      {...form.register(`goals.${index}.measurementMethod`)}
                    />
                    <FieldError>
                      {fieldError(goalErrors?.measurementMethod?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field data-invalid={!!goalErrors?.description}>
                  <FieldLabel htmlFor={`goal-${index}-description`}>
                    {t("goals.description")}
                  </FieldLabel>
                  <Textarea
                    id={`goal-${index}-description`}
                    aria-invalid={!!goalErrors?.description}
                    {...form.register(`goals.${index}.description`)}
                  />
                  <FieldError>
                    {fieldError(goalErrors?.description?.message)}
                  </FieldError>
                </Field>
                <details className="rounded-lg border border-border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {t("goals.behavioralTitle")}
                  </summary>
                  <div className="mt-3 flex flex-col gap-3">
                    {Array.from({ length: ratingScale }, (_, i) => i + 1).map(
                      (score) => (
                        <Field
                          key={score}
                          data-invalid={
                            !!goalErrors?.behavioral?.[String(score)]
                          }
                        >
                          <FieldLabel
                            htmlFor={`goal-${index}-behavioral-${score}`}
                          >
                            {t("goals.behavioralScore", { score })}
                          </FieldLabel>
                          <Textarea
                            id={`goal-${index}-behavioral-${score}`}
                            aria-invalid={
                              !!goalErrors?.behavioral?.[String(score)]
                            }
                            {...form.register(
                              `goals.${index}.behavioral.${score}`,
                            )}
                          />
                          <FieldError>
                            {fieldError(
                              goalErrors?.behavioral?.[String(score)]?.message,
                            )}
                          </FieldError>
                        </Field>
                      ),
                    )}
                  </div>
                </details>
              </FieldGroup>
            </RepeatableRowEditor>
          );
        })}
      </FormSection>
      <FormPageActions className="-mx-4 border-t border-border sm:-mx-6">
        <Button asChild variant="outline" disabled={hook.isPending}>
          <Link href={"/performance/team" as Route}>
            {tAll("common.cancel")}
          </Link>
        </Button>
        <Button type="submit" disabled={hook.isPending}>
          {hook.isPending ? <Spinner /> : null}
          {tAll("common.save")}
        </Button>
      </FormPageActions>
    </form>
  );
}
