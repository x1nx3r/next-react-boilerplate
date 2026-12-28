"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Key01Icon as KeyRound } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { acceptInvitationAction } from "@/lib/identity/actions";
import { translateFieldError } from "@/lib/i18n/translate-error";

const schema = z
  .object({
    password: z
      .string()
      .min(8, "validation.passwordLength")
      .max(128, "validation.passwordLength"),
    confirmPassword: z.string().min(1, "validation.required"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "validation.passwordMismatch",
  });

type InvitationValues = z.infer<typeof schema>;

export function AcceptInvitationForm({
  token,
  pendingActivation,
}: {
  token: string;
  pendingActivation: boolean;
}) {
  const t = useTranslations("auth.invitation");
  const tFields = useTranslations("auth.fields");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const [formError, setFormError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  const form = useForm<InvitationValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );

  const { execute, isPending } = useAction(acceptInvitationAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(tAll("errors.unexpected"));
        return;
      }
      setFormError(null);
      setAccepted(true);
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });

  function onSubmit(values: InvitationValues) {
    setFormError(null);
    execute({ token, password: values.password });
  }

  if (accepted) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert
          variant="default"
          message={pendingActivation ? t("successPending") : t("success")}
        />
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">{t("back")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <FormAlert message={formError} />
        <Field data-invalid={!!form.formState.errors.password}>
          <FieldLabel htmlFor="invitation-password">
            {tFields("password")}
          </FieldLabel>
          <PasswordInput
            id="invitation-password"
            autoComplete="new-password"
            autoFocus
            aria-invalid={!!form.formState.errors.password}
            {...form.register("password")}
          />
          <FieldError>
            {fieldError(form.formState.errors.password?.message)}
          </FieldError>
        </Field>
        <Field data-invalid={!!form.formState.errors.confirmPassword}>
          <FieldLabel htmlFor="invitation-confirm-password">
            {tFields("confirmPassword")}
          </FieldLabel>
          <PasswordInput
            id="invitation-confirm-password"
            autoComplete="new-password"
            aria-invalid={!!form.formState.errors.confirmPassword}
            {...form.register("confirmPassword")}
          />
          <FieldError>
            {fieldError(form.formState.errors.confirmPassword?.message)}
          </FieldError>
        </Field>
        <Button
          type="submit"
          className="w-full"
          disabled={isPending || form.formState.isSubmitting}
        >
          {isPending || form.formState.isSubmitting ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <KeyRound data-icon="inline-start" />
          )}
          {t("submit")}
        </Button>
      </FieldGroup>
    </form>
  );
}
