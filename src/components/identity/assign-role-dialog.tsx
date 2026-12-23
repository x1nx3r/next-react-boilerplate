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
import { assignUserRoleAction } from "@/lib/identity/actions";
import {
  assignUserRoleSchema,
  type AssignUserRoleInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { CompanyOption, RoleOption, UserRowView } from "./types";

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

export function AssignRoleDialog({
  user,
  roles,
  companies,
  open,
  onOpenChange,
}: {
  user: UserRowView;
  roles: RoleOption[];
  companies: CompanyOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.roles");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<AssignUserRoleInput>({
    resolver: zodResolver(assignUserRoleSchema),
    defaultValues: {
      userId: user.id,
      roleId: "",
      companyId: "",
      effectiveFrom: todayInputValue(),
      effectiveTo: "",
    },
  });
  const roleId = useWatch({ control: form.control, name: "roleId" }) ?? "";
  const companyId =
    useWatch({ control: form.control, name: "companyId" }) ?? "";
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(assignUserRoleAction, {
    onSuccess: () => {
      toast.success(tAll("users.messages.roleAssigned"));
      form.reset({
        userId: user.id,
        roleId: "",
        companyId: "",
        effectiveFrom: todayInputValue(),
        effectiveTo: "",
      });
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
  function onSubmit(values: AssignUserRoleInput) {
    setFormError(null);
    execute(values);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("assignTitle")}</DialogTitle>
          <DialogDescription>
            {t("assignDescription", { name: user.name })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <Field data-invalid={!!form.formState.errors.roleId}>
              <FieldLabel htmlFor={`assign-role-${user.id}`}>
                {t("role")}
              </FieldLabel>
              <Select
                value={roleId || "none"}
                onValueChange={(value) =>
                  form.setValue("roleId", value === "none" ? "" : value)
                }
              >
                <SelectTrigger id={`assign-role-${user.id}`} className="w-full">
                  <SelectValue placeholder={t("rolePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" disabled>
                    {t("rolePlaceholder")}
                  </SelectItem>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name} ({role.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>
                {fieldError(form.formState.errors.roleId?.message)}
              </FieldError>
            </Field>
            <Field>
              <FieldLabel htmlFor={`assign-company-${user.id}`}>
                {t("company")}
              </FieldLabel>
              <Select
                value={companyId || "none"}
                onValueChange={(value) =>
                  form.setValue("companyId", value === "none" ? "" : value)
                }
              >
                <SelectTrigger
                  id={`assign-company-${user.id}`}
                  className="w-full"
                >
                  <SelectValue placeholder={t("companyPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {t("companyPlaceholder")}
                  </SelectItem>
                  {companies.map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.code} · {company.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                <FieldLabel htmlFor={`assign-from-${user.id}`}>
                  {t("effectiveFrom")}
                </FieldLabel>
                <Input
                  id={`assign-from-${user.id}`}
                  type="date"
                  aria-invalid={!!form.formState.errors.effectiveFrom}
                  {...form.register("effectiveFrom")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.effectiveFrom?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.effectiveTo}>
                <FieldLabel htmlFor={`assign-to-${user.id}`}>
                  {t("effectiveTo")}
                </FieldLabel>
                <Input
                  id={`assign-to-${user.id}`}
                  type="date"
                  aria-invalid={!!form.formState.errors.effectiveTo}
                  {...form.register("effectiveTo")}
                />
                <FieldDescription>{t("effectiveToHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.effectiveTo?.message)}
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
            {t("assign")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
