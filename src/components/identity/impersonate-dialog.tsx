"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Textarea } from "@/components/ui/textarea";
import { startImpersonationAction } from "@/lib/identity/actions";
import {
  IMPERSONATION_MODES,
  startImpersonationSchema,
  type StartImpersonationInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { UserRowView } from "./types";

export function ImpersonateDialog({
  user,
  open,
  onOpenChange,
}: {
  user: UserRowView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.impersonation");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const tModes = useTranslations("enums.impersonationModes");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<StartImpersonationInput>({
    resolver: zodResolver(startImpersonationSchema),
    defaultValues: {
      targetUserId: user.id,
      reason: "",
      mode: "READ_ONLY",
      durationMinutes: 30,
    },
  });
  const mode = useWatch({ control: form.control, name: "mode" }) ?? "READ_ONLY";
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(startImpersonationAction, {
    onSuccess: () => {
      toast.success(tAll("users.messages.impersonationStarted"));
      form.reset();
      onOpenChange(false);
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });
  function onSubmit(values: StartImpersonationInput) {
    setFormError(null);
    execute(values);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", { name: user.name })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <Field data-invalid={!!form.formState.errors.reason}>
              <FieldLabel htmlFor={`impersonate-reason-${user.id}`}>
                {t("reason")}
              </FieldLabel>
              <Textarea
                id={`impersonate-reason-${user.id}`}
                aria-invalid={!!form.formState.errors.reason}
                placeholder={t("reasonPlaceholder")}
                {...form.register("reason")}
              />
              <FieldError>
                {fieldError(form.formState.errors.reason?.message)}
              </FieldError>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.durationMinutes}>
                <FieldLabel htmlFor={`impersonate-duration-${user.id}`}>
                  {t("duration")}
                </FieldLabel>
                <Input
                  id={`impersonate-duration-${user.id}`}
                  type="number"
                  min={1}
                  max={60}
                  aria-invalid={!!form.formState.errors.durationMinutes}
                  {...form.register("durationMinutes", { valueAsNumber: true })}
                />
                <FieldDescription>{t("durationHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.durationMinutes?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.mode}>
                <FieldLabel htmlFor={`impersonate-mode-${user.id}`}>
                  {t("mode")}
                </FieldLabel>
                <Select
                  value={mode}
                  onValueChange={(value) =>
                    form.setValue(
                      "mode",
                      value as StartImpersonationInput["mode"],
                    )
                  }
                >
                  <SelectTrigger
                    id={`impersonate-mode-${user.id}`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {IMPERSONATION_MODES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {tModes(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.mode?.message)}
                </FieldError>
              </Field>
            </div>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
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
            {isPending ? t("startPending") : t("start")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
