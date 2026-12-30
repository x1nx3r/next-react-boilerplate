"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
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
import { Switch } from "@/components/ui/switch";
import {
  createCycleAction,
  updateCycleAction,
} from "@/lib/performance/ui-actions";
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  cycleFormDefaults,
  parseRequiredNumberInput,
  sumWeights,
  type TranslateFn,
} from "./helpers";
import {
  buildCycleActionPayload,
  buildCycleUpdateActionPayload,
  cycleFormSchema,
  FREQUENCY_VALUES,
  resolvePerformanceActionError,
  type CycleFormValues,
} from "./schemas";
import type { CompanyOption, PerformanceCycleView } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export function CycleDialog({
  mode,
  cycle,
  companies,
}: {
  mode: "create" | "edit";
  cycle?: PerformanceCycleView;
  companies: CompanyOption[];
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const errorKey = JSON.stringify([
    mode,
    cycle,
    companies.map((company) => company.id),
  ]);
  const [formError, setFormError] = useTargetedMessage(errorKey);
  const defaults = useMemo(
    () =>
      cycleFormDefaults(
        cycle ?? null,
        companies[0]?.id ?? "",
      ) as CycleFormValues,
    [cycle, companies],
  );
  const form = useForm<CycleFormValues>({
    resolver: zodResolver(cycleFormSchema),
    defaultValues: defaults,
  });
  const cycleId = cycle?.id ?? null;
  useEffect(() => {
    form.reset(
      cycleFormDefaults(
        cycle ?? null,
        companies[0]?.id ?? "",
      ) as CycleFormValues,
    );
    reset();
  }, [mode, cycleId, cycle, companies, form, reset]);
  const kpiWeight = useWatch({ control: form.control, name: "kpiWeight" });
  const competencyWeight = useWatch({
    control: form.control,
    name: "competencyWeight",
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const frequency = useWatch({ control: form.control, name: "frequency" });
  const total = sumWeights([kpiWeight, competencyWeight]);
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createCycleAction, {
    onSuccess: () => {
      toast.success(t("messages.cycleCreated"));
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
  const updateHook = useAction(updateCycleAction, {
    onSuccess: () => {
      toast.success(t("messages.cycleUpdated"));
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
  function onSubmit(values: CycleFormValues) {
    setFormError(null);
    if (mode === "edit" && cycle) {
      const updatePayload = buildCycleUpdateActionPayload(values);
      updateHook.execute({
        cycleId: cycle.id,
        ...updatePayload,
        client_request_id: keyFor(JSON.stringify(updatePayload)),
      });
      return;
    }
    const createPayload = buildCycleActionPayload(values);
    createHook.execute({
      ...createPayload,
      client_request_id: keyFor(JSON.stringify(createPayload)),
    });
  }
  const title =
    mode === "create" ? t("cycles.createTitle") : t("cycles.editTitle");
  const description =
    mode === "create"
      ? t("cycles.createDescription")
      : t("cycles.editDescription");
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
            {t("cycles.create")}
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
              <FormSection
                title={t("cycles.sections.schedule")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`cycle-${mode}-name`}>
                    {t("cycles.name")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`cycle-${mode}-company`}>
                    {t("cycles.company")}
                  </FieldLabel>
                  <Select
                    value={companyId ?? ""}
                    disabled={mode === "edit"}
                    onValueChange={(value) =>
                      form.setValue("companyId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger
                      id={`cycle-${mode}-company`}
                      className="w-full"
                      aria-invalid={!!form.formState.errors.companyId}
                    >
                      <SelectValue
                        placeholder={t("cycles.companyPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.code} — {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.companyId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.periodStart}>
                  <FieldLabel htmlFor={`cycle-${mode}-start`}>
                    {t("cycles.periodStart")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-start`}
                    type="date"
                    aria-invalid={!!form.formState.errors.periodStart}
                    {...form.register("periodStart")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.periodStart?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.periodEnd}>
                  <FieldLabel htmlFor={`cycle-${mode}-end`}>
                    {t("cycles.periodEnd")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-end`}
                    type="date"
                    aria-invalid={!!form.formState.errors.periodEnd}
                    {...form.register("periodEnd")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.periodEnd?.message)}
                  </FieldError>
                </Field>
                <Field
                  data-invalid={!!form.formState.errors.frequency}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor={`cycle-${mode}-frequency`}>
                    {t("cycles.frequency")}
                  </FieldLabel>
                  <Select
                    value={frequency ?? "ANNUAL"}
                    onValueChange={(value) =>
                      form.setValue(
                        "frequency",
                        value as CycleFormValues["frequency"],
                        {
                          shouldValidate: true,
                        },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`cycle-${mode}-frequency`}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCY_VALUES.map((value) => (
                        <SelectItem key={value} value={value}>
                          {t(`enums.frequency.${value}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.frequency?.message)}
                  </FieldError>
                </Field>
              </FormSection>
              <FormSection
                title={t("cycles.sections.scoring")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <Field data-invalid={!!form.formState.errors.ratingScale}>
                  <FieldLabel htmlFor={`cycle-${mode}-scale`}>
                    {t("cycles.ratingScale")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-scale`}
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    aria-invalid={!!form.formState.errors.ratingScale}
                    {...form.register("ratingScale", {
                      setValueAs: parseRequiredNumberInput,
                    })}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.ratingScale?.message)}
                  </FieldError>
                </Field>
                <div className="hidden sm:block" aria-hidden />
                <Field data-invalid={!!form.formState.errors.kpiWeight}>
                  <FieldLabel htmlFor={`cycle-${mode}-kpi`}>
                    {t("cycles.kpiWeight")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-kpi`}
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    aria-invalid={!!form.formState.errors.kpiWeight}
                    {...form.register("kpiWeight", {
                      setValueAs: parseRequiredNumberInput,
                    })}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.kpiWeight?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.competencyWeight}>
                  <FieldLabel htmlFor={`cycle-${mode}-competency`}>
                    {t("cycles.competencyWeight")}
                  </FieldLabel>
                  <Input
                    id={`cycle-${mode}-competency`}
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    aria-invalid={!!form.formState.errors.competencyWeight}
                    {...form.register("competencyWeight", {
                      setValueAs: parseRequiredNumberInput,
                    })}
                  />
                  <FieldError>
                    {fieldError(
                      form.formState.errors.competencyWeight?.message,
                    )}
                  </FieldError>
                </Field>
                <p
                  aria-live="polite"
                  className={
                    total === 100
                      ? "text-sm text-muted-foreground sm:col-span-2"
                      : "text-sm font-medium text-destructive sm:col-span-2"
                  }
                >
                  {t("cycles.weightTotal", { total })}
                </p>
                <Field orientation="horizontal" className="sm:col-span-2">
                  <FieldLabel htmlFor={`cycle-${mode}-360`}>
                    {t("cycles.enable360")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="enable360"
                    render={({ field }) => (
                      <Switch
                        id={`cycle-${mode}-360`}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </Field>
                <Field orientation="horizontal" className="sm:col-span-2">
                  <FieldLabel htmlFor={`cycle-${mode}-calibration`}>
                    {t("cycles.enableCalibration")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="enableCalibration"
                    render={({ field }) => (
                      <Switch
                        id={`cycle-${mode}-calibration`}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </Field>
              </FormSection>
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
                ? t("cycles.submitCreate")
                : t("cycles.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
