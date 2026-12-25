"use client";
import { useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon, Trash01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  createSavedViewAction,
  deleteSavedViewAction,
  updateSavedViewAction,
} from "@/lib/reporting/ui-actions";
import {
  resolveReportingActionError,
  type ReportFilterValues,
} from "./helpers";
import { savedViewFormSchemaFor, type SavedViewFormValues } from "./schemas";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";
type SavedViewTarget = {
  id: string;
  name: string;
  visibility: "PRIVATE" | "SHARED";
  updatedAt?: string | null;
};
export function SavedViewDialog({
  mode,
  reportKey,
  target,
  filters,
  canShare,
}: {
  mode: "create" | "edit";
  reportKey: string;
  target?: SavedViewTarget;
  filters?: ReportFilterValues;
  canShare: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("reports");
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const filtersKey = JSON.stringify(filters ?? {});
  const defaultVisibility: "PRIVATE" | "SHARED" =
    mode === "edit" && target?.visibility === "SHARED" && canShare
      ? "SHARED"
      : "PRIVATE";
  const targetKey = JSON.stringify([
    mode,
    reportKey,
    target?.id,
    target?.updatedAt,
    canShare,
    filtersKey,
  ]);
  const [formError, setFormError] = useTargetedMessage(targetKey);
  const schema = useMemo(() => savedViewFormSchemaFor(canShare), [canShare]);
  const form = useForm<SavedViewFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: mode === "edit" ? (target?.name ?? "") : "",
      visibility: defaultVisibility,
    },
  });
  useEffect(() => {
    form.reset({
      name: mode === "edit" ? (target?.name ?? "") : "",
      visibility:
        mode === "edit" && target?.visibility === "SHARED" && canShare
          ? "SHARED"
          : "PRIVATE",
    });
    reset();
  }, [
    mode,
    reportKey,
    target?.id,
    target?.updatedAt,
    target?.name,
    target?.visibility,
    canShare,
    filtersKey,
    form,
    reset,
  ]);
  const createHook = useAction(createSavedViewAction, {
    onSuccess: () => {
      toast.success(t("views.messages.created"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveReportingActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateSavedViewAction, {
    onSuccess: () => {
      toast.success(t("views.messages.updated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveReportingActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: SavedViewFormValues) {
    setFormError(null);
    const name = values.name.trim();
    if (mode === "create") {
      const payload = {
        reportKey,
        name,
        visibility: values.visibility,
        filters: filters ?? {},
      };
      createHook.execute({
        ...payload,
        client_request_id: keyFor(JSON.stringify(payload)),
      });
      return;
    }
    if (!target) return;
    const payload = {
      reportKey,
      viewId: target.id,
      name,
      visibility: values.visibility,
    };
    updateHook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  const nameError = fieldError(form.formState.errors.name?.message);
  const visibilityError = fieldError(form.formState.errors.visibility?.message);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" variant="outline">
            <PlusIcon aria-hidden="true" />
            {t("views.create")}
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm">
            <Edit01Icon aria-hidden="true" />
            {t("views.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogErrorBoundary
          fallbackMessage={(tAll as unknown as (key: string) => string)(
            "errors.unexpected",
          )}
        >
          <DialogHeader>
            <DialogTitle>
              {mode === "create"
                ? t("views.createTitle")
                : t("views.editTitle")}
            </DialogTitle>
            <DialogDescription>
              {mode === "create"
                ? t("views.createDescription")
                : t("views.editDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${fieldId}-name`}>
                  {t("views.name")}
                </FieldLabel>
                <Input
                  id={`${fieldId}-name`}
                  placeholder={t("views.namePlaceholder")}
                  aria-invalid={Boolean(form.formState.errors.name)}
                  {...form.register("name")}
                />
                <FieldError>{nameError}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${fieldId}-visibility`}>
                  {t("views.visibility")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="visibility"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id={`${fieldId}-visibility`}
                        aria-invalid={Boolean(form.formState.errors.visibility)}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="PRIVATE">
                          {t("views.visibilityPrivate")}
                        </SelectItem>
                        {canShare ? (
                          <SelectItem value="SHARED">
                            {t("views.visibilityShared")}
                          </SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError>{visibilityError}</FieldError>
                {!canShare ? (
                  <p className="text-xs text-muted-foreground">
                    {t("views.shareRequiresPermission")}
                  </p>
                ) : null}
              </Field>
              <FormAlert message={formError} />
            </FieldGroup>
            <DialogFooter className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? <Spinner /> : null}
                {mode === "create" ? t("views.save") : t("views.saveChanges")}
              </Button>
            </DialogFooter>
          </form>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
export function DeleteSavedViewButton({
  reportKey,
  viewId,
  viewName,
}: {
  reportKey: string;
  viewId: string;
  viewName: string;
}) {
  const router = useRouter();
  const t = useTranslations("reports");
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const { keyFor } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    `${reportKey}:${viewId}`,
  );
  const hook = useAction(deleteSavedViewAction, {
    onSuccess: () => {
      toast.success(t("views.messages.deleted"));
      setFormError(null);
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveReportingActionError(error.serverError),
        ),
      ),
  });
  function confirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    const payload = { reportKey, viewId };
    setFormError(null);
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Trash01Icon aria-hidden="true" />
          {t("views.delete")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("views.deleteTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("views.deleteDescription", { name: viewName })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={formError} />
        <AlertDialogFooter>
          <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={confirm} disabled={hook.isPending}>
            {hook.isPending ? <Spinner /> : null}
            {t("views.deleteConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
