"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Edit01Icon,
  PlusIcon,
  RefreshCw01Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { PerformanceEmployeePicker } from "./employee-picker";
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
  FieldDescription,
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
  computeGapsAction,
  upsertCompetencyAction,
  upsertFrameworkAction,
  upsertMappingAction,
} from "@/lib/performance/ui-actions";
import { parseOptionalIntegerInput, type TranslateFn } from "./helpers";
import {
  competencyFormSchema,
  computeGapsFormSchema,
  frameworkFormSchema,
  mappingFormSchema,
  parseCompetencyLevelsJson,
  resolvePerformanceActionError,
  type CompetencyFormValues,
  type ComputeGapsFormValues,
  type FrameworkFormValues,
  type MappingFormValues,
} from "./schemas";
import type {
  CompetencyView,
  EmployeeOption,
  FrameworkView,
  PerformanceCycleView,
  PositionOption,
} from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_OPTION = "__none__";

export function FrameworkDialog({
  mode,
  framework,
}: {
  mode: "create" | "edit";
  framework?: FrameworkView;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([mode, framework?.id, framework?.name, framework?.status]),
  );
  const defaults = useMemo<FrameworkFormValues>(
    () =>
      framework
        ? {
            name: framework.name,
            status: framework.status,
            cloneShine: false,
          }
        : { name: "", status: "ACTIVE", cloneShine: false },
    [framework],
  );
  const form = useForm<FrameworkFormValues>({
    resolver: zodResolver(frameworkFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [mode, framework?.id, defaults, form, reset]);
  const status = useWatch({ control: form.control, name: "status" });
  const cloneShine = useWatch({ control: form.control, name: "cloneShine" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(upsertFrameworkAction, {
    onSuccess: () => {
      toast.success(t("messages.frameworkSaved"));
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
  function onSubmit(values: FrameworkFormValues) {
    setFormError(null);
    const name = values.name.trim();
    const payload = {
      ...(mode === "edit" && framework ? { id: framework.id } : {}),
      status: values.status,
      ...(mode === "create" ? { cloneShine: values.cloneShine } : {}),
      ...(name.length > 0 ? { name } : {}),
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const title =
    mode === "create" ? t("frameworks.createTitle") : t("frameworks.editTitle");
  const description =
    mode === "create"
      ? t("frameworks.createDescription")
      : t("frameworks.editDescription");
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
            {t("frameworks.create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`framework-${mode}-name`}>
                    {t("frameworks.name")}
                  </FieldLabel>
                  <Input
                    id={`framework-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.status}>
                  <FieldLabel htmlFor={`framework-${mode}-status`}>
                    {t("frameworks.status")}
                  </FieldLabel>
                  <Select
                    value={status ?? "ACTIVE"}
                    onValueChange={(value) =>
                      form.setValue("status", value, { shouldValidate: true })
                    }
                  >
                    <SelectTrigger
                      id={`framework-${mode}-status`}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["ACTIVE", "INACTIVE", "ARCHIVED"] as const).map(
                        (value) => (
                          <SelectItem key={value} value={value}>
                            {t(`enums.frameworkStatus.${value}`)}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.status?.message)}
                  </FieldError>
                </Field>
                {mode === "create" ? (
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="framework-clone-shine">
                      {t("frameworks.cloneShine")}
                    </FieldLabel>
                    <Controller
                      control={form.control}
                      name="cloneShine"
                      render={({ field }) => (
                        <Switch
                          id="framework-clone-shine"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      )}
                    />
                    <p className="w-full text-xs text-muted-foreground">
                      {cloneShine
                        ? t("frameworks.cloneShineHint")
                        : t("frameworks.cloneShineOff")}
                    </p>
                  </Field>
                ) : null}
              </FormSection>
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
              {mode === "create"
                ? t("frameworks.submitCreate")
                : t("frameworks.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function CompetencyDialog({
  mode,
  competency,
  frameworks,
  defaultFrameworkId,
}: {
  mode: "create" | "edit";
  competency?: CompetencyView;
  frameworks: FrameworkView[];
  defaultFrameworkId?: string;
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
      competency?.id,
      defaultFrameworkId,
      frameworks.map((framework) => framework.id),
    ]),
  );
  const defaults = useMemo<CompetencyFormValues>(
    () => ({
      frameworkId:
        competency?.frameworkId ??
        defaultFrameworkId ??
        frameworks[0]?.id ??
        "",
      code: competency?.code ?? "",
      name: competency?.name ?? "",
      category: competency?.category ?? "",
      description: competency?.description ?? "",
      levelsJson:
        competency?.levels === null || competency?.levels === undefined
          ? ""
          : JSON.stringify(competency.levels, null, 2),
    }),
    [competency, defaultFrameworkId, frameworks],
  );
  const form = useForm<CompetencyFormValues>({
    resolver: zodResolver(competencyFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [mode, competency?.id, defaults, form, reset]);
  const frameworkId = useWatch({ control: form.control, name: "frameworkId" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(upsertCompetencyAction, {
    onSuccess: () => {
      toast.success(t("messages.competencySaved"));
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
  function onSubmit(values: CompetencyFormValues) {
    setFormError(null);
    const levels = parseCompetencyLevelsJson(values.levelsJson);
    const payload = {
      ...(competency ? { id: competency.id } : {}),
      frameworkId: values.frameworkId,
      code: values.code,
      name: values.name,
      ...(values.category.trim() ? { category: values.category } : {}),
      ...(values.description.trim() ? { description: values.description } : {}),
      ...(values.levelsJson.trim() !== "" ? { levels } : {}),
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const title =
    mode === "create"
      ? t("competencies.createTitle")
      : t("competencies.editTitle");
  const description =
    mode === "create"
      ? t("competencies.createDescription")
      : t("competencies.editDescription");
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
          <Button type="button" variant="outline" size="sm">
            <PlusIcon />
            {t("competencies.create")}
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
              <FormSection title={t("competencies.sections.identity")}>
                <Field data-invalid={!!form.formState.errors.frameworkId}>
                  <FieldLabel htmlFor={`competency-${mode}-framework`}>
                    {t("competencies.framework")}
                  </FieldLabel>
                  <Select
                    value={frameworkId ?? ""}
                    disabled={mode === "edit"}
                    onValueChange={(value) =>
                      form.setValue("frameworkId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger
                      id={`competency-${mode}-framework`}
                      className="w-full"
                      aria-invalid={!!form.formState.errors.frameworkId}
                    >
                      <SelectValue
                        placeholder={t("competencies.frameworkPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {frameworks.map((framework) => (
                        <SelectItem key={framework.id} value={framework.id}>
                          {framework.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.frameworkId?.message)}
                  </FieldError>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.code}>
                    <FieldLabel htmlFor={`competency-${mode}-code`}>
                      {t("competencies.code")}
                    </FieldLabel>
                    <Input
                      id={`competency-${mode}-code`}
                      aria-invalid={!!form.formState.errors.code}
                      {...form.register("code")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.code?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.category}>
                    <FieldLabel htmlFor={`competency-${mode}-category`}>
                      {t("competencies.category")}
                    </FieldLabel>
                    <Input
                      id={`competency-${mode}-category`}
                      aria-invalid={!!form.formState.errors.category}
                      {...form.register("category")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.category?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`competency-${mode}-name`}>
                    {t("competencies.name")}
                  </FieldLabel>
                  <Input
                    id={`competency-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
              </FormSection>
              <FormSection title={t("competencies.sections.definition")}>
                <Field data-invalid={!!form.formState.errors.description}>
                  <FieldLabel htmlFor={`competency-${mode}-description`}>
                    {t("competencies.description")}
                  </FieldLabel>
                  <Textarea
                    id={`competency-${mode}-description`}
                    aria-invalid={!!form.formState.errors.description}
                    {...form.register("description")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.description?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.levelsJson}>
                  <FieldLabel htmlFor={`competency-${mode}-levels`}>
                    {t("competencies.levelsJson")}
                  </FieldLabel>
                  <Textarea
                    id={`competency-${mode}-levels`}
                    className="font-mono text-xs"
                    placeholder={t("competencies.levelsPlaceholder")}
                    aria-invalid={!!form.formState.errors.levelsJson}
                    {...form.register("levelsJson")}
                  />
                  <FieldDescription>
                    {t("competencies.levelsHint")}
                  </FieldDescription>
                  <FieldError>
                    {fieldError(form.formState.errors.levelsJson?.message)}
                  </FieldError>
                </Field>
              </FormSection>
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
              disabled={hook.isPending || frameworks.length === 0}
            >
              {hook.isPending ? <Spinner /> : null}
              {mode === "create"
                ? t("competencies.submitCreate")
                : t("competencies.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function MappingDialog({
  positions,
  frameworks,
}: {
  positions: PositionOption[];
  frameworks: FrameworkView[];
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      positions.map((position) => position.id),
      frameworks.map((framework) => framework.id),
    ]),
  );
  const defaults = useMemo<MappingFormValues>(
    () => ({
      positionId: positions[0]?.id ?? "",
      frameworkId: frameworks[0]?.id ?? "",
      competencyId: frameworks[0]?.competencies[0]?.id ?? "",
      expectedLevel: null,
      required: true,
    }),
    [positions, frameworks],
  );
  const form = useForm<MappingFormValues>({
    resolver: zodResolver(mappingFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [positions, frameworks, defaults, form, reset]);
  const positionId = useWatch({ control: form.control, name: "positionId" });
  const selectedFrameworkId = useWatch({
    control: form.control,
    name: "frameworkId",
  });
  const competencyId = useWatch({
    control: form.control,
    name: "competencyId",
  });
  const required = useWatch({ control: form.control, name: "required" });
  const selectedFramework =
    frameworks.find((framework) => framework.id === selectedFrameworkId) ??
    null;
  const competencies = selectedFramework?.competencies ?? [];
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(upsertMappingAction, {
    onSuccess: () => {
      toast.success(t("messages.mappingSaved"));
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
  function onSubmit(values: MappingFormValues) {
    setFormError(null);
    const payload = {
      positionId: values.positionId,
      frameworkId: values.frameworkId,
      competencyId: values.competencyId,
      expectedLevel: values.expectedLevel,
      required: values.required,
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
        <Button type="button" size="sm">
          <PlusIcon />
          {t("mappings.create")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("mappings.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("mappings.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("mappings.sections.mapping")}>
                <Field data-invalid={!!form.formState.errors.positionId}>
                  <FieldLabel htmlFor="mapping-position">
                    {t("mappings.position")}
                  </FieldLabel>
                  <Select
                    value={positionId ?? ""}
                    onValueChange={(value) =>
                      form.setValue("positionId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger id="mapping-position" className="w-full">
                      <SelectValue
                        placeholder={t("mappings.positionPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {positions.map((position) => (
                        <SelectItem key={position.id} value={position.id}>
                          {position.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.positionId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.frameworkId}>
                  <FieldLabel htmlFor="mapping-framework">
                    {t("mappings.framework")}
                  </FieldLabel>
                  <Select
                    value={selectedFrameworkId ?? ""}
                    onValueChange={(value) => {
                      form.setValue("frameworkId", value, {
                        shouldValidate: true,
                      });
                      const first = frameworks.find(
                        (framework) => framework.id === value,
                      )?.competencies[0]?.id;
                      form.setValue("competencyId", first ?? "", {
                        shouldValidate: true,
                      });
                    }}
                  >
                    <SelectTrigger id="mapping-framework" className="w-full">
                      <SelectValue
                        placeholder={t("mappings.frameworkPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {frameworks.map((framework) => (
                        <SelectItem key={framework.id} value={framework.id}>
                          {framework.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedFramework ? (
                    <p className="text-xs text-muted-foreground">
                      {t("mappings.frameworkContext", {
                        name: selectedFramework.name,
                        count: selectedFramework.competencies.length,
                      })}
                    </p>
                  ) : null}
                  <FieldError>
                    {fieldError(form.formState.errors.frameworkId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.competencyId}>
                  <FieldLabel htmlFor="mapping-competency">
                    {t("mappings.competency")}
                  </FieldLabel>
                  <Select
                    value={competencyId ?? ""}
                    onValueChange={(value) =>
                      form.setValue("competencyId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger id="mapping-competency" className="w-full">
                      <SelectValue
                        placeholder={t("mappings.competencyPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {competencies.map((competency) => (
                        <SelectItem key={competency.id} value={competency.id}>
                          {competency.code} — {competency.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.competencyId?.message)}
                  </FieldError>
                </Field>
              </FormSection>
              <FormSection title={t("mappings.sections.requirement")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.expectedLevel}>
                    <FieldLabel htmlFor="mapping-expected">
                      {t("mappings.expectedLevel")}
                    </FieldLabel>
                    <Input
                      id="mapping-expected"
                      type="number"
                      min={1}
                      step={1}
                      aria-invalid={!!form.formState.errors.expectedLevel}
                      {...form.register("expectedLevel", {
                        setValueAs: parseOptionalIntegerInput,
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.expectedLevel?.message)}
                    </FieldError>
                  </Field>
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="mapping-required">
                      {t("mappings.required")}
                    </FieldLabel>
                    <Controller
                      control={form.control}
                      name="required"
                      render={({ field }) => (
                        <Switch
                          id="mapping-required"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      )}
                    />
                  </Field>
                </div>
                {required ? null : (
                  <p className="text-xs text-muted-foreground">
                    {t("mappings.optionalHint")}
                  </p>
                )}
              </FormSection>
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
              disabled={
                hook.isPending ||
                positions.length === 0 ||
                frameworks.length === 0
              }
            >
              {hook.isPending ? <Spinner /> : null}
              {t("mappings.createConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function ComputeGapsDialog({
  cycles,
  employees,
  positions,
}: {
  cycles: PerformanceCycleView[];
  employees: EmployeeOption[];
  positions: PositionOption[];
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      cycles.map((cycle) => cycle.id),
      employees.map((employee) => employee.id),
      positions.map((position) => position.id),
    ]),
  );
  const form = useForm<ComputeGapsFormValues>({
    resolver: zodResolver(computeGapsFormSchema),
    defaultValues: { cycleId: "", employeeId: "", positionId: "" },
  });
  useEffect(() => {
    form.reset({ cycleId: "", employeeId: "", positionId: "" });
    reset();
  }, [cycles, employees, positions, form, reset]);
  const cycleId = useWatch({ control: form.control, name: "cycleId" });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const positionId = useWatch({ control: form.control, name: "positionId" });
  const hook = useAction(computeGapsAction, {
    onSuccess: () => {
      toast.success(t("messages.gapsComputed"));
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
  function onSubmit(values: ComputeGapsFormValues) {
    setFormError(null);
    const payload = {
      ...(values.cycleId ? { cycleId: values.cycleId } : {}),
      ...(values.employeeId ? { employeeId: values.employeeId } : {}),
      ...(values.positionId ? { positionId: values.positionId } : {}),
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
        <Button type="button" size="sm">
          <RefreshCw01Icon />
          {t("gaps.compute")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("gaps.computeTitle")}</DialogTitle>
            <DialogDescription>
              {t("gaps.computeDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection>
                <Field>
                  <FieldLabel htmlFor="gaps-cycle">
                    {t("gaps.cycle")}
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
                    <SelectTrigger id="gaps-cycle" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_OPTION}>
                        {t("gaps.anyCycle")}
                      </SelectItem>
                      {cycles.map((cycle) => (
                        <SelectItem key={cycle.id} value={cycle.id}>
                          {cycle.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="gaps-employee">
                    {t("gaps.employee")}
                  </FieldLabel>
                  <PerformanceEmployeePicker
                    id="gaps-employee"
                    options={[
                      { id: NONE_OPTION, label: t("gaps.anyEmployee") },
                      ...employees,
                    ]}
                    value={employeeId || NONE_OPTION}
                    onValueChange={(value) =>
                      form.setValue(
                        "employeeId",
                        value === NONE_OPTION ? "" : value,
                      )
                    }
                    placeholder={t("gaps.anyEmployee")}
                    searchPlaceholder={tAll("common.search")}
                    emptyLabel={tAll("common.noResults")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="gaps-position">
                    {t("gaps.position")}
                  </FieldLabel>
                  <Select
                    value={positionId || NONE_OPTION}
                    onValueChange={(value) =>
                      form.setValue(
                        "positionId",
                        value === NONE_OPTION ? "" : value,
                      )
                    }
                  >
                    <SelectTrigger id="gaps-position" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_OPTION}>
                        {t("gaps.anyPosition")}
                      </SelectItem>
                      {positions.map((position) => (
                        <SelectItem key={position.id} value={position.id}>
                          {position.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </FormSection>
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
              {t("gaps.computeConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
