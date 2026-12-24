"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Edit01Icon,
  PlusIcon,
  Target03Icon,
  Trash02Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  changeGoalTargetAction,
  setGoalsAction,
} from "@/lib/performance/ui-actions";
import {
  latestGoalVersion,
  parseOptionalNumberInput,
  parseRequiredNumberInput,
  sumWeights,
  type TranslateFn,
} from "./helpers";
import {
  buildGoalActionPayload,
  changeGoalTargetFormSchema,
  resolvePerformanceActionError,
  setGoalsFormSchemaFor,
  type ChangeGoalTargetFormValues,
  type SetGoalsFormValues,
} from "./schemas";
import type { EmployeeOption, GoalView } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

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

export function SetGoalsDialog({
  cycleId,
  ratingScale,
  employees,
  fixedEmployee,
  triggerLabel,
}: {
  cycleId: string;
  ratingScale: number;
  employees: EmployeeOption[];
  fixedEmployee?: EmployeeOption;
  triggerLabel?: string;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <Target03Icon />
          {triggerLabel ?? t("goals.set")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("goals.setTitle")}</DialogTitle>
            <DialogDescription>{t("goals.setDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              {fixedEmployee ? (
                <>
                  <input type="hidden" {...form.register("employeeId")} />
                  <p className="text-sm text-muted-foreground">
                    {fixedEmployee.label}
                  </p>
                </>
              ) : (
                <Field data-invalid={!!errors.employeeId}>
                  <FieldLabel htmlFor={`goals-employee-${cycleId}`}>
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
                    <SelectTrigger
                      id={`goals-employee-${cycleId}`}
                      className="w-full"
                    >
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
              )}
              {fields.map((field, index) => {
                const goalErrors = errors.goals?.[index];
                return (
                  <div
                    key={field.id}
                    className="flex flex-col gap-4 rounded-lg border p-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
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
                    </div>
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
                    <div className="flex flex-col gap-3">
                      <p className="text-sm font-medium">
                        {t("goals.behavioralTitle")}
                      </p>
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
                                goalErrors?.behavioral?.[String(score)]
                                  ?.message,
                              )}
                            </FieldError>
                          </Field>
                        ),
                      )}
                    </div>
                    {fields.length > 1 ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(index)}
                        >
                          <Trash02Icon />
                          {t("goals.remove")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              <p className="text-sm text-muted-foreground">
                {t("goals.weightTotal", { total })}
              </p>
              {errors.goals?.message ? (
                <FieldError>{fieldError(errors.goals.message)}</FieldError>
              ) : null}
              <div className="flex justify-start">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => append(emptyGoal(ratingScale))}
                >
                  <PlusIcon />
                  {t("goals.add")}
                </Button>
              </div>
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
              {t("goals.submit")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeGoalTargetDialog({ goal }: { goal: GoalView }) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const latest = latestGoalVersion(goal);
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([goal.id, latest?.targetValue, latest?.weight, goal.weight]),
  );
  const form = useForm<ChangeGoalTargetFormValues>({
    resolver: zodResolver(changeGoalTargetFormSchema),
    defaultValues: {
      targetValue: latest?.targetValue ?? 0,
      weight: latest?.weight ?? goal.weight ?? null,
      effectiveFrom: new Date().toISOString().slice(0, 10),
      reason: "",
    },
  });
  useEffect(() => {
    form.reset({
      targetValue: latest?.targetValue ?? 0,
      weight: latest?.weight ?? goal.weight ?? null,
      effectiveFrom: new Date().toISOString().slice(0, 10),
      reason: "",
    });
    reset();
  }, [goal.id, latest?.targetValue, latest?.weight, goal.weight, form, reset]);
  const weight = useWatch({ control: form.control, name: "weight" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(changeGoalTargetAction, {
    onSuccess: () => {
      toast.success(t("messages.goalTargetChanged"));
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
  function onSubmit(values: ChangeGoalTargetFormValues) {
    setFormError(null);
    const payload = {
      goalId: goal.id,
      targetValue: values.targetValue,
      ...(typeof values.weight === "number" && Number.isFinite(values.weight)
        ? { weight: values.weight }
        : {}),
      effectiveFrom: values.effectiveFrom,
      reason: values.reason,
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
          <Edit01Icon />
          {t("goals.changeTarget")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("goals.changeTargetTitle")}</DialogTitle>
            <DialogDescription>
              {t("goals.changeTargetDescription", { title: goal.title })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.targetValue}>
                  <FieldLabel htmlFor={`goal-target-${goal.id}`}>
                    {t("goals.targetValue")}
                  </FieldLabel>
                  <Input
                    id={`goal-target-${goal.id}`}
                    type="number"
                    step="any"
                    aria-invalid={!!form.formState.errors.targetValue}
                    {...form.register("targetValue", {
                      setValueAs: parseRequiredNumberInput,
                    })}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.targetValue?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.weight}>
                  <FieldLabel htmlFor={`goal-weight-${goal.id}`}>
                    {t("goals.weight")}
                  </FieldLabel>
                  <Input
                    id={`goal-weight-${goal.id}`}
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    aria-invalid={!!form.formState.errors.weight}
                    {...form.register("weight", {
                      setValueAs: parseOptionalNumberInput,
                    })}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.weight?.message)}
                  </FieldError>
                </Field>
              </div>
              <p className="text-sm text-muted-foreground">
                {t("goals.currentWeight", { weight: weight ?? "—" })}
              </p>
              <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                <FieldLabel htmlFor={`goal-effective-${goal.id}`}>
                  {t("goals.effectiveFrom")}
                </FieldLabel>
                <Input
                  id={`goal-effective-${goal.id}`}
                  type="date"
                  aria-invalid={!!form.formState.errors.effectiveFrom}
                  {...form.register("effectiveFrom")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.effectiveFrom?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor={`goal-reason-${goal.id}`}>
                  {t("goals.reason")}
                </FieldLabel>
                <Textarea
                  id={`goal-reason-${goal.id}`}
                  aria-invalid={!!form.formState.errors.reason}
                  {...form.register("reason")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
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
              {t("goals.submitTarget")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
