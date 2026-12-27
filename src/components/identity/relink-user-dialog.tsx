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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { relinkIdentityLinkAction } from "@/lib/identity/actions";
import {
  relinkIdentityLinkSchema,
  type RelinkIdentityLinkInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { EmployeeOption, UserRowView } from "./types";

export function RelinkUserDialog({
  user,
  employees,
  open,
  onOpenChange,
}: {
  user: UserRowView;
  employees: EmployeeOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.relink");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const tenantEmployees = employees.filter(
    (employee) => employee.tenantId === user.tenantId,
  );
  const form = useForm<RelinkIdentityLinkInput>({
    resolver: zodResolver(relinkIdentityLinkSchema),
    defaultValues: {
      userId: user.id,
      employeeId: tenantEmployees[0]?.id ?? "",
      reason: "",
      provider: "PASSWORD",
    },
  });
  const employeeId = useWatch({ control: form.control, name: "employeeId" });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(relinkIdentityLinkAction, {
    onSuccess: () => {
      toast.success(tAll("users.messages.relinked"));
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
  function onSubmit(values: RelinkIdentityLinkInput) {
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
        {tenantEmployees.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noEmployees")}</p>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.employeeId}>
                <FieldLabel htmlFor={`relink-employee-${user.id}`}>
                  {t("employee")}
                </FieldLabel>
                <Select
                  value={employeeId ?? ""}
                  onValueChange={(value) => form.setValue("employeeId", value)}
                >
                  <SelectTrigger
                    id={`relink-employee-${user.id}`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {tenantEmployees.map((employee) => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.employeeCode} · {employee.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.employeeId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor={`relink-reason-${user.id}`}>
                  {t("reason")}
                </FieldLabel>
                <Textarea
                  id={`relink-reason-${user.id}`}
                  aria-invalid={!!form.formState.errors.reason}
                  placeholder={t("reasonPlaceholder")}
                  {...form.register("reason")}
                />
                <FieldDescription>{t("reasonHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
                </FieldError>
              </Field>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => onOpenChange(false)}
                >
                  {tAll("common.cancel")}
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? <Spinner /> : null}
                  {t("submit")}
                </Button>
              </DialogFooter>
            </FieldGroup>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
