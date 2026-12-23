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
import { revokeUserRoleAction } from "@/lib/identity/actions";
import {
  revokeUserRoleSchema,
  type RevokeUserRoleInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { UserRowView } from "./types";

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

export function RevokeRoleDialog({
  user,
  open,
  onOpenChange,
}: {
  user: UserRowView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("users.roles");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const openAssignments = user.roles.filter((role) => !role.effectiveTo);
  const form = useForm<RevokeUserRoleInput>({
    resolver: zodResolver(revokeUserRoleSchema),
    defaultValues: {
      userRoleId: openAssignments[0]?.id ?? "",
      effectiveTo: todayInputValue(),
    },
  });
  const userRoleId =
    useWatch({ control: form.control, name: "userRoleId" }) ?? "";
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(revokeUserRoleAction, {
    onSuccess: () => {
      toast.success(tAll("users.messages.roleRevoked"));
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
  function onSubmit(values: RevokeUserRoleInput) {
    setFormError(null);
    execute(values);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("revokeTitle")}</DialogTitle>
          <DialogDescription>
            {t("revokeDescription", { name: user.name })}
          </DialogDescription>
        </DialogHeader>
        {openAssignments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.userRoleId}>
                <FieldLabel htmlFor={`revoke-role-${user.id}`}>
                  {t("assignment")}
                </FieldLabel>
                <Select
                  value={userRoleId || "none"}
                  onValueChange={(value) =>
                    form.setValue("userRoleId", value === "none" ? "" : value)
                  }
                >
                  <SelectTrigger
                    id={`revoke-role-${user.id}`}
                    className="w-full"
                  >
                    <SelectValue placeholder={t("assignmentPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      {t("assignmentPlaceholder")}
                    </SelectItem>
                    {openAssignments.map((assignment) => (
                      <SelectItem key={assignment.id} value={assignment.id}>
                        {assignment.roleName} ({assignment.roleCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.userRoleId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.effectiveTo}>
                <FieldLabel htmlFor={`revoke-to-${user.id}`}>
                  {t("effectiveTo")}
                </FieldLabel>
                <Input
                  id={`revoke-to-${user.id}`}
                  type="date"
                  aria-invalid={!!form.formState.errors.effectiveTo}
                  {...form.register("effectiveTo")}
                />
                <FieldDescription>{t("effectiveToHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.effectiveTo?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </form>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {tAll("common.cancel")}
          </Button>
          {openAssignments.length > 0 ? (
            <Button
              type="button"
              variant="destructive"
              onClick={form.handleSubmit(onSubmit)}
              disabled={isPending}
            >
              {isPending ? <Spinner /> : null}
              {t("revoke")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
