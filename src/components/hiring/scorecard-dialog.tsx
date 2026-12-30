"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardCheckIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import {
  FormErrorSummary,
  type FormErrorSummaryItem,
} from "@/components/common/form-error-summary";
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
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { InterviewView } from "@/lib/hiring/interviews";
import type { ScorecardCriterionConfig } from "@/lib/hiring/state";
import { submitScorecardAction } from "@/lib/hiring/ui-actions";
import {
  buildScorecardPayload,
  resolveHiringActionError,
  SCORECARD_RECOMMENDATION_VALUES,
  scorecardFormSchemaFor,
  type ScorecardFormValues,
} from "./schemas";
import type { TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export function ScorecardDialog({
  interview,
  criteria,
}: {
  interview: InterviewView;
  criteria: ScorecardCriterionConfig[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const schema = useMemo(() => scorecardFormSchemaFor(criteria), [criteria]);
  const defaults = useMemo<ScorecardFormValues>(
    () => ({
      scores: criteria.map((criterion) => ({
        key: criterion.key,
        score: 0,
        comment: "",
      })),
      recommendation: "HOLD",
      notes: "",
    }),
    [criteria],
  );
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([interview.interviewId, criteria.map((c) => c.key)]),
  );
  const form = useForm<ScorecardFormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [interview.interviewId, defaults, form, reset]);
  const hook = useAction(submitScorecardAction, {
    onSuccess: () => {
      toast.success(t("messages.scorecardSubmitted"));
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
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: ScorecardFormValues) {
    setFormError(null);
    const payload = buildScorecardPayload(values);
    hook.execute({
      interviewId: interview.interviewId,
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const errorItems: FormErrorSummaryItem[] = [];
  criteria.forEach((criterion, index) => {
    const rowErrors = form.formState.errors.scores?.[index];
    if (rowErrors?.score) {
      errorItems.push({
        label: `${criterion.label} — ${t("interviews.fields.score")}`,
        targetId: `scorecard-${criterion.key}-score`,
      });
    }
  });
  if (form.formState.errors.recommendation) {
    errorItems.push({
      label: t("interviews.fields.recommendation"),
      targetId: "scorecard-recommendation",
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
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={criteria.length === 0}
        >
          <ClipboardCheckIcon />
          {t("interviews.scorecard")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("interviews.scorecardTitle")}</DialogTitle>
            <DialogDescription>
              {t("interviews.scorecardDescription", {
                candidate: interview.candidateName,
              })}
            </DialogDescription>
          </DialogHeader>
          {criteria.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("interviews.scorecardEmptyConfig")}
            </p>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup className="gap-4">
                <FormAlert message={formError} />
                {criteria.length > 3 && errorItems.length > 0 ? (
                  <FormErrorSummary
                    title={tAll("common.formErrors", {
                      count: errorItems.length,
                    })}
                    items={errorItems}
                  />
                ) : null}
                <FormSection title={t("interviews.sections.criteria")}>
                  {criteria.map((criterion, index) => (
                    <div
                      key={criterion.key}
                      className="flex flex-col gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium">{criterion.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {t("interviews.scorecardCriterionHint", {
                            weight: criterion.weight,
                            maxScore: criterion.maxScore,
                          })}
                        </p>
                      </div>
                      <input
                        type="hidden"
                        {...form.register(`scores.${index}.key`)}
                      />
                      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
                        <Field
                          data-invalid={
                            !!form.formState.errors.scores?.[index]?.score
                          }
                        >
                          <FieldLabel
                            htmlFor={`scorecard-${criterion.key}-score`}
                          >
                            {t("interviews.fields.score")}
                          </FieldLabel>
                          <Input
                            id={`scorecard-${criterion.key}-score`}
                            type="number"
                            min={0}
                            max={criterion.maxScore}
                            step="any"
                            aria-invalid={
                              !!form.formState.errors.scores?.[index]?.score
                            }
                            {...form.register(`scores.${index}.score`, {
                              valueAsNumber: true,
                            })}
                          />
                          <FieldError>
                            {fieldError(
                              form.formState.errors.scores?.[index]?.score
                                ?.message,
                            )}
                          </FieldError>
                        </Field>
                        <Field>
                          <FieldLabel
                            htmlFor={`scorecard-${criterion.key}-comment`}
                          >
                            {t("interviews.fields.comment")}
                          </FieldLabel>
                          <Textarea
                            id={`scorecard-${criterion.key}-comment`}
                            rows={2}
                            {...form.register(`scores.${index}.comment`)}
                          />
                        </Field>
                      </div>
                    </div>
                  ))}
                </FormSection>
                <FormSection title={t("interviews.sections.recommendation")}>
                  <Field data-invalid={!!form.formState.errors.recommendation}>
                    <FieldLabel htmlFor="scorecard-recommendation">
                      {t("interviews.fields.recommendation")}
                    </FieldLabel>
                    <Controller
                      control={form.control}
                      name="recommendation"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="scorecard-recommendation"
                            className="w-full"
                            aria-invalid={
                              !!form.formState.errors.recommendation
                            }
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SCORECARD_RECOMMENDATION_VALUES.map((value) => (
                              <SelectItem key={value} value={value}>
                                {t(`enums.recommendation.${value}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.recommendation?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="scorecard-notes">
                      {t("interviews.fields.notes")}
                    </FieldLabel>
                    <Textarea
                      id="scorecard-notes"
                      rows={3}
                      {...form.register("notes")}
                    />
                  </Field>
                </FormSection>
              </FieldGroup>
            </form>
          )}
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
              disabled={hook.isPending || criteria.length === 0}
              onClick={form.handleSubmit(onSubmit)}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("interviews.scorecardSubmit")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
