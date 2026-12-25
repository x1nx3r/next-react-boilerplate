"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArchiveIcon,
  CheckCircleIcon,
  Lock01Icon,
  PauseCircleIcon,
} from "@x1nx3r/altics-react-icons";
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
import type { VacancyView } from "@/lib/hiring/vacancies";
import {
  archiveVacancyAction,
  closeVacancyAction,
  holdVacancyAction,
  publishVacancyAction,
} from "@/lib/hiring/ui-actions";
import {
  CLOSE_VACANCY_MODES,
  closeVacancyFormSchema,
  resolveHiringActionError,
  type CloseVacancyFormValues,
} from "./schemas";
import type { TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

type TransitionAction = "publish" | "hold" | "archive";

function TransitionVacancyDialog({
  vacancy,
  action,
  triggerLabel,
  title,
  description,
  confirmLabel,
  successMessage,
  icon,
}: {
  vacancy: VacancyView;
  action: TransitionAction;
  triggerLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  successMessage: string;
  icon: React.ReactNode;
}) {
  const router = useRouter();
  const tAll = useTranslations() as unknown as TranslateFn;
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([vacancy.vacancyId, vacancy.status, action]),
  );
  useEffect(() => {
    reset();
  }, [vacancy.vacancyId, vacancy.status, action, reset]);
  const options = {
    onSuccess: () => {
      toast.success(successMessage);
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }: { error: { serverError?: string } }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  };
  const publishHook = useAction(publishVacancyAction, options);
  const holdHook = useAction(holdVacancyAction, options);
  const archiveHook = useAction(archiveVacancyAction, options);
  const hook =
    action === "publish"
      ? publishHook
      : action === "hold"
        ? holdHook
        : archiveHook;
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
          {icon}
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <FormAlert message={formError} />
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
              onClick={() =>
                hook.execute({
                  vacancyId: vacancy.vacancyId,
                  client_request_id: keyFor(
                    `${action}:${vacancy.vacancyId}:${vacancy.updatedAt}`,
                  ),
                })
              }
            >
              {hook.isPending ? <Spinner /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function PublishVacancyDialog({ vacancy }: { vacancy: VacancyView }) {
  const t = useTranslations("hiring") as unknown as TranslateFn;
  return (
    <TransitionVacancyDialog
      vacancy={vacancy}
      action="publish"
      triggerLabel={t("vacancies.actions.publish")}
      title={t("vacancies.publishTitle")}
      description={t("vacancies.publishDescription", {
        title: vacancy.title,
      })}
      confirmLabel={t("vacancies.publishConfirm")}
      successMessage={t("messages.vacancyPublished")}
      icon={<CheckCircleIcon />}
    />
  );
}

export function HoldVacancyDialog({ vacancy }: { vacancy: VacancyView }) {
  const t = useTranslations("hiring") as unknown as TranslateFn;
  return (
    <TransitionVacancyDialog
      vacancy={vacancy}
      action="hold"
      triggerLabel={t("vacancies.actions.hold")}
      title={t("vacancies.holdTitle")}
      description={t("vacancies.holdDescription", { title: vacancy.title })}
      confirmLabel={t("vacancies.holdConfirm")}
      successMessage={t("messages.vacancyHeld")}
      icon={<PauseCircleIcon />}
    />
  );
}

export function ArchiveVacancyDialog({ vacancy }: { vacancy: VacancyView }) {
  const t = useTranslations("hiring") as unknown as TranslateFn;
  return (
    <TransitionVacancyDialog
      vacancy={vacancy}
      action="archive"
      triggerLabel={t("vacancies.actions.archive")}
      title={t("vacancies.archiveTitle")}
      description={t("vacancies.archiveDescription", {
        title: vacancy.title,
      })}
      confirmLabel={t("vacancies.archiveConfirm")}
      successMessage={t("messages.vacancyArchived")}
      icon={<ArchiveIcon />}
    />
  );
}

export function CloseVacancyDialog({ vacancy }: { vacancy: VacancyView }) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([vacancy.vacancyId, vacancy.status]),
  );
  const form = useForm<CloseVacancyFormValues>({
    resolver: zodResolver(closeVacancyFormSchema),
    defaultValues: { reason: "", activeApplications: "HOLD" },
  });
  useEffect(() => {
    form.reset({ reason: "", activeApplications: "HOLD" });
    reset();
  }, [vacancy.vacancyId, vacancy.status, form, reset]);
  const hook = useAction(closeVacancyAction, {
    onSuccess: () => {
      toast.success(t("messages.vacancyClosed"));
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
  function onSubmit(values: CloseVacancyFormValues) {
    setFormError(null);
    const payload = {
      vacancyId: vacancy.vacancyId,
      reason: values.reason,
      activeApplications: values.activeApplications,
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const activeApplications = useWatch({
    control: form.control,
    name: "activeApplications",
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
          <Lock01Icon />
          {t("vacancies.actions.close")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("vacancies.closeTitle")}</DialogTitle>
            <DialogDescription>
              {t("vacancies.closeDescription", { title: vacancy.title })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="vacancy-close-reason">
                  {t("vacancies.fields.closeReason")}
                </FieldLabel>
                <Textarea
                  id="vacancy-close-reason"
                  rows={3}
                  aria-invalid={!!form.formState.errors.reason}
                  {...form.register("reason")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.activeApplications}>
                <FieldLabel htmlFor="vacancy-close-mode">
                  {t("vacancies.fields.activeApplications")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="activeApplications"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="vacancy-close-mode"
                        className="w-full"
                        aria-invalid={
                          !!form.formState.errors.activeApplications
                        }
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CLOSE_VACANCY_MODES.map((mode) => (
                          <SelectItem key={mode} value={mode}>
                            {t(`enums.closeMode.${mode}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <p className="text-xs text-muted-foreground">
                  {t(`vacancies.closeModeHelp.${activeApplications}`)}
                </p>
                <FieldError>
                  {fieldError(
                    form.formState.errors.activeApplications?.message,
                  )}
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
              {t("vacancies.closeConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
