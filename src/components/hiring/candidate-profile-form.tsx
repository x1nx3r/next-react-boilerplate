"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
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
  candidateProfileFormSchema,
  resolveHiringActionError,
  type CandidateProfileFormValues,
} from "./schemas";
import type { TranslateFn } from "./types";
import { useClientRequestId } from "./use-client-request-id";

export function CandidateProfileForm({
  tenant,
  fullName,
  phone,
}: {
  tenant: string;
  fullName: string;
  phone: string | null;
}) {
  const router = useRouter();
  const t = useTranslations("careers.profile") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [isPending, setIsPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { keyFor, reset } = useClientRequestId();
  const form = useForm<CandidateProfileFormValues>({
    resolver: zodResolver(candidateProfileFormSchema),
    defaultValues: { fullName, phone: phone ?? "" },
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  async function onSubmit(values: CandidateProfileFormValues) {
    setFormError(null);
    setIsPending(true);
    const payload = {
      fullName: values.fullName,
      phone: values.phone.trim() ? values.phone.trim() : null,
    };
    const requestId = keyFor(JSON.stringify(payload));
    try {
      const response = await fetch(
        `/api/v1/public/${encodeURIComponent(tenant)}/me/profile`,
        {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            "idempotency-key": requestId,
          },
          body: JSON.stringify({ ...payload, client_request_id: requestId }),
        },
      );
      if (response.ok) {
        toast.success(t("saved"));
        reset();
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      const message = (tAll as unknown as (key: string) => string)(
        resolveHiringActionError(body?.error?.code ?? "errors.unexpected"),
      );
      setFormError(message);
      toast.error(message);
    } catch {
      const message = (tAll as unknown as (key: string) => string)(
        "errors.unexpected",
      );
      setFormError(message);
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <FormAlert message={formError} />
        <Field data-invalid={!!form.formState.errors.fullName}>
          <FieldLabel htmlFor="candidate-profile-full-name">
            {t("fullName")}
          </FieldLabel>
          <Input
            id="candidate-profile-full-name"
            aria-invalid={!!form.formState.errors.fullName}
            {...form.register("fullName")}
          />
          <FieldError>
            {fieldError(form.formState.errors.fullName?.message)}
          </FieldError>
        </Field>
        <Field data-invalid={!!form.formState.errors.phone}>
          <FieldLabel htmlFor="candidate-profile-phone">
            {t("phone")}
          </FieldLabel>
          <Input
            id="candidate-profile-phone"
            aria-invalid={!!form.formState.errors.phone}
            {...form.register("phone")}
          />
          <FieldError>
            {fieldError(form.formState.errors.phone?.message)}
          </FieldError>
        </Field>
        <div>
          <Button type="submit" disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {isPending ? tAll("common.saving") : tAll("common.save")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
