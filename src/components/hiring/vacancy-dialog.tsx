"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon, Trash01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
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
import { filterPositionsByOrgUnit } from "@/lib/people/position-filter";
import type { VacancyView } from "@/lib/hiring/vacancies";
import {
  createVacancyAction,
  updateVacancyAction,
} from "@/lib/hiring/ui-actions";
import { vacancyFormDefaults } from "./helpers";
import {
  buildVacancyPayload,
  buildVacancyUpdatePayload,
  resolveHiringActionError,
  vacancyFormSchema,
  type VacancyFormValues,
} from "./schemas";
import type { HiringFormOptions, StageOption, TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_VALUE = "__none__";

function OptionalSelect({
  id,
  value,
  onChange,
  placeholder,
  options,
  invalid,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  options: Array<{ value: string; label: string }>;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value.trim() ? value : NONE_VALUE}
      onValueChange={(next) => onChange(next === NONE_VALUE ? "" : next)}
      disabled={disabled}
    >
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE_VALUE}>{placeholder}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function VacancyDialog({
  mode,
  vacancy,
  options,
  defaultPipeline,
}: {
  mode: "create" | "edit";
  vacancy?: VacancyView;
  options: HiringFormOptions;
  defaultPipeline: StageOption[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults = useMemo(
    () =>
      vacancyFormDefaults(vacancy ?? null, options.companies, defaultPipeline),
    [vacancy, options.companies, defaultPipeline],
  );
  const targetKey = JSON.stringify([
    mode,
    vacancy?.vacancyId,
    vacancy?.updatedAt,
  ]);
  const [formError, setFormError] = useTargetedMessage(targetKey);
  const form = useForm<VacancyFormValues>({
    resolver: zodResolver(vacancyFormSchema),
    defaultValues: defaults,
  });
  const stageFields = useFieldArray({
    control: form.control,
    name: "pipelineStages",
  });
  const criterionFields = useFieldArray({
    control: form.control,
    name: "scorecardCriteria",
  });
  useEffect(() => {
    form.reset(
      vacancyFormDefaults(vacancy ?? null, options.companies, defaultPipeline),
    );
    reset();
  }, [mode, vacancy, options.companies, defaultPipeline, form, reset]);
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const orgUnitId = useWatch({ control: form.control, name: "orgUnitId" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createVacancyAction, {
    onSuccess: () => {
      toast.success(t("messages.vacancyCreated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateVacancyAction, {
    onSuccess: () => {
      toast.success(t("messages.vacancyUpdated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  const companyScoped = (() => {
    if (mode === "edit" && vacancy) return vacancy.companyId;
    return companyId;
  })();
  const companyPositions = options.positions.filter(
    (position) => !position.companyId || position.companyId === companyScoped,
  );
  const positions = orgUnitId
    ? filterPositionsByOrgUnit(companyPositions, orgUnitId)
    : companyPositions;
  const orgUnits = options.orgUnits.filter(
    (unit) => unit.companyId === companyScoped,
  );
  function onSubmit(values: VacancyFormValues) {
    setFormError(null);
    if (mode === "edit" && vacancy) {
      const payload = buildVacancyUpdatePayload(values);
      updateHook.execute({
        vacancyId: vacancy.vacancyId,
        ...payload,
        client_request_id: keyFor(JSON.stringify(payload)),
      });
      return;
    }
    const payload = buildVacancyPayload(values);
    createHook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const title =
    mode === "create" ? t("vacancies.createTitle") : t("vacancies.editTitle");
  const description =
    mode === "create"
      ? t("vacancies.createDescription")
      : t("vacancies.editDescription");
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
            {t("vacancies.create")}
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
              <Field data-invalid={!!form.formState.errors.title}>
                <FieldLabel htmlFor={`vacancy-${mode}-title`}>
                  {t("vacancies.fields.title")}
                </FieldLabel>
                <Input
                  id={`vacancy-${mode}-title`}
                  aria-invalid={!!form.formState.errors.title}
                  {...form.register("title")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.title?.message)}
                </FieldError>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`vacancy-${mode}-company`}>
                    {t("vacancies.fields.company")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="companyId"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        disabled={mode === "edit"}
                        onValueChange={(value) => field.onChange(value)}
                      >
                        <SelectTrigger
                          id={`vacancy-${mode}-company`}
                          className="w-full"
                          aria-invalid={!!form.formState.errors.companyId}
                        >
                          <SelectValue
                            placeholder={t(
                              "vacancies.fields.companyPlaceholder",
                            )}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          {options.companies.map((company) => (
                            <SelectItem key={company.id} value={company.id}>
                              {company.code} — {company.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.companyId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.headcount}>
                  <FieldLabel htmlFor={`vacancy-${mode}-headcount`}>
                    {t("vacancies.fields.headcount")}
                  </FieldLabel>
                  <Input
                    id={`vacancy-${mode}-headcount`}
                    type="number"
                    min={1}
                    max={10000}
                    step={1}
                    aria-invalid={!!form.formState.errors.headcount}
                    {...form.register("headcount", { valueAsNumber: true })}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.headcount?.message)}
                  </FieldError>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field data-invalid={!!form.formState.errors.positionId}>
                  <FieldLabel htmlFor={`vacancy-${mode}-position`}>
                    {t("vacancies.fields.position")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="positionId"
                    render={({ field }) => (
                      <OptionalSelect
                        id={`vacancy-${mode}-position`}
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t("common.none")}
                        options={positions.map((position) => ({
                          value: position.id,
                          label: position.title,
                        }))}
                        invalid={!!form.formState.errors.positionId}
                      />
                    )}
                  />
                </Field>
                <Field data-invalid={!!form.formState.errors.orgUnitId}>
                  <FieldLabel htmlFor={`vacancy-${mode}-org-unit`}>
                    {t("vacancies.fields.orgUnit")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="orgUnitId"
                    render={({ field }) => (
                      <OptionalSelect
                        id={`vacancy-${mode}-org-unit`}
                        value={field.value}
                        onChange={(next) => {
                          field.onChange(next);
                          form.setValue("positionId", "", {
                            shouldValidate: true,
                          });
                        }}
                        placeholder={t("common.none")}
                        options={orgUnits.map((unit) => ({
                          value: unit.id,
                          label: unit.name,
                        }))}
                        invalid={!!form.formState.errors.orgUnitId}
                      />
                    )}
                  />
                </Field>
                <Field data-invalid={!!form.formState.errors.employmentTypeId}>
                  <FieldLabel htmlFor={`vacancy-${mode}-employment-type`}>
                    {t("vacancies.fields.employmentType")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="employmentTypeId"
                    render={({ field }) => (
                      <OptionalSelect
                        id={`vacancy-${mode}-employment-type`}
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={t("common.none")}
                        options={options.employmentTypes.map((type) => ({
                          value: type.id,
                          label: type.name,
                        }))}
                        invalid={!!form.formState.errors.employmentTypeId}
                      />
                    )}
                  />
                </Field>
              </div>
              <Field
                data-invalid={!!form.formState.errors.hiringManagerEmployeeId}
              >
                <FieldLabel htmlFor={`vacancy-${mode}-manager`}>
                  {t("vacancies.fields.hiringManager")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="hiringManagerEmployeeId"
                  render={({ field }) => (
                    <OptionalSelect
                      id={`vacancy-${mode}-manager`}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={t("common.none")}
                      options={options.employees.map((employee) => ({
                        value: employee.id,
                        label: employee.label,
                      }))}
                      invalid={!!form.formState.errors.hiringManagerEmployeeId}
                    />
                  )}
                />
              </Field>
              <Field data-invalid={!!form.formState.errors.description}>
                <FieldLabel htmlFor={`vacancy-${mode}-description`}>
                  {t("vacancies.fields.description")}
                </FieldLabel>
                <Textarea
                  id={`vacancy-${mode}-description`}
                  rows={5}
                  aria-invalid={!!form.formState.errors.description}
                  {...form.register("description")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.description?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.requirements}>
                <FieldLabel htmlFor={`vacancy-${mode}-requirements`}>
                  {t("vacancies.fields.requirements")}
                </FieldLabel>
                <Textarea
                  id={`vacancy-${mode}-requirements`}
                  rows={4}
                  aria-invalid={!!form.formState.errors.requirements}
                  {...form.register("requirements")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.requirements?.message)}
                </FieldError>
              </Field>
              <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {t("vacancies.fields.pipelineConfig")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("vacancies.fields.pipelineConfigHelp")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      stageFields.append({
                        key: "",
                        label: "",
                        allowSkip: false,
                        terminal: false,
                      })
                    }
                  >
                    <PlusIcon />
                    {t("common.add")}
                  </Button>
                </div>
                {stageFields.fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[1fr_1fr_auto_auto_auto] sm:items-end"
                  >
                    <Field
                      data-invalid={
                        !!form.formState.errors.pipelineStages?.[index]?.key
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-stage-${index}-key`}>
                        {t("vacancies.fields.stageKey")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-stage-${index}-key`}
                        {...form.register(`pipelineStages.${index}.key`)}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.pipelineStages?.[index]?.key
                            ?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field
                      data-invalid={
                        !!form.formState.errors.pipelineStages?.[index]?.label
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-stage-${index}-label`}>
                        {t("vacancies.fields.stageLabel")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-stage-${index}-label`}
                        {...form.register(`pipelineStages.${index}.label`)}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.pipelineStages?.[index]?.label
                            ?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor={`vacancy-stage-${index}-skip`}>
                        {t("vacancies.fields.allowSkip")}
                      </FieldLabel>
                      <Controller
                        control={form.control}
                        name={`pipelineStages.${index}.allowSkip`}
                        render={({ field: switchField }) => (
                          <Switch
                            id={`vacancy-stage-${index}-skip`}
                            checked={switchField.value}
                            onCheckedChange={switchField.onChange}
                          />
                        )}
                      />
                    </Field>
                    <Field orientation="horizontal">
                      <FieldLabel htmlFor={`vacancy-stage-${index}-terminal`}>
                        {t("vacancies.fields.terminal")}
                      </FieldLabel>
                      <Controller
                        control={form.control}
                        name={`pipelineStages.${index}.terminal`}
                        render={({ field: switchField }) => (
                          <Switch
                            id={`vacancy-stage-${index}-terminal`}
                            checked={switchField.value}
                            onCheckedChange={switchField.onChange}
                          />
                        )}
                      />
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("common.remove")}
                      disabled={stageFields.fields.length <= 1}
                      onClick={() => stageFields.remove(index)}
                    >
                      <Trash01Icon />
                    </Button>
                  </div>
                ))}
                <FieldError>
                  {fieldError(form.formState.errors.pipelineStages?.message)}
                </FieldError>
              </div>
              <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">
                      {t("vacancies.fields.scorecardConfig")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("vacancies.fields.scorecardConfigHelp")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      criterionFields.append({
                        key: "",
                        label: "",
                        weight: 0,
                        maxScore: 5,
                      })
                    }
                  >
                    <PlusIcon />
                    {t("common.add")}
                  </Button>
                </div>
                {criterionFields.fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[1fr_1fr_100px_100px_auto] sm:items-end"
                  >
                    <Field
                      data-invalid={
                        !!form.formState.errors.scorecardCriteria?.[index]?.key
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-criterion-${index}-key`}>
                        {t("vacancies.fields.criterionKey")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-criterion-${index}-key`}
                        {...form.register(`scorecardCriteria.${index}.key`)}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.scorecardCriteria?.[index]?.key
                            ?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field
                      data-invalid={
                        !!form.formState.errors.scorecardCriteria?.[index]
                          ?.label
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-criterion-${index}-label`}>
                        {t("vacancies.fields.criterionLabel")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-criterion-${index}-label`}
                        {...form.register(`scorecardCriteria.${index}.label`)}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.scorecardCriteria?.[index]
                            ?.label?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field
                      data-invalid={
                        !!form.formState.errors.scorecardCriteria?.[index]
                          ?.weight
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-criterion-${index}-weight`}>
                        {t("vacancies.fields.criterionWeight")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-criterion-${index}-weight`}
                        type="number"
                        min={0}
                        step={0.01}
                        {...form.register(`scorecardCriteria.${index}.weight`, {
                          valueAsNumber: true,
                        })}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.scorecardCriteria?.[index]
                            ?.weight?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field
                      data-invalid={
                        !!form.formState.errors.scorecardCriteria?.[index]
                          ?.maxScore
                      }
                    >
                      <FieldLabel htmlFor={`vacancy-criterion-${index}-max`}>
                        {t("vacancies.fields.criterionMaxScore")}
                      </FieldLabel>
                      <Input
                        id={`vacancy-criterion-${index}-max`}
                        type="number"
                        min={1}
                        step={1}
                        {...form.register(
                          `scorecardCriteria.${index}.maxScore`,
                          { valueAsNumber: true },
                        )}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.scorecardCriteria?.[index]
                            ?.maxScore?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("common.remove")}
                      onClick={() => criterionFields.remove(index)}
                    >
                      <Trash01Icon />
                    </Button>
                  </div>
                ))}
                <FieldError>
                  {fieldError(form.formState.errors.scorecardCriteria?.message)}
                </FieldError>
              </div>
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
              {mode === "create"
                ? t("vacancies.submitCreate")
                : t("vacancies.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
