"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  createAccessScopeAction,
  updateAccessScopeAction,
} from "@/lib/identity/actions";
import {
  SCOPE_TYPES,
  accessScopeFieldsSchema,
  type AccessScopeFieldsInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type {
  AccessScopeView,
  AccessUserView,
  CompanyOption,
  OrgUnitOption,
} from "./types";

export type EditableAccessScope = AccessScopeView & {
  userId: string;
  userName: string;
};

function dateInputValue(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 10);
}

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

export function AccessScopeFormDialog({
  mode,
  scope,
  users,
  companies,
  orgUnits,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  mode: "create" | "edit";
  scope?: EditableAccessScope;
  users: AccessUserView[];
  companies: CompanyOption[];
  orgUnits: OrgUnitOption[];
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const t = useTranslations("access");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const tScopeTypes = useTranslations("enums.scopeTypes");
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [formError, setFormError] = useState<string | null>(null);
  const [userId, setUserId] = useState(users[0]?.id ?? "");
  const form = useForm<AccessScopeFieldsInput>({
    resolver: zodResolver(accessScopeFieldsSchema),
    defaultValues: scope
      ? {
          scopeType: scope.scopeType as AccessScopeFieldsInput["scopeType"],
          companyId: scope.companyId ?? "",
          orgUnitId: scope.orgUnitId ?? "",
          effectiveFrom: dateInputValue(scope.effectiveFrom),
          effectiveTo: dateInputValue(scope.effectiveTo),
        }
      : {
          scopeType: "COMPANY",
          companyId: "",
          orgUnitId: "",
          effectiveFrom: todayInputValue(),
          effectiveTo: "",
        },
  });
  const scopeType = useWatch({ control: form.control, name: "scopeType" });
  const watchedCompanyId = useWatch({
    control: form.control,
    name: "companyId",
  });
  const companyId = watchedCompanyId ?? "";
  const orgUnitId =
    useWatch({ control: form.control, name: "orgUnitId" }) ?? "";
  const hideTargets = scopeType === "TENANT" || scopeType === "GROUP";
  const needsOrgUnit = scopeType === "DEPARTMENT";
  const targetUserId = mode === "create" ? userId : (scope?.userId ?? "");
  const targetUser = users.find((user) => user.id === targetUserId);
  const tenantCompanies = targetUser
    ? companies.filter((company) => company.tenantId === targetUser.tenantId)
    : companies;
  const availableOrgUnits = orgUnits.filter(
    (unit) =>
      (!targetUser || unit.tenantId === targetUser.tenantId) &&
      (!companyId || unit.companyId === companyId),
  );
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createAccessScopeAction, {
    onSuccess: () => {
      toast.success(tAll("access.messages.created"));
      form.reset({
        scopeType: "COMPANY",
        companyId: "",
        orgUnitId: "",
        effectiveFrom: todayInputValue(),
        effectiveTo: "",
      });
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      ),
  });
  const updateHook = useAction(updateAccessScopeAction, {
    onSuccess: () => {
      toast.success(tAll("access.messages.updated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  function selectScopeType(value: string) {
    const next = value as AccessScopeFieldsInput["scopeType"];
    form.setValue("scopeType", next);
    if (next === "TENANT" || next === "GROUP") {
      form.setValue("companyId", "");
      form.setValue("orgUnitId", "");
    } else if (next !== "DEPARTMENT") {
      form.setValue("orgUnitId", "");
    }
  }
  function onSubmit(values: AccessScopeFieldsInput) {
    setFormError(null);
    if (mode === "create" && !userId) {
      setFormError(tValidation("required"));
      return;
    }
    if (needsOrgUnit && !values.orgUnitId?.trim()) {
      form.setError("orgUnitId", { message: "validation.scopeTarget" });
      return;
    }
    const payload: AccessScopeFieldsInput = {
      scopeType: values.scopeType,
      companyId: hideTargets ? "" : (values.companyId ?? ""),
      orgUnitId: needsOrgUnit ? (values.orgUnitId ?? "") : "",
      effectiveFrom: values.effectiveFrom ?? "",
      effectiveTo: values.effectiveTo ?? "",
    };
    if (mode === "create") {
      createHook.execute({ ...payload, userId });
      return;
    }
    if (!scope) return;
    updateHook.execute({ ...payload, scopeId: scope.id });
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      {hideTrigger ? null : (
        <DialogTrigger asChild>
          {mode === "create" ? (
            <Button size="sm">
              <PlusIcon />
              {t("create")}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="ghost">
              <Edit01Icon />
              {t("edit")}
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? t("createTitle") : t("editTitle")}
          </DialogTitle>
          <DialogDescription>
            {mode === "create" ? t("createDescription") : t("editDescription")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <FormSection title={t("form.sections.target")}>
              {mode === "create" ? (
                <Field>
                  <FieldLabel htmlFor="access-scope-user">
                    {t("form.user")}
                  </FieldLabel>
                  <Select
                    value={userId || "none"}
                    onValueChange={(value) =>
                      setUserId(value === "none" ? "" : value)
                    }
                  >
                    <SelectTrigger id="access-scope-user" className="w-full">
                      <SelectValue placeholder={t("form.userPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" disabled>
                        {t("form.userPlaceholder")}
                      </SelectItem>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name} · {user.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <Field>
                  <FieldLabel>{t("form.user")}</FieldLabel>
                  <p className="text-sm">{scope?.userName}</p>
                </Field>
              )}
              <Field data-invalid={!!form.formState.errors.scopeType}>
                <FieldLabel htmlFor="access-scope-type">
                  {t("form.scopeType")}
                </FieldLabel>
                <Select value={scopeType} onValueChange={selectScopeType}>
                  <SelectTrigger id="access-scope-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SCOPE_TYPES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {tScopeTypes(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>{t("form.scopeHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.scopeType?.message)}
                </FieldError>
              </Field>
              {!hideTargets ? (
                <Field>
                  <FieldLabel htmlFor="access-scope-company">
                    {t("form.company")}
                  </FieldLabel>
                  <Select
                    value={companyId || "none"}
                    onValueChange={(value) => {
                      const next = value === "none" ? "" : value;
                      form.setValue("companyId", next);
                      if (
                        orgUnitId &&
                        orgUnits.some(
                          (unit) =>
                            unit.id === orgUnitId &&
                            next !== "" &&
                            unit.companyId !== next,
                        )
                      ) {
                        form.setValue("orgUnitId", "");
                      }
                    }}
                  >
                    <SelectTrigger id="access-scope-company" className="w-full">
                      <SelectValue placeholder={t("form.companyNone")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">
                        {t("form.companyNone")}
                      </SelectItem>
                      {tenantCompanies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.code} · {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>{t("form.companyHint")}</FieldDescription>
                </Field>
              ) : null}
              {needsOrgUnit ? (
                <Field data-invalid={!!form.formState.errors.orgUnitId}>
                  <FieldLabel htmlFor="access-scope-org-unit">
                    {t("form.orgUnit")}
                  </FieldLabel>
                  <Select
                    value={orgUnitId || "none"}
                    onValueChange={(value) =>
                      form.setValue("orgUnitId", value === "none" ? "" : value)
                    }
                  >
                    <SelectTrigger
                      id="access-scope-org-unit"
                      className="w-full"
                    >
                      <SelectValue placeholder={t("form.orgUnitPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" disabled>
                        {t("form.orgUnitPlaceholder")}
                      </SelectItem>
                      {availableOrgUnits.map((unit) => (
                        <SelectItem key={unit.id} value={unit.id}>
                          {unit.code} · {unit.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>{t("form.orgUnitHint")}</FieldDescription>
                  <FieldError>
                    {fieldError(form.formState.errors.orgUnitId?.message)}
                  </FieldError>
                </Field>
              ) : null}
            </FormSection>
            <FormSection title={t("form.sections.effective")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.effectiveFrom}>
                  <FieldLabel htmlFor="access-effective-from">
                    {t("form.effectiveFrom")}
                  </FieldLabel>
                  <Input
                    id="access-effective-from"
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveFrom}
                    {...form.register("effectiveFrom")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveFrom?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.effectiveTo}>
                  <FieldLabel htmlFor="access-effective-to">
                    {t("form.effectiveTo")}
                  </FieldLabel>
                  <Input
                    id="access-effective-to"
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveTo}
                    {...form.register("effectiveTo")}
                  />
                  <FieldDescription>
                    {t("form.effectiveToHint")}
                  </FieldDescription>
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveTo?.message)}
                  </FieldError>
                </Field>
              </div>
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
            {mode === "create" ? t("form.create") : t("form.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
