"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { translateFieldError } from "@/lib/i18n/translate-error";
import {
  createCompanyAction,
  updateCompanyAction,
} from "@/lib/platform/company-actions";
import {
  companyFormDefaults,
  companyFormSchema,
  type CompanyFormValues,
} from "@/lib/platform/company-schemas";

type Translate = (key: string) => string;

export type CompanyDialogCompany = {
  id: string;
  code: string;
  name: string;
  timezone: string;
  currency: string;
  status: string;
};

export function CompanyFormDialog({
  mode,
  company,
}: {
  mode: "create" | "edit";
  company?: CompanyDialogCompany;
}) {
  const t = useTranslations("admin.companies");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const initialValues: CompanyFormValues =
    mode === "edit" && company
      ? {
          code: company.code,
          name: company.name,
          timezone: company.timezone,
          currency: company.currency,
        }
      : companyFormDefaults;
  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: initialValues,
  });
  const fieldError = (message?: string) =>
    translateFieldError(message, tValidation as unknown as Translate);

  const createHook = useAction(createCompanyAction, {
    onSuccess: () => {
      toast.success(t("messages.created"));
      form.reset(companyFormDefaults);
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          error.serverError ?? "errors.unexpected",
        ),
      ),
  });
  const updateHook = useAction(updateCompanyAction, {
    onSuccess: () => {
      toast.success(t("messages.updated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          error.serverError ?? "errors.unexpected",
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;

  function handleOpenChange(next: boolean) {
    if (next) {
      form.reset(initialValues);
      setFormError(null);
    }
    setOpen(next);
  }

  function onSubmit(values: CompanyFormValues) {
    setFormError(null);
    if (mode === "edit" && company) {
      updateHook.execute({
        companyId: company.id,
        name: values.name,
        timezone: values.timezone,
        currency: values.currency,
      });
      return;
    }
    createHook.execute(values);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <PlusIcon />
            {t("create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {t("actions.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? t("dialog.createTitle")
              : t("dialog.editTitle")}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? t("dialog.createDescription")
              : t("dialog.editDescription")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.code}>
                <FieldLabel htmlFor={`company-code-${mode}`}>
                  {t("dialog.code")}
                </FieldLabel>
                <Input
                  id={`company-code-${mode}`}
                  className="font-mono uppercase"
                  autoCapitalize="characters"
                  autoComplete="off"
                  placeholder={t("dialog.codePlaceholder")}
                  disabled={mode === "edit"}
                  aria-invalid={!!form.formState.errors.code}
                  {...form.register("code")}
                />
                <FieldDescription>
                  {mode === "edit"
                    ? t("dialog.codeLockedHint")
                    : t("dialog.codeHint")}
                </FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.code?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.currency}>
                <FieldLabel htmlFor={`company-currency-${mode}`}>
                  {t("dialog.currency")}
                </FieldLabel>
                <Input
                  id={`company-currency-${mode}`}
                  className="font-mono uppercase"
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={3}
                  placeholder={t("dialog.currencyPlaceholder")}
                  aria-invalid={!!form.formState.errors.currency}
                  {...form.register("currency")}
                />
                <FieldDescription>{t("dialog.currencyHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.currency?.message)}
                </FieldError>
              </Field>
            </div>
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor={`company-name-${mode}`}>
                {t("dialog.name")}
              </FieldLabel>
              <Input
                id={`company-name-${mode}`}
                autoComplete="off"
                placeholder={t("dialog.namePlaceholder")}
                aria-invalid={!!form.formState.errors.name}
                {...form.register("name")}
              />
              <FieldError>
                {fieldError(form.formState.errors.name?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.timezone}>
              <FieldLabel htmlFor={`company-timezone-${mode}`}>
                {t("dialog.timezone")}
              </FieldLabel>
              <Input
                id={`company-timezone-${mode}`}
                autoComplete="off"
                placeholder={t("dialog.timezonePlaceholder")}
                aria-invalid={!!form.formState.errors.timezone}
                {...form.register("timezone")}
              />
              <FieldDescription>{t("dialog.timezoneHint")}</FieldDescription>
              <FieldError>
                {fieldError(form.formState.errors.timezone?.message)}
              </FieldError>
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Spinner /> : null}
              {isPending
                ? t("dialog.saving")
                : mode === "create"
                  ? t("dialog.create")
                  : t("dialog.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
