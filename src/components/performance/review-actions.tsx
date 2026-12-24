"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChartBreakoutSquareIcon,
  RefreshCw01Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  aggregateReviewAction,
  calibrateReviewAction,
} from "@/lib/performance/ui-actions";
import { parseRequiredNumberInput, type TranslateFn } from "./helpers";
import {
  calibrateFormSchemaFor,
  resolvePerformanceActionError,
  type CalibrateFormValues,
} from "./schemas";
import type { ReviewView } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export function AggregateReviewButton({ review }: { review: ReviewView }) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const { keyFor, reset } = useClientRequestId();
  const hook = useAction(aggregateReviewAction, {
    onSuccess: () => {
      toast.success(t("messages.reviewAggregated"));
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      toast.error(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={hook.isPending}
      onClick={() =>
        hook.execute({
          reviewId: review.id,
          client_request_id: keyFor(`aggregate:${review.id}`),
        })
      }
    >
      {hook.isPending ? <Spinner /> : <RefreshCw01Icon />}
      {t("cycleDetail.aggregate")}
    </Button>
  );
}

export function CalibrateReviewDialog({
  review,
  ratingScale,
}: {
  review: ReviewView;
  ratingScale: number;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      review.id,
      review.calibratedRating,
      review.overallRating,
      review.calibrationNotes,
      ratingScale,
    ]),
  );
  const schema = useMemo(
    () => calibrateFormSchemaFor(ratingScale),
    [ratingScale],
  );
  const form = useForm<CalibrateFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      calibratedRating: review.calibratedRating ?? review.overallRating ?? 1,
      calibrationNotes: review.calibrationNotes ?? "",
    },
  });
  useEffect(() => {
    form.reset({
      calibratedRating: review.calibratedRating ?? review.overallRating ?? 1,
      calibrationNotes: review.calibrationNotes ?? "",
    });
    reset();
  }, [
    review.id,
    review.calibratedRating,
    review.overallRating,
    review.calibrationNotes,
    ratingScale,
    form,
    reset,
  ]);
  const hook = useAction(calibrateReviewAction, {
    onSuccess: () => {
      toast.success(t("messages.reviewCalibrated"));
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
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: CalibrateFormValues) {
    setFormError(null);
    const payload = {
      reviewId: review.id,
      calibratedRating: values.calibratedRating,
      ...(values.calibrationNotes.trim()
        ? { calibrationNotes: values.calibrationNotes }
        : {}),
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
          <ChartBreakoutSquareIcon />
          {t("cycleDetail.calibrate")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("cycleDetail.calibrateTitle")}</DialogTitle>
            <DialogDescription>
              {t("cycleDetail.calibrateDescription", {
                scale: ratingScale,
              })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.calibratedRating}>
                <FieldLabel htmlFor={`calibrated-rating-${review.id}`}>
                  {t("cycleDetail.calibratedRating")}
                </FieldLabel>
                <Input
                  id={`calibrated-rating-${review.id}`}
                  type="number"
                  min={1}
                  max={ratingScale}
                  step="any"
                  aria-invalid={!!form.formState.errors.calibratedRating}
                  {...form.register("calibratedRating", {
                    setValueAs: parseRequiredNumberInput,
                  })}
                />
                <FieldError>
                  {fieldError(form.formState.errors.calibratedRating?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.calibrationNotes}>
                <FieldLabel htmlFor={`calibration-notes-${review.id}`}>
                  {t("cycleDetail.calibrationNotes")}
                </FieldLabel>
                <Textarea
                  id={`calibration-notes-${review.id}`}
                  aria-invalid={!!form.formState.errors.calibrationNotes}
                  {...form.register("calibrationNotes")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.calibrationNotes?.message)}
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
              {t("cycleDetail.calibrateConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
