"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon, Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection, FormSectionGrid } from "@/components/common/form-section";
import {
  AddRowButton,
  RepeatableRowEditor,
} from "@/components/common/repeatable-row-editor";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import { upsertCareerPathAction } from "@/lib/performance/ui-actions";
import {
  buildNextRolesPayload,
  buildReadinessCriteriaPayload,
  careerPathSummary,
  parseOptionalNumberInput,
  type TranslateFn,
} from "./helpers";
import {
  careerPathFormSchema,
  resolvePerformanceActionError,
  type CareerPathFormValues,
} from "./schemas";
import type { CareerPathView, JobFamilyLabel, PositionOption } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_OPTION = "__none__";

function emptyRow() {
  return { positionId: "", notes: "" };
}

export function CareerPathDialog({
  mode,
  path,
  positions,
  jobFamilies,
}: {
  mode: "create" | "edit";
  path?: CareerPathView;
  positions: PositionOption[];
  jobFamilies: JobFamilyLabel[];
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
      path?.id,
      positions.map((position) => position.id),
      jobFamilies.map((family) => family.id),
    ]),
  );
  const defaults = useMemo<CareerPathFormValues>(() => {
    if (path) {
      const summary = careerPathSummary(path);
      return {
        fromPositionId: summary.fromPositionId ?? "",
        jobFamilyId: summary.jobFamilyId ?? "",
        nextRoles: summary.nextRoles,
        criteria: summary.criteria,
        active: summary.active,
      };
    }
    return {
      fromPositionId: "",
      jobFamilyId: "",
      nextRoles: [emptyRow()],
      criteria: {
        minPerformanceRating: null,
        maxCompetencyGap: null,
        minTenureYears: null,
        maxOpenDevelopmentPlans: null,
      },
      active: true,
    };
  }, [path]);
  const hasExistingCriteria = Object.values(defaults.criteria).some(
    (value) => value !== null && value !== undefined,
  );
  const [criteriaExpanded, setCriteriaExpanded] = useState(false);
  const form = useForm<CareerPathFormValues>({
    resolver: zodResolver(careerPathFormSchema),
    defaultValues: defaults,
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "nextRoles",
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [mode, path?.id, defaults, form, reset]);
  const fromPositionId = useWatch({
    control: form.control,
    name: "fromPositionId",
  });
  const jobFamilyId = useWatch({ control: form.control, name: "jobFamilyId" });
  const active = useWatch({ control: form.control, name: "active" });
  const nextRolesWatch = useWatch({ control: form.control, name: "nextRoles" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(upsertCareerPathAction, {
    onSuccess: () => {
      toast.success(t("messages.careerPathSaved"));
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
  function onSubmit(values: CareerPathFormValues) {
    setFormError(null);
    const payload = {
      ...(path ? { id: path.id } : {}),
      fromPositionId: values.fromPositionId || null,
      jobFamilyId: values.jobFamilyId || null,
      nextRoles: buildNextRolesPayload(values.nextRoles),
      readinessCriteria: buildReadinessCriteriaPayload(values.criteria),
      active: values.active,
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const errors = form.formState.errors;
  const title =
    mode === "create" ? t("career.createTitle") : t("career.editTitle");
  const description =
    mode === "create"
      ? t("career.createDescription")
      : t("career.editDescription");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
        if (next) setCriteriaExpanded(hasExistingCriteria);
      }}
    >
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <PlusIcon />
            {t("career.create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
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
              <FormSection title={t("career.sections.path")}>
                <FormSectionGrid>
                  <Field data-invalid={!!errors.fromPositionId}>
                    <FieldLabel htmlFor={`career-${mode}-position`}>
                      {t("career.fromPosition")}
                    </FieldLabel>
                    <Select
                      value={fromPositionId || NONE_OPTION}
                      onValueChange={(value) =>
                        form.setValue(
                          "fromPositionId",
                          value === NONE_OPTION ? "" : value,
                          { shouldValidate: true },
                        )
                      }
                    >
                      <SelectTrigger
                        id={`career-${mode}-position`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_OPTION}>
                          {t("career.noPosition")}
                        </SelectItem>
                        {positions.map((position) => (
                          <SelectItem key={position.id} value={position.id}>
                            {position.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(errors.fromPositionId?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!errors.jobFamilyId}>
                    <FieldLabel htmlFor={`career-${mode}-family`}>
                      {t("career.jobFamily")}
                    </FieldLabel>
                    <Select
                      value={jobFamilyId || NONE_OPTION}
                      onValueChange={(value) =>
                        form.setValue(
                          "jobFamilyId",
                          value === NONE_OPTION ? "" : value,
                          { shouldValidate: true },
                        )
                      }
                    >
                      <SelectTrigger
                        id={`career-${mode}-family`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE_OPTION}>
                          {t("career.noFamily")}
                        </SelectItem>
                        {jobFamilies.map((family) => (
                          <SelectItem key={family.id} value={family.id}>
                            {family.code} — {family.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(errors.jobFamilyId?.message)}
                    </FieldError>
                  </Field>
                </FormSectionGrid>
                <Field
                  orientation="horizontal"
                  className="rounded-lg border border-border p-4"
                >
                  <FieldLabel htmlFor={`career-${mode}-active`}>
                    {t("career.active")}
                  </FieldLabel>
                  <Switch
                    id={`career-${mode}-active`}
                    checked={active}
                    onCheckedChange={(checked) =>
                      form.setValue("active", checked, {
                        shouldValidate: true,
                      })
                    }
                  />
                </Field>
              </FormSection>
              <FormSection
                title={t("career.sections.nextRoles")}
                actions={
                  <AddRowButton onClick={() => append(emptyRow())}>
                    {t("career.addRole")}
                  </AddRowButton>
                }
              >
                {fields.map((field, index) => {
                  const rowErrors = errors.nextRoles?.[index];
                  return (
                    <RepeatableRowEditor
                      key={field.id}
                      index={index}
                      title={`${t("career.role")} ${index + 1}`}
                      actions={
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(index)}
                          disabled={fields.length <= 1}
                        >
                          <Trash02Icon />
                          {t("career.removeRole")}
                        </Button>
                      }
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field data-invalid={!!rowErrors?.positionId}>
                          <FieldLabel htmlFor={`career-${mode}-role-${index}`}>
                            {t("career.role")}
                          </FieldLabel>
                          <Select
                            value={
                              nextRolesWatch?.[index]?.positionId || NONE_OPTION
                            }
                            onValueChange={(value) =>
                              form.setValue(
                                `nextRoles.${index}.positionId`,
                                value === NONE_OPTION ? "" : value,
                                { shouldValidate: true },
                              )
                            }
                          >
                            <SelectTrigger
                              id={`career-${mode}-role-${index}`}
                              className="w-full"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE_OPTION}>
                                {t("career.noPosition")}
                              </SelectItem>
                              {positions.map((position) => (
                                <SelectItem
                                  key={position.id}
                                  value={position.id}
                                >
                                  {position.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FieldError>
                            {fieldError(rowErrors?.positionId?.message)}
                          </FieldError>
                        </Field>
                        <Field data-invalid={!!rowErrors?.notes}>
                          <FieldLabel htmlFor={`career-${mode}-notes-${index}`}>
                            {t("career.notes")}
                          </FieldLabel>
                          <Input
                            id={`career-${mode}-notes-${index}`}
                            aria-invalid={!!rowErrors?.notes}
                            {...form.register(`nextRoles.${index}.notes`)}
                          />
                          <FieldError>
                            {fieldError(rowErrors?.notes?.message)}
                          </FieldError>
                        </Field>
                      </div>
                    </RepeatableRowEditor>
                  );
                })}
                {errors.nextRoles?.message ? (
                  <FieldError>
                    {fieldError(errors.nextRoles.message)}
                  </FieldError>
                ) : null}
              </FormSection>
              <details
                open={criteriaExpanded}
                onToggle={(event) =>
                  setCriteriaExpanded(event.currentTarget.open)
                }
                className="rounded-xl border border-border bg-card"
              >
                <summary className="cursor-pointer list-none px-4 py-3 text-base font-medium tracking-tight sm:px-5">
                  {t("career.sections.criteria")}
                </summary>
                <div className="border-t border-border p-4 sm:p-5">
                  <FormSectionGrid>
                    <Field
                      data-invalid={!!errors.criteria?.minPerformanceRating}
                    >
                      <FieldLabel htmlFor={`career-${mode}-min-rating`}>
                        {t("criteria.minPerformanceRating")}
                      </FieldLabel>
                      <Input
                        id={`career-${mode}-min-rating`}
                        type="number"
                        step="any"
                        min={0}
                        {...form.register("criteria.minPerformanceRating", {
                          setValueAs: parseOptionalNumberInput,
                        })}
                      />
                      <FieldError>
                        {fieldError(
                          errors.criteria?.minPerformanceRating?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.criteria?.maxCompetencyGap}>
                      <FieldLabel htmlFor={`career-${mode}-max-gap`}>
                        {t("criteria.maxCompetencyGap")}
                      </FieldLabel>
                      <Input
                        id={`career-${mode}-max-gap`}
                        type="number"
                        step={1}
                        min={0}
                        {...form.register("criteria.maxCompetencyGap", {
                          setValueAs: parseOptionalNumberInput,
                        })}
                      />
                      <FieldError>
                        {fieldError(errors.criteria?.maxCompetencyGap?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.criteria?.minTenureYears}>
                      <FieldLabel htmlFor={`career-${mode}-min-tenure`}>
                        {t("criteria.minTenureYears")}
                      </FieldLabel>
                      <Input
                        id={`career-${mode}-min-tenure`}
                        type="number"
                        step="any"
                        min={0}
                        {...form.register("criteria.minTenureYears", {
                          setValueAs: parseOptionalNumberInput,
                        })}
                      />
                      <FieldError>
                        {fieldError(errors.criteria?.minTenureYears?.message)}
                      </FieldError>
                    </Field>
                    <Field
                      data-invalid={!!errors.criteria?.maxOpenDevelopmentPlans}
                    >
                      <FieldLabel htmlFor={`career-${mode}-max-plans`}>
                        {t("criteria.maxOpenDevelopmentPlans")}
                      </FieldLabel>
                      <Input
                        id={`career-${mode}-max-plans`}
                        type="number"
                        step={1}
                        min={0}
                        {...form.register("criteria.maxOpenDevelopmentPlans", {
                          setValueAs: parseOptionalNumberInput,
                        })}
                      />
                      <FieldError>
                        {fieldError(
                          errors.criteria?.maxOpenDevelopmentPlans?.message,
                        )}
                      </FieldError>
                    </Field>
                  </FormSectionGrid>
                </div>
              </details>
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
              disabled={hook.isPending || positions.length === 0}
            >
              {hook.isPending ? <Spinner /> : null}
              {mode === "create"
                ? t("career.submitCreate")
                : t("career.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
