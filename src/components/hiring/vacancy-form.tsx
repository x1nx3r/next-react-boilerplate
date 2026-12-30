"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash01Icon } from "@x1nx3r/altics-react-icons";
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
import { filterPositionsByOrgUnit } from "@/lib/people/position-filter";
import {
  createVacancyAction,
  updateVacancyAction,
} from "@/lib/hiring/ui-actions";
import type { VacancyView } from "@/lib/hiring/vacancies";
import { vacancyFormDefaults } from "./helpers";
import {
  buildVacancyPayload,
  buildVacancyUpdatePayload,
  resolveHiringActionError,
  vacancyFormSchema,
  type VacancyFormValues,
} from "./schemas";
import type { HiringFormOptions, StageOption, TranslateFn } from "./types";
import { useClientRequestId } from "./use-client-request-id";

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
  onChange: (value: string) => void;
  placeholder: string;
  options: Array<{ value: string; label: string }>;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value || NONE_VALUE}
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

type SectionKey = "basics" | "assignment" | "pipeline" | "scorecard";

export function VacancyForm({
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
  const [activeSection, setActiveSection] = useState<SectionKey>("basics");
  const { keyFor, reset } = useClientRequestId();
  const defaults = useMemo(
    () =>
      vacancyFormDefaults(vacancy ?? null, options.companies, defaultPipeline),
    [vacancy, options.companies, defaultPipeline],
  );
  const [formError, setFormError] = useState<string | null>(null);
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
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const orgUnitId = useWatch({ control: form.control, name: "orgUnitId" });
  const titleValue = useWatch({ control: form.control, name: "title" });
  const positionId = useWatch({ control: form.control, name: "positionId" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createVacancyAction, {
    onSuccess: () => {
      toast.success(t("messages.vacancyCreated"));
      setFormError(null);
      reset();
      router.push("/hiring/vacancies" as Route);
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
      setFormError(null);
      reset();
      if (vacancy) {
        router.push(`/hiring/vacancies/${vacancy.vacancyId}` as Route);
      } else {
        router.push("/hiring/vacancies" as Route);
      }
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
  const companyScoped =
    mode === "edit" && vacancy ? vacancy.companyId : companyId;
  const companyPositions = options.positions.filter(
    (position) => !position.companyId || position.companyId === companyScoped,
  );
  const positions = orgUnitId
    ? filterPositionsByOrgUnit(companyPositions, orgUnitId)
    : companyPositions;
  const orgUnits = options.orgUnits.filter(
    (unit) => unit.companyId === companyScoped,
  );
  const selectedCompany = options.companies.find(
    (company) => company.id === companyId,
  );
  const selectedOrgUnit = orgUnits.find((unit) => unit.id === orgUnitId);
  const selectedPosition = positions.find(
    (position) => position.id === positionId,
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
  function onInvalid(errors: FieldErrors<VacancyFormValues>) {
    const has = (key: keyof VacancyFormValues) => Boolean(errors[key]);
    if (
      has("title") ||
      has("companyId") ||
      has("headcount") ||
      has("employmentTypeId") ||
      has("description") ||
      has("requirements")
    ) {
      setActiveSection("basics");
    } else if (
      has("positionId") ||
      has("orgUnitId") ||
      has("hiringManagerEmployeeId")
    ) {
      setActiveSection("assignment");
    } else if (has("pipelineStages")) {
      setActiveSection("pipeline");
    } else if (has("scorecardCriteria")) {
      setActiveSection("scorecard");
    }
  }
  const errorCount = (keys: readonly (keyof VacancyFormValues)[]) =>
    keys.filter((key) => Boolean(form.formState.errors[key])).length;
  const basicsSection = (
    <FormSection
      title={t("vacancies.fields.title")}
      description={t("vacancies.createDescription")}
    >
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
      <FormSectionGrid>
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
                    placeholder={t("vacancies.fields.companyPlaceholder")}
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
      </FormSectionGrid>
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
    </FormSection>
  );
  const assignmentSection = (
    <FormSection title={t("vacancies.fields.orgUnit")}>
      <FormSectionGrid>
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
                  form.setValue("positionId", "", { shouldValidate: true });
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
          <FieldError>
            {fieldError(form.formState.errors.orgUnitId?.message)}
          </FieldError>
        </Field>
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
          <FieldError>
            {fieldError(form.formState.errors.positionId?.message)}
          </FieldError>
        </Field>
      </FormSectionGrid>
      <Field data-invalid={!!form.formState.errors.hiringManagerEmployeeId}>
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
        <FieldError>
          {fieldError(form.formState.errors.hiringManagerEmployeeId?.message)}
        </FieldError>
      </Field>
    </FormSection>
  );
  const pipelineSection = (
    <FormSection
      title={t("vacancies.fields.pipelineConfig")}
      description={t("vacancies.fields.pipelineConfigHelp")}
      actions={
        <AddRowButton
          onClick={() =>
            stageFields.append({
              key: "",
              label: "",
              allowSkip: false,
              terminal: false,
            })
          }
        >
          {t("common.add")}
        </AddRowButton>
      }
    >
      {stageFields.fields.map((field, index) => (
        <RepeatableRowEditor
          key={field.id}
          index={index}
          title={`${t("vacancies.fields.stageKey")} ${index + 1}`}
          actions={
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
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-4">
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
                  form.formState.errors.pipelineStages?.[index]?.key?.message,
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
                  form.formState.errors.pipelineStages?.[index]?.label?.message,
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
          </div>
        </RepeatableRowEditor>
      ))}
      <FieldError>
        {fieldError(form.formState.errors.pipelineStages?.message)}
      </FieldError>
    </FormSection>
  );
  const scorecardSection = (
    <div className="flex flex-col gap-4">
      <FormSection
        title={t("vacancies.fields.scorecardConfig")}
        description={t("vacancies.fields.scorecardConfigHelp")}
        actions={
          <AddRowButton
            onClick={() =>
              criterionFields.append({
                key: "",
                label: "",
                weight: 0,
                maxScore: 5,
              })
            }
          >
            {t("common.add")}
          </AddRowButton>
        }
      >
        {criterionFields.fields.map((field, index) => (
          <RepeatableRowEditor
            key={field.id}
            index={index}
            title={`${t("vacancies.fields.criterionKey")} ${index + 1}`}
            actions={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("common.remove")}
                onClick={() => criterionFields.remove(index)}
              >
                <Trash01Icon />
              </Button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                  !!form.formState.errors.scorecardCriteria?.[index]?.label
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
                    form.formState.errors.scorecardCriteria?.[index]?.label
                      ?.message,
                  )}
                </FieldError>
              </Field>
              <Field
                data-invalid={
                  !!form.formState.errors.scorecardCriteria?.[index]?.weight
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
                    form.formState.errors.scorecardCriteria?.[index]?.weight
                      ?.message,
                  )}
                </FieldError>
              </Field>
              <Field
                data-invalid={
                  !!form.formState.errors.scorecardCriteria?.[index]?.maxScore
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
                  {...form.register(`scorecardCriteria.${index}.maxScore`, {
                    valueAsNumber: true,
                  })}
                />
                <FieldError>
                  {fieldError(
                    form.formState.errors.scorecardCriteria?.[index]?.maxScore
                      ?.message,
                  )}
                </FieldError>
              </Field>
            </div>
          </RepeatableRowEditor>
        ))}
        <FieldError>
          {fieldError(form.formState.errors.scorecardCriteria?.message)}
        </FieldError>
      </FormSection>
      {mode === "create" ? (
        <FormSection title={tAll("common.review")}>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">
                {t("vacancies.fields.title")}
              </dt>
              <dd>{titleValue || "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("vacancies.fields.company")}
              </dt>
              <dd>
                {selectedCompany
                  ? `${selectedCompany.code} — ${selectedCompany.name}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("vacancies.fields.orgUnit")}
              </dt>
              <dd>{selectedOrgUnit?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("vacancies.fields.position")}
              </dt>
              <dd>{selectedPosition?.title ?? "—"}</dd>
            </div>
          </dl>
        </FormSection>
      ) : null}
    </div>
  );
  const sections: Record<SectionKey, ReactNode> = {
    basics: basicsSection,
    assignment: assignmentSection,
    pipeline: pipelineSection,
    scorecard: scorecardSection,
  };
  const steps = [
    {
      value: "basics" as const,
      label: t("vacancies.sections.basics"),
      error: errorCount([
        "title",
        "companyId",
        "headcount",
        "employmentTypeId",
        "description",
        "requirements",
      ]),
    },
    {
      value: "assignment" as const,
      label: t("vacancies.sections.assignment"),
      error: errorCount(["positionId", "orgUnitId", "hiringManagerEmployeeId"]),
    },
    {
      value: "pipeline" as const,
      label: t("vacancies.sections.pipeline"),
      error: errorCount(["pipelineStages"]),
    },
    {
      value: "scorecard" as const,
      label: t("vacancies.sections.scorecard"),
      error: errorCount(["scorecardCriteria"]),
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
          value={activeSection}
          onValueChange={(value) => setActiveSection(value as SectionKey)}
        >
          {sections[activeSection]}
        </FormWizard>
      ) : (
        <FormTabs
          value={activeSection}
          onValueChange={(value) => setActiveSection(value as SectionKey)}
          items={steps.map((step) => ({
            ...step,
            content: sections[step.value],
          }))}
        />
      )}
      <FormPageActions className="-mx-4 border-t border-border sm:-mx-6">
        <Button asChild variant="outline" disabled={isPending}>
          <Link
            href={
              mode === "edit" && vacancy
                ? (`/hiring/vacancies/${vacancy.vacancyId}` as Route)
                : ("/hiring/vacancies" as Route)
            }
          >
            {tAll("common.cancel")}
          </Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? <Spinner /> : null}
          {mode === "create"
            ? t("vacancies.submitCreate")
            : t("vacancies.submitSave")}
        </Button>
      </FormPageActions>
    </form>
  );
}
