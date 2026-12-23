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
import { updateIdentityUserAction } from "@/lib/identity/actions";
import {
  ACCOUNT_TYPES,
  updateUserSchema,
  type UpdateUserInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { UserRowView } from "./types";

export function EditUserDialog({
  user,
  open,
  onOpenChange,
}: {
  user: UserRowView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.editDialog");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const tAccountTypes = useTranslations("enums.accountTypes");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: {
      userId: user.id,
      name: user.name,
      email: user.email,
      accountType: user.accountType as UpdateUserInput["accountType"],
      jobTitle: user.jobTitle ?? "",
    },
  });
  const accountType = useWatch({
    control: form.control,
    name: "accountType",
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(updateIdentityUserAction, {
    onSuccess: () => {
      toast.success(tAll("users.messages.updated"));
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
  function onSubmit(values: UpdateUserInput) {
    setFormError(null);
    execute(values);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor={`edit-user-name-${user.id}`}>
                {t("name")}
              </FieldLabel>
              <Input
                id={`edit-user-name-${user.id}`}
                aria-invalid={!!form.formState.errors.name}
                {...form.register("name")}
              />
              <FieldError>
                {fieldError(form.formState.errors.name?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.email}>
              <FieldLabel htmlFor={`edit-user-email-${user.id}`}>
                {t("email")}
              </FieldLabel>
              <Input
                id={`edit-user-email-${user.id}`}
                type="email"
                aria-invalid={!!form.formState.errors.email}
                {...form.register("email")}
              />
              <FieldError>
                {fieldError(form.formState.errors.email?.message)}
              </FieldError>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.accountType}>
                <FieldLabel htmlFor={`edit-user-type-${user.id}`}>
                  {t("accountType")}
                </FieldLabel>
                <Select
                  value={accountType}
                  onValueChange={(value) =>
                    form.setValue(
                      "accountType",
                      value as UpdateUserInput["accountType"],
                    )
                  }
                >
                  <SelectTrigger
                    id={`edit-user-type-${user.id}`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_TYPES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {tAccountTypes(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.accountType?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.jobTitle}>
                <FieldLabel htmlFor={`edit-user-title-${user.id}`}>
                  {t("jobTitle")}
                </FieldLabel>
                <Input
                  id={`edit-user-title-${user.id}`}
                  aria-invalid={!!form.formState.errors.jobTitle}
                  {...form.register("jobTitle")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.jobTitle?.message)}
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
            {t("submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
