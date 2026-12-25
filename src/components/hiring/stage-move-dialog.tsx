"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRightIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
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
import { moveApplicationStageAction } from "@/lib/hiring/ui-actions";
import { stageLabel } from "./helpers";
import {
  resolveHiringActionError,
  stageMoveFormSchemaFor,
  type StageMoveFormValues,
} from "./schemas";
import type { StageOption, TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export type StageMoveApplication = {
  applicationId: string;
  candidateName: string;
  currentStage: string;
  status: string;
};

export function StageMoveDialog({
  application,
  stages,
}: {
  application: StageMoveApplication;
  stages: StageOption[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const schema = useMemo(() => stageMoveFormSchemaFor(stages), [stages]);
  const currentIndex = stages.findIndex(
    (stage) =>
      stage.key.toUpperCase() === application.currentStage.toUpperCase(),
  );
  const targetOptions = [
    ...stages
      .filter((stage, index) => index > currentIndex)
      .map((stage) => ({ value: stage.key, label: stage.label })),
    { value: "REJECTED", label: t("enums.applicationStatus.REJECTED") },
    { value: "WITHDRAWN", label: t("enums.applicationStatus.WITHDRAWN") },
  ];
  const defaultTarget = targetOptions[0]?.value ?? "";
  const stageSignature = stages
    .map((stage) => `${stage.key}:${stage.terminal ? 1 : 0}`)
    .join(",");
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([application.applicationId, application.currentStage]),
  );
  const form = useForm<StageMoveFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      targetStage: defaultTarget,
      reason: "",
    },
  });
  useEffect(() => {
    form.reset({
      targetStage: defaultTarget,
      reason: "",
    });
    reset();
  }, [
    application.applicationId,
    application.currentStage,
    defaultTarget,
    stageSignature,
    form,
    reset,
  ]);
  const hook = useAction(moveApplicationStageAction, {
    onSuccess: () => {
      toast.success(t("messages.stageMoved"));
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
  function onSubmit(values: StageMoveFormValues) {
    setFormError(null);
    const payload = {
      applicationId: application.applicationId,
      targetStage: values.targetStage,
      reason: values.reason,
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const targetStage = useWatch({ control: form.control, name: "targetStage" });
  const targetTerminal = stages.find(
    (stage) => stage.key.toUpperCase() === targetStage.toUpperCase(),
  )?.terminal;
  const reasonRequired =
    targetStage === "REJECTED" ||
    targetStage === "WITHDRAWN" ||
    Boolean(targetTerminal);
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
          variant="ghost"
          size="sm"
          disabled={targetOptions.length === 0}
        >
          <ArrowRightIcon />
          {t("pipeline.move")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("pipeline.moveTitle")}</DialogTitle>
            <DialogDescription>
              {t("pipeline.moveDescription", {
                candidate: application.candidateName,
                stage: stageLabel(stages, application.currentStage),
              })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.targetStage}>
                <FieldLabel htmlFor="stage-move-target">
                  {t("pipeline.targetStage")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="targetStage"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="stage-move-target"
                        className="w-full"
                        aria-invalid={!!form.formState.errors.targetStage}
                      >
                        <SelectValue
                          placeholder={t("pipeline.targetPlaceholder")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {targetOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError>
                  {fieldError(form.formState.errors.targetStage?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="stage-move-reason">
                  {reasonRequired
                    ? t("pipeline.reasonRequired")
                    : tAll("common.optional")}
                </FieldLabel>
                <Textarea
                  id="stage-move-reason"
                  rows={3}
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
              disabled={hook.isPending}
              onClick={form.handleSubmit(onSubmit)}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("pipeline.moveConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
