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
import { DialogErrorBoundary } from "./dialog-error-boundary";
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
  createOrgUnitAction,
  updateOrgUnitAction,
} from "@/lib/people/ui-org-actions";
import {
  buildOrgParentOptions,
  translateOrganizationFieldError,
} from "./helpers";
import {
  ORG_UNIT_TYPE_VALUES,
  orgUnitFormSchema,
  resolveOrganizationActionError,
  type OrgUnitFormValues,
} from "./schemas";
import type { CompanyOption, OrgUnitRef, OrgUnitView } from "./types";

type Translate = (key: string) => string;

export function OrgUnitDialog({
  mode,
  unit,
  companies,
  unitRefs,
}: {
  mode: "create" | "edit";
  unit?: OrgUnitView;
  companies: CompanyOption[];
  unitRefs: OrgUnitRef[];
}) {
  const router = useRouter();
  const t = useTranslations("organization.unitDialog");
  const tOrg = useTranslations("organization");
  const tEnums = useTranslations("organization.enums");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<OrgUnitFormValues>({
    resolver: zodResolver(orgUnitFormSchema),
    defaultValues:
      mode === "edit" && unit
        ? {
            companyId: unit.companyId,
            parentId: unit.parentId,
            type: unit.type,
            name: unit.name,
            code: unit.code,
          }
        : {
            companyId: companies[0]?.id ?? "",
            parentId: null,
            type: "DEPARTMENT",
            name: "",
            code: "",
          },
  });
  const companyId =
    useWatch({ control: form.control, name: "companyId" }) ??
    companies[0]?.id ??
    "";
  const parentId = useWatch({ control: form.control, name: "parentId" });
  const unitType = useWatch({ control: form.control, name: "type" });
  const parentOptions = useMemo(
    () =>
      buildOrgParentOptions(
        unitRefs,
        companyId,
        mode === "edit" ? unit?.orgUnitId : undefined,
      ),
    [unitRefs, companyId, mode, unit],
  );
  const fieldError = (message?: string) =>
    translateOrganizationFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );

  const createHook = useAction(createOrgUnitAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.unitCreated"));
      form.reset({
        companyId: companies[0]?.id ?? "",
        parentId: null,
        type: "DEPARTMENT",
        name: "",
        code: "",
      });
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateOrgUnitAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.unitUpdated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;

  function onSubmit(values: OrgUnitFormValues) {
    setFormError(null);
    if (mode === "edit" && unit) {
      updateHook.execute({ orgUnitId: unit.orgUnitId, ...values });
      return;
    }
    createHook.execute(values);
  }

  const title = mode === "create" ? t("createTitle") : t("editTitle");
  const description =
    mode === "create" ? t("createDescription") : t("editDescription");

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
          <Button type="button" size="sm">
            <PlusIcon />
            {tOrg("tree.create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("sections.placement")}>
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`org-unit-company-${mode}`}>
                    {t("company")}
                  </FieldLabel>
                  <Select
                    value={companyId}
                    disabled={mode === "edit"}
                    onValueChange={(value) => {
                      form.setValue("companyId", value, {
                        shouldValidate: true,
                      });
                      form.setValue("parentId", null);
                    }}
                  >
                    <SelectTrigger
                      id={`org-unit-company-${mode}`}
                      className="w-full"
                    >
                      <SelectValue placeholder={t("companyPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.code} · {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.companyId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.type}>
                  <FieldLabel htmlFor={`org-unit-type-${mode}`}>
                    {t("type")}
                  </FieldLabel>
                  <Select
                    value={unitType}
                    onValueChange={(value) =>
                      form.setValue(
                        "type",
                        value as OrgUnitFormValues["type"],
                        {
                          shouldValidate: true,
                        },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`org-unit-type-${mode}`}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ORG_UNIT_TYPE_VALUES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {tEnums(`orgUnitTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.type?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.parentId}>
                  <FieldLabel htmlFor={`org-unit-parent-${mode}`}>
                    {t("parent")}
                  </FieldLabel>
                  <Select
                    value={parentId ?? "none"}
                    onValueChange={(value) =>
                      form.setValue(
                        "parentId",
                        value === "none" ? null : value,
                        {
                          shouldValidate: true,
                        },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`org-unit-parent-${mode}`}
                      className="w-full"
                    >
                      <SelectValue placeholder={t("parentNone")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("parentNone")}</SelectItem>
                      {parentOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.depth > 0
                            ? `${"— ".repeat(option.depth)}${option.label}`
                            : option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.parentId?.message)}
                  </FieldError>
                  <p className="text-xs text-muted-foreground">
                    {t("parentHint")}
                  </p>
                </Field>
              </FormSection>
              <FormSection title={t("sections.identity")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.code}>
                    <FieldLabel htmlFor={`org-unit-code-${mode}`}>
                      {t("code")}
                    </FieldLabel>
                    <Input
                      id={`org-unit-code-${mode}`}
                      aria-invalid={!!form.formState.errors.code}
                      {...form.register("code")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.code?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.name}>
                    <FieldLabel htmlFor={`org-unit-name-${mode}`}>
                      {t("name")}
                    </FieldLabel>
                    <Input
                      id={`org-unit-name-${mode}`}
                      aria-invalid={!!form.formState.errors.name}
                      {...form.register("name")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.name?.message)}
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
              {mode === "create" ? t("submitCreate") : t("submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
