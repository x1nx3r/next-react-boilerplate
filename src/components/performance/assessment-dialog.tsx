"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  submitManagerAssessmentAction,
  submitPeerAssessmentAction,
  submitSelfAssessmentAction,
} from "@/lib/performance/ui-actions";
import { parseRequiredNumberInput, type TranslateFn } from "./helpers";
import {
  assessmentFormSchemaFor,
  resolvePerformanceActionError,
  type AssessmentFormValues,
} from "./schemas";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export type AssessmentCriterion = {
  id: string;
  title: string;
  weight: number | null;
  unit?: string | null;
};

export function AssessmentDialog({
  reviewType,
  cycleId,
  employeeId,
  employeeLabel,
  ratingScale,
  criteria,
  existingScores,
  existingComments,
  triggerLabel,
}: {
  reviewType: "SELF" | "MANAGER" | "PEER";
  cycleId: string;
  employeeId?: string;
  employeeLabel?: string;
  ratingScale: number;
  criteria: AssessmentCriterion[];
  existingScores?: Array<{ criterionId: string; score: number }>;
  existingComments?: string | null;
  triggerLabel: string;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const criteriaKey = criteria.map((criterion) => criterion.id).join(",");
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      cycleId,
      employeeId,
      reviewType,
      ratingScale,
      criteriaKey,
      existingScores,
      existingComments,
    ]),
  );
  const schema = useMemo(
    () => assessmentFormSchemaFor(ratingScale, criteria.length),
    [ratingScale, criteria.length],
  );
  const defaults = useMemo(
    () => ({
      scores: criteria.map((criterion) => ({
        criterionId: criterion.id,
        score:
          existingScores?.find((score) => score.criterionId === criterion.id)
            ?.score ?? 1,
      })),
      comments: existingComments ?? "",
    }),
    [criteria, existingScores, existingComments],
  );
  const form = useForm<AssessmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset({
      scores: criteria.map((criterion) => ({
        criterionId: criterion.id,
        score:
          existingScores?.find((score) => score.criterionId === criterion.id)
            ?.score ?? 1,
      })),
      comments: existingComments ?? "",
    });
    reset();
  }, [
    cycleId,
    employeeId,
    reviewType,
    ratingScale,
    criteriaKey,
    criteria,
    existingScores,
    existingComments,
    form,
    reset,
  ]);
  const selfHook = useAction(submitSelfAssessmentAction, {
    onSuccess: () => {
      toast.success(t("messages.assessmentSubmitted"));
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
  const managerHook = useAction(submitManagerAssessmentAction, {
    onSuccess: () => {
      toast.success(t("messages.assessmentSubmitted"));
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
  const peerHook = useAction(submitPeerAssessmentAction, {
    onSuccess: () => {
      toast.success(t("messages.assessmentSubmitted"));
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
  const activeHook =
    reviewType === "SELF"
      ? selfHook
      : reviewType === "MANAGER"
        ? managerHook
        : peerHook;
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: AssessmentFormValues) {
    setFormError(null);
    const scores = values.scores.map((entry, index) => {
      const criterion = criteria[index];
      return {
        criterionId: entry.criterionId,
        score: entry.score,
        ...(typeof criterion?.weight === "number"
          ? { weight: criterion.weight }
          : {}),
        category: "KPI" as const,
      };
    });
    const payload = {
      cycleId,
      ...(employeeId ? { employeeId } : {}),
      scores,
      ...(values.comments.trim() ? { comments: values.comments } : {}),
    };
    activeHook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const hasWeights = criteria.some(
    (criterion) => typeof criterion.weight === "number",
  );
  const weightTotal = criteria.reduce(
    (sum, criterion) =>
      sum + (typeof criterion.weight === "number" ? criterion.weight : 0),
    0,
  );
  const title = t(`assessment.${reviewType.toLowerCase()}Title`);
  const description = employeeLabel
    ? t(`assessment.${reviewType.toLowerCase()}Description`, {
        name: employeeLabel,
      })
    : t(`assessment.${reviewType.toLowerCase()}DescriptionSelf`);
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
          <Edit01Icon />
          {triggerLabel}
        </Button>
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
              <FormSection title={t("assessment.sections.scores")}>
                <div className="flex flex-col gap-3">
                  {criteria.map((criterion, index) => (
                    <Field
                      key={criterion.id}
                      data-invalid={
                        !!form.formState.errors.scores?.[index]?.score
                      }
                      className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_160px] sm:items-start"
                    >
                      <div className="flex flex-col gap-1">
                        <FieldLabel
                          htmlFor={`assessment-${reviewType}-${index}`}
                        >
                          {criterion.title}
                        </FieldLabel>
                        <p className="text-xs text-muted-foreground">
                          {typeof criterion.weight === "number"
                            ? `${t("goals.weight")}: ${criterion.weight}%`
                            : "—"}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1">
                        <input
                          type="hidden"
                          {...form.register(`scores.${index}.criterionId`)}
                        />
                        <Input
                          id={`assessment-${reviewType}-${index}`}
                          type="number"
                          min={1}
                          max={ratingScale}
                          step={1}
                          aria-invalid={
                            !!form.formState.errors.scores?.[index]?.score
                          }
                          {...form.register(`scores.${index}.score`, {
                            setValueAs: parseRequiredNumberInput,
                          })}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t("assessment.ratingHint", { max: ratingScale })}
                        </p>
                        <FieldError>
                          {fieldError(
                            form.formState.errors.scores?.[index]?.score
                              ?.message,
                          )}
                        </FieldError>
                      </div>
                    </Field>
                  ))}
                  {hasWeights ? (
                    <p className="text-sm text-muted-foreground">
                      {t("cycles.weightTotal", { total: weightTotal })}
                    </p>
                  ) : null}
                </div>
              </FormSection>
              <Field data-invalid={!!form.formState.errors.comments}>
                <FieldLabel htmlFor={`assessment-${reviewType}-comments`}>
                  {t("assessment.comments")}
                </FieldLabel>
                <Textarea
                  id={`assessment-${reviewType}-comments`}
                  aria-invalid={!!form.formState.errors.comments}
                  {...form.register("comments")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.comments?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={activeHook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={activeHook.isPending}
            >
              {activeHook.isPending ? <Spinner /> : null}
              {t("assessment.submit")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
