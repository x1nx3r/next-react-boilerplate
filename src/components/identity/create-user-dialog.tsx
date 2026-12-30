"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, RefreshCcw01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  createIdentityUserAction,
  createUserInvitationAction,
} from "@/lib/identity/actions";
import {
  ACCOUNT_TYPES,
  createUserSchema,
  type CreateUserInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { InvitationLinkPanel } from "./invitation-link-panel";
import type { CompanyOption, EmployeeOption, RoleOption } from "./types";

export function CreateUserDialog({
  employees,
  companies,
  roles,
}: {
  employees: EmployeeOption[];
  companies: CompanyOption[];
  roles: RoleOption[];
}) {
  const t = useTranslations("users.createDialog");
  const tInvite = useTranslations("users.invitation");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const tAccountTypes = useTranslations("enums.accountTypes");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    userId: string;
    url: string;
    expiresAt: string;
  } | null>(null);
  const form = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      employeeId: "",
      name: "",
      email: "",
      accountType: "EMPLOYEE",
      companyIds: [],
      roleIds: [],
      initialPassword: "",
    },
  });
  const selectedCompanyIds =
    useWatch({ control: form.control, name: "companyIds" }) ?? [];
  const selectedRoleIds =
    useWatch({ control: form.control, name: "roleIds" }) ?? [];
  const selectedEmployeeId =
    useWatch({ control: form.control, name: "employeeId" }) ?? "";
  const accountType =
    useWatch({ control: form.control, name: "accountType" }) ?? "EMPLOYEE";
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(createIdentityUserAction, {
    onSuccess: ({ data }) => {
      toast.success(tAll("users.messages.created"));
      form.reset();
      if (data?.invitationUrl && data.invitationExpiresAt) {
        setCreatedInvite({
          userId: data.userId,
          url: data.invitationUrl,
          expiresAt: data.invitationExpiresAt,
        });
      } else {
        setOpen(false);
      }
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
  const { execute: regenerateInvite, isPending: regenerating } = useAction(
    createUserInvitationAction,
    {
      onSuccess: ({ data }) => {
        if (!data) return;
        setCreatedInvite((current) =>
          current
            ? { ...current, url: data.url, expiresAt: data.expiresAt }
            : current,
        );
        setFormError(null);
        toast.success(tInvite("toastRegenerated"));
      },
      onError: ({ error }) => {
        setFormError(
          (tAll as unknown as (key: string) => string)(
            error.serverError ?? "errors.unexpected",
          ),
        );
      },
    },
  );
  function onSubmit(values: CreateUserInput) {
    setFormError(null);
    execute(values);
  }
  function selectEmployee(value: string) {
    const employeeId = value === "none" ? "" : value;
    form.setValue("employeeId", employeeId);
    const selected = employees.find((employee) => employee.id === employeeId);
    if (!selected) return;
    if (selected.email) form.setValue("email", selected.email);
    if (selected.name && !selected.name.startsWith("\u2022")) {
      form.setValue("name", selected.name);
    }
  }
  function toggleCompany(id: string, checked: boolean) {
    form.setValue(
      "companyIds",
      checked
        ? [...selectedCompanyIds, id]
        : selectedCompanyIds.filter((value) => value !== id),
    );
  }
  function toggleRole(id: string, checked: boolean) {
    form.setValue(
      "roleIds",
      checked
        ? [...selectedRoleIds, id]
        : selectedRoleIds.filter((value) => value !== id),
    );
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setFormError(null);
          setCreatedInvite(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <PlusIcon />
          {t("submit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {createdInvite ? tInvite("createdTitle") : t("title")}
          </DialogTitle>
          <DialogDescription>
            {createdInvite ? tInvite("createdDescription") : t("description")}
          </DialogDescription>
        </DialogHeader>
        {createdInvite ? (
          <div className="flex flex-col gap-4">
            <FormAlert message={formError} />
            <InvitationLinkPanel
              url={createdInvite.url}
              expiresAt={createdInvite.expiresAt}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFormError(null);
                  regenerateInvite({ userId: createdInvite.userId });
                }}
                disabled={regenerating}
              >
                {regenerating ? <Spinner /> : <RefreshCcw01Icon />}
                {tInvite("regenerate")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setCreatedInvite(null);
                }}
                disabled={regenerating}
              >
                {tAll("common.close")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup className="gap-4">
                <FormAlert message={formError} />
                <FormSection title={t("sections.account")} className="gap-5">
                  <Field data-invalid={!!form.formState.errors.employeeId}>
                    <FieldLabel htmlFor="create-user-employee">
                      {t("employee")}
                    </FieldLabel>
                    <Select
                      value={selectedEmployeeId || "none"}
                      onValueChange={selectEmployee}
                    >
                      <SelectTrigger
                        id="create-user-employee"
                        className="w-full"
                      >
                        <SelectValue placeholder={t("employeePlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">
                          {t("employeeNone")}
                        </SelectItem>
                        {employees.map((employee) => (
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
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field data-invalid={!!form.formState.errors.name}>
                      <FieldLabel htmlFor="create-user-name">
                        {t("name")}
                      </FieldLabel>
                      <Input
                        id="create-user-name"
                        autoComplete="name"
                        aria-invalid={!!form.formState.errors.name}
                        {...form.register("name")}
                      />
                      <FieldError>
                        {fieldError(form.formState.errors.name?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!form.formState.errors.email}>
                      <FieldLabel htmlFor="create-user-email">
                        {t("email")}
                      </FieldLabel>
                      <Input
                        id="create-user-email"
                        type="email"
                        autoComplete="email"
                        aria-invalid={!!form.formState.errors.email}
                        {...form.register("email")}
                      />
                      <FieldError>
                        {fieldError(form.formState.errors.email?.message)}
                      </FieldError>
                    </Field>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field data-invalid={!!form.formState.errors.accountType}>
                      <FieldLabel htmlFor="create-user-account-type">
                        {t("accountType")}
                      </FieldLabel>
                      <Select
                        value={accountType}
                        onValueChange={(value) =>
                          form.setValue(
                            "accountType",
                            value as CreateUserInput["accountType"],
                          )
                        }
                      >
                        <SelectTrigger
                          id="create-user-account-type"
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
                    <Field
                      data-invalid={!!form.formState.errors.initialPassword}
                    >
                      <FieldLabel htmlFor="create-user-password">
                        {t("initialPassword")}
                      </FieldLabel>
                      <Input
                        id="create-user-password"
                        type="password"
                        autoComplete="new-password"
                        aria-invalid={!!form.formState.errors.initialPassword}
                        {...form.register("initialPassword")}
                      />
                      <FieldDescription>
                        {t("initialPasswordHint")}
                      </FieldDescription>
                      <FieldError>
                        {fieldError(
                          form.formState.errors.initialPassword?.message,
                        )}
                      </FieldError>
                    </Field>
                  </div>
                </FormSection>
                <FormSection title={t("sections.access")} className="gap-5">
                  {companies.length > 0 ? (
                    <Field>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <FieldLabel>{t("companyIds")}</FieldLabel>
                        <span className="text-xs text-muted-foreground">
                          {t("selectedCount", {
                            count: selectedCompanyIds.length,
                          })}
                        </span>
                      </div>
                      <div className="grid max-h-32 gap-2 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-2">
                        {companies.map((company) => (
                          <label
                            key={company.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={selectedCompanyIds.includes(company.id)}
                              onCheckedChange={(checked) =>
                                toggleCompany(company.id, checked === true)
                              }
                            />
                            <span>
                              {company.code} · {company.name}
                            </span>
                          </label>
                        ))}
                      </div>
                      <FieldDescription>{t("companyIdsHint")}</FieldDescription>
                    </Field>
                  ) : null}
                  {roles.length > 0 ? (
                    <Field>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <FieldLabel>{t("roleIds")}</FieldLabel>
                        <span className="text-xs text-muted-foreground">
                          {t("selectedCount", {
                            count: selectedRoleIds.length,
                          })}
                        </span>
                      </div>
                      <div className="grid max-h-36 gap-2 overflow-y-auto rounded-lg border border-border p-3 sm:grid-cols-2">
                        {roles.map((role) => (
                          <label
                            key={role.id}
                            className="flex items-center gap-2 text-sm"
                          >
                            <Checkbox
                              checked={selectedRoleIds.includes(role.id)}
                              onCheckedChange={(checked) =>
                                toggleRole(role.id, checked === true)
                              }
                            />
                            <span>
                              {role.name}{" "}
                              <span className="text-xs text-muted-foreground">
                                ({role.code})
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <FieldDescription>{t("roleIdsHint")}</FieldDescription>
                    </Field>
                  ) : null}
                </FormSection>
              </FieldGroup>
            </form>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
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
                {isPending ? t("submitPending") : t("submit")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
