"use client";

import { useMemo, useState } from "react";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  createTenantRoleAction,
  updateTenantRoleAction,
} from "@/lib/identity/actions";
import {
  groupPermissionsByModule,
  isCustomRoleCode,
  roleFormSchema,
  type RoleFormInput,
} from "@/lib/identity/schemas";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { PermissionOption } from "./types";

export type RoleFormRole = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  permissionKeys: string[];
  system?: boolean;
};

export function RoleFormDialog({
  mode,
  role,
  permissions,
}: {
  mode: "create" | "edit";
  role?: RoleFormRole;
  permissions: PermissionOption[];
}) {
  const t = useTranslations("roles");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const form = useForm<RoleFormInput>({
    resolver: zodResolver(roleFormSchema),
    defaultValues:
      mode === "edit" && role
        ? {
            code: role.code,
            name: role.name,
            description: role.description ?? "",
            permissionKeys: role.permissionKeys,
          }
        : {
            code: "CUSTOM_",
            name: "",
            description: "",
            permissionKeys: [],
          },
  });
  const selectedKeys =
    useWatch({ control: form.control, name: "permissionKeys" }) ?? [];
  const filteredPermissions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return permissions;
    return permissions.filter(
      (permission) =>
        permission.key.toLowerCase().includes(term) ||
        permission.label.toLowerCase().includes(term) ||
        permission.module.toLowerCase().includes(term),
    );
  }, [permissions, search]);
  const grouped = useMemo(
    () => groupPermissionsByModule(filteredPermissions),
    [filteredPermissions],
  );
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const createHook = useAction(createTenantRoleAction, {
    onSuccess: () => {
      toast.success(tAll("roles.messages.created"));
      form.reset({
        code: "CUSTOM_",
        name: "",
        description: "",
        permissionKeys: [],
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
  const updateHook = useAction(updateTenantRoleAction, {
    onSuccess: () => {
      toast.success(tAll("roles.messages.updated"));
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
  function togglePermission(key: string, checked: boolean) {
    form.setValue(
      "permissionKeys",
      checked
        ? [...selectedKeys, key]
        : selectedKeys.filter((value) => value !== key),
    );
  }
  function toggleModule(keys: string[], checked: boolean) {
    form.setValue(
      "permissionKeys",
      checked
        ? Array.from(new Set([...selectedKeys, ...keys]))
        : selectedKeys.filter((value) => !keys.includes(value)),
    );
  }
  function onSubmit(values: RoleFormInput) {
    setFormError(null);
    const description = values.description ?? "";
    if (mode === "create") {
      const code = (values.code ?? "").trim();
      if (!isCustomRoleCode(code)) {
        form.setError("code", { message: "validation.roleCode" });
        return;
      }
      createHook.execute({
        code,
        name: values.name,
        description,
        permissionKeys: values.permissionKeys,
      });
      return;
    }
    if (!role) return;
    updateHook.execute({
      roleId: role.id,
      name: values.name,
      description,
      permissionKeys: values.permissionKeys,
    });
  }
  const editingSystemRole = mode === "edit" && role?.system === true;
  const title =
    mode === "create"
      ? t("formDialog.createTitle")
      : editingSystemRole
        ? t("formDialog.editSystemTitle")
        : t("formDialog.editTitle");
  const description =
    mode === "create"
      ? t("formDialog.createDescription")
      : editingSystemRole
        ? t("formDialog.editSystemDescription")
        : t("formDialog.editDescription");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button size="sm">
            <PlusIcon />
            {t("formDialog.create")}
          </Button>
        ) : (
          <Button size="sm" variant="outline">
            <Edit01Icon />
            {t("detail.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <FormSection title={t("form.sections.details")} className="gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.code}>
                  <FieldLabel htmlFor={`role-code-${mode}`}>
                    {t("form.code")}
                  </FieldLabel>
                  <Input
                    id={`role-code-${mode}`}
                    disabled={mode === "edit"}
                    aria-invalid={!!form.formState.errors.code}
                    {...form.register("code")}
                  />
                  <FieldDescription>
                    {mode === "create"
                      ? t("form.codeHint")
                      : t("form.codeReadOnly")}
                  </FieldDescription>
                  <FieldError>
                    {fieldError(form.formState.errors.code?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`role-name-${mode}`}>
                    {t("form.name")}
                  </FieldLabel>
                  <Input
                    id={`role-name-${mode}`}
                    disabled={editingSystemRole}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  {editingSystemRole ? (
                    <FieldDescription>
                      {t("form.systemNameReadOnly")}
                    </FieldDescription>
                  ) : null}
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
              </div>
              <Field data-invalid={!!form.formState.errors.description}>
                <FieldLabel htmlFor={`role-description-${mode}`}>
                  {t("form.description")}
                </FieldLabel>
                <Textarea
                  id={`role-description-${mode}`}
                  aria-invalid={!!form.formState.errors.description}
                  {...form.register("description")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.description?.message)}
                </FieldError>
              </Field>
            </FormSection>
            <FormSection title={t("form.sections.permissions")}>
              <Field data-invalid={!!form.formState.errors.permissionKeys}>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <span className="text-xs text-muted-foreground">
                    {t("form.selectedCount", { count: selectedKeys.length })}
                  </span>
                </div>
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("form.searchPermissions")}
                  aria-label={t("form.searchPermissions")}
                />
                <div className="flex max-h-80 flex-col gap-4 overflow-y-auto rounded-lg border border-border p-3">
                  {grouped.map((group) => (
                    <div key={group.module} className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-xs font-medium tracking-wide text-muted-foreground uppercase">
                          {group.module}
                        </p>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Checkbox
                            checked={group.permissions.every((permission) =>
                              selectedKeys.includes(permission.key),
                            )}
                            onCheckedChange={(checked) =>
                              toggleModule(
                                group.permissions.map(
                                  (permission) => permission.key,
                                ),
                                checked === true,
                              )
                            }
                          />
                          {t("form.selectModule", { module: group.module })}
                        </label>
                      </div>
                      {group.permissions.map((permission) => (
                        <label
                          key={permission.key}
                          className="flex items-start gap-2 text-sm"
                        >
                          <Checkbox
                            className="mt-0.5"
                            checked={selectedKeys.includes(permission.key)}
                            onCheckedChange={(checked) =>
                              togglePermission(permission.key, checked === true)
                            }
                          />
                          <span className="flex flex-col">
                            <span className="font-mono text-xs">
                              {permission.key}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {permission.label}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
                <FieldDescription>{t("form.permissionsHint")}</FieldDescription>
                <FieldError>
                  {fieldError(form.formState.errors.permissionKeys?.message)}
                </FieldError>
              </Field>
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
            {mode === "create" ? t("formDialog.create") : t("formDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
