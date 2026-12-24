"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircleIcon, Lock01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import type { TranslateFn } from "./helpers";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  closeCycleAction,
  publishCycleAction,
} from "@/lib/performance/ui-actions";
import {
  closeCycleFormSchema,
  resolvePerformanceActionError,
  type CloseCycleFormValues,
} from "./schemas";
import type { OutstandingReview, PerformanceCycleView } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export function PublishCycleDialog({ cycle }: { cycle: PerformanceCycleView }) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(cycle.id);
  useEffect(() => {
    reset();
  }, [cycle.id, reset]);
  const publishHook = useAction(publishCycleAction, {
    onSuccess: () => {
      toast.success(t("messages.cyclePublished"));
      setOpen(false);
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
          <CheckCircleIcon />
          {t("cycles.publish")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("cycles.publishTitle")}</DialogTitle>
            <DialogDescription>
              {t("cycles.publishDescription", { name: cycle.name })}
            </DialogDescription>
          </DialogHeader>
          <FormAlert message={formError} />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={publishHook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={publishHook.isPending}
              onClick={() =>
                publishHook.execute({
                  cycleId: cycle.id,
                  client_request_id: keyFor(`publish:${cycle.id}`),
                })
              }
            >
              {publishHook.isPending ? <Spinner /> : null}
              {t("cycles.publishConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

function closeDefaults(outstanding: readonly OutstandingReview[]) {
  const waivers: CloseCycleFormValues["waivers"] = {};
  for (const review of outstanding) {
    waivers[review.id] = { waive: false, reason: "" };
  }
  return { waivers };
}

export function CloseCycleDialog({
  cycle,
  outstanding,
}: {
  cycle: PerformanceCycleView;
  outstanding: OutstandingReview[];
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults = useMemo(() => closeDefaults(outstanding), [outstanding]);
  const form = useForm<CloseCycleFormValues>({
    resolver: zodResolver(closeCycleFormSchema),
    defaultValues: defaults,
  });
  const outstandingKey = outstanding
    .map((review) => `${review.id}:${review.status}`)
    .join(",");
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([cycle.id, outstandingKey]),
  );
  useEffect(() => {
    form.reset(closeDefaults(outstanding));
    reset();
  }, [cycle.id, outstandingKey, outstanding, form, reset]);
  const closeHook = useAction(closeCycleAction, {
    onSuccess: () => {
      toast.success(t("messages.cycleClosed"));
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
  function onSubmit(values: CloseCycleFormValues) {
    setFormError(null);
    const waivers = outstanding
      .filter((review) => values.waivers[review.id]?.waive)
      .map((review) => {
        const reason = values.waivers[review.id]?.reason?.trim();
        return reason
          ? { reviewId: review.id, reason }
          : { reviewId: review.id };
      });
    const payload = { cycleId: cycle.id, waivers };
    closeHook.execute({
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
          <Lock01Icon />
          {t("cycles.close")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("cycles.closeTitle")}</DialogTitle>
            <DialogDescription>
              {t("cycles.closeDescription", { name: cycle.name })}
            </DialogDescription>
          </DialogHeader>
          <FormAlert message={formError} />
          {outstanding.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("cycles.noOutstanding")}
            </p>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup className="gap-4">
                <p className="text-sm text-muted-foreground">
                  {t("cycles.waiversDescription")}
                </p>
                {outstanding.map((review) => (
                  <Field
                    key={review.id}
                    data-invalid={
                      !!form.formState.errors.waivers?.[review.id]?.reason
                    }
                  >
                    <div className="flex items-center gap-2">
                      <Controller
                        control={form.control}
                        name={`waivers.${review.id}.waive`}
                        render={({ field }) => (
                          <Checkbox
                            id={`waiver-${review.id}`}
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        )}
                      />
                      <FieldLabel htmlFor={`waiver-${review.id}`}>
                        {t("cycles.waiverLabel", {
                          name: review.employeeLabel,
                          type: t(`enums.reviewType.${review.reviewType}`),
                        })}
                      </FieldLabel>
                    </div>
                    <Input
                      id={`waiver-reason-${review.id}`}
                      aria-label={t("cycles.waiverReason")}
                      placeholder={t("cycles.waiverReason")}
                      {...form.register(`waivers.${review.id}.reason`)}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.waivers?.[review.id]?.reason
                          ?.message,
                      )}
                    </FieldError>
                  </Field>
                ))}
              </FieldGroup>
            </form>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={closeHook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={closeHook.isPending}
            >
              {closeHook.isPending ? <Spinner /> : null}
              {t("cycles.closeConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
