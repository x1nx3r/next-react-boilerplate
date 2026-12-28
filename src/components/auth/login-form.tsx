"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  GoogleChromeIcon as Google,
  LogIn01Icon as LogIn,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { FormAlert } from "@/components/auth/form-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/auth-client";
import { defaultPostLoginPath } from "@/lib/auth/post-login-path";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { authErrorMessage } from "@/lib/auth/auth-error";
import { translateFieldError } from "@/lib/i18n/translate-error";

const schema = z.object({
  email: z.email("validation.email"),
  password: z.string().min(1, "validation.required"),
  rememberMe: z.boolean(),
});

type LoginValues = z.infer<typeof schema>;

export function LoginForm({
  next,
  initialError,
  notice,
  googleEnabled = false,
}: {
  next?: string;
  initialError?: string;
  notice?: string;
  googleEnabled?: boolean;
}) {
  const t = useTranslations("auth.login");
  const tFields = useTranslations("auth.fields");
  const tAuth = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(() => {
    if (initialError === "account_inactive") {
      return tAuth("errors.accountInactive");
    }
    if (initialError === "account_pending") {
      return tAuth("auth.messages.pendingApproval");
    }
    if (!initialError) return null;
    const mapped = authErrorMessage(
      { code: initialError, message: initialError },
      tAuth as unknown as (key: string) => string,
    );
    return mapped === initialError ? null : mapped;
  });
  const [socialLoading, setSocialLoading] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: true,
    },
  });

  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );

  const rememberMe = useWatch({
    control: form.control,
    name: "rememberMe",
  });

  async function onGoogleSignIn() {
    setFormError(null);
    setSocialLoading(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: safeNextPath(next, defaultPostLoginPath()),
      });
      if (result.error) {
        setFormError(
          authErrorMessage(
            result.error,
            tAuth as unknown as (key: string) => string,
          ),
        );
        setSocialLoading(false);
        return;
      }
      const data = result.data as { redirect?: boolean } | null;
      if (data?.redirect === false) setSocialLoading(false);
    } catch {
      setFormError(tAuth("errors.unexpected"));
      setSocialLoading(false);
    }
  }

  async function onSubmit(values: LoginValues) {
    setFormError(null);

    const result = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      rememberMe: values.rememberMe,
    });

    if (result.error) {
      setFormError(
        authErrorMessage(
          result.error,
          tAuth as unknown as (key: string) => string,
        ),
      );
      return;
    }

    const data = result.data as { twoFactorRedirect?: boolean } | null;

    if (data?.twoFactorRedirect) {
      router.push("/two-factor");
      return;
    }

    router.push(safeNextPath(next, defaultPostLoginPath()) as Route);
    router.refresh();
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <FormAlert message={notice} variant="default" />
        <FormAlert message={formError} />
        {googleEnabled ? (
          <>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={onGoogleSignIn}
              disabled={socialLoading || form.formState.isSubmitting}
            >
              {socialLoading ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Google data-icon="inline-start" />
              )}
              {t("google")}
            </Button>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span aria-hidden className="h-px flex-1 bg-border" />
              <span>{t("or")}</span>
              <span aria-hidden className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}
        <Field data-invalid={!!form.formState.errors.email}>
          <FieldLabel htmlFor="email">{tFields("email")}</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            aria-invalid={!!form.formState.errors.email}
            {...form.register("email")}
          />
          <FieldError>
            {fieldError(form.formState.errors.email?.message)}
          </FieldError>
        </Field>
        <Field data-invalid={!!form.formState.errors.password}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="password">{tFields("password")}</FieldLabel>
            <Link
              href="/forgot-password"
              className="text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              {t("forgot")}
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            aria-invalid={!!form.formState.errors.password}
            {...form.register("password")}
          />
          <FieldError>
            {fieldError(form.formState.errors.password?.message)}
          </FieldError>
        </Field>
        <Field orientation="horizontal">
          <Checkbox
            id="rememberMe"
            checked={rememberMe}
            onCheckedChange={(checked) =>
              form.setValue("rememberMe", checked === true)
            }
          />
          <FieldLabel htmlFor="rememberMe" className="font-normal">
            {t("remember")}
          </FieldLabel>
        </Field>
        <Button
          type="submit"
          className="w-full"
          disabled={form.formState.isSubmitting || socialLoading}
        >
          {form.formState.isSubmitting ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <LogIn data-icon="inline-start" />
          )}
          {t("submit")}
        </Button>
      </FieldGroup>
    </form>
  );
}
