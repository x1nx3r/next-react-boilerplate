"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormPageActions, FormSection } from "@/components/common/form-section";
import { AddRowButton } from "@/components/common/repeatable-row-editor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Switch } from "@/components/ui/switch";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { saveWorkflowDefinitionAction } from "@/lib/workflow/actions";
import { WorkflowStepEditor } from "./workflow-definitions-manager";
import {
  buildWorkflowConfigPayload,
  emptyWorkflowStep,
  formValuesFromDefinition,
  workflowFormSchema,
  type WorkflowDefinitionAdminRow,
  type WorkflowFormValues,
} from "./workflow-definition-helpers";
import type {
  WorkflowCompanyOption,
  WorkflowRoleOption,
  WorkflowUserOption,
} from "./workflow-definitions-manager";

type Translate = (key: string) => string;

export function WorkflowDefinitionForm({
  row,
  companies,
  users,
  roles,
}: {
  row: WorkflowDefinitionAdminRow;
  companies: readonly WorkflowCompanyOption[];
  users: readonly WorkflowUserOption[];
  roles: readonly WorkflowRoleOption[];
}) {
  const t = useTranslations("admin.workflows");
  const tApprovals = useTranslations("approvals");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<WorkflowFormValues>({
    resolver: zodResolver(workflowFormSchema),
    defaultValues: formValuesFromDefinition(row),
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "steps",
  });
  const requireApproval =
    useWatch({ control: form.control, name: "requireApproval" }) ?? false;
  const fieldError = (message?: string) => {
    if (!message) return undefined;
    if (message.startsWith("validation.")) {
      return translateFieldError(message, tValidation as unknown as Translate);
    }
    return (tAll as unknown as Translate)(message);
  };
  const { execute, isPending } = useAction(saveWorkflowDefinitionAction, {
    onSuccess: () => {
      toast.success(t("messages.saved"));
      setFormError(null);
      router.push("/admin/workflows" as Route);
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as Translate)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });
  const typeLabel = tApprovals(
    `types.${row.type}` as unknown as Parameters<typeof tApprovals>[0],
  );
  const stepsError = fieldError(
    (form.formState.errors.steps as { message?: string } | undefined)?.message,
  );
  function onSubmit(values: WorkflowFormValues) {
    setFormError(null);
    execute({
      type: row.type,
      config: buildWorkflowConfigPayload(values),
    });
  }
  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormAlert message={formError} />
      <FormSection
        title={t("dialogTitle", { type: typeLabel })}
        description={t("dialogDescription")}
      >
        <Field>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="workflow-require-approval">
                {t("requireApproval")}
              </FieldLabel>
              <FieldDescription>{t("requireApprovalHint")}</FieldDescription>
            </div>
            <Controller
              control={form.control}
              name="requireApproval"
              render={({ field }) => (
                <Switch
                  id="workflow-require-approval"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            />
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="workflow-scope-company">
              {t("scopeCompany")}
            </FieldLabel>
            <Controller
              control={form.control}
              name="scopeCompanyId"
              render={({ field }) => (
                <Select
                  value={field.value || "all"}
                  onValueChange={(next) =>
                    field.onChange(next === "all" ? "" : next)
                  }
                >
                  <SelectTrigger id="workflow-scope-company" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("allCompanies")}</SelectItem>
                    {companies.map((company) => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.code} · {company.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldDescription>{t("scopeCompanyHint")}</FieldDescription>
          </Field>
          <Field>
            <div className="flex items-start gap-3 rounded-lg border border-border p-3">
              <Controller
                control={form.control}
                name="allowSelfApproval"
                render={({ field }) => (
                  <Checkbox
                    id="workflow-allow-self-approval"
                    checked={field.value}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                  />
                )}
              />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="workflow-allow-self-approval">
                  {t("allowSelfApproval")}
                </FieldLabel>
                <FieldDescription>
                  {t("allowSelfApprovalHint")}
                </FieldDescription>
              </div>
            </div>
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{t("dialogScopeNote")}</p>
      </FormSection>
      {requireApproval ? (
        <FormSection
          title={t("stepsTitle")}
          description={t("stepsHint")}
          actions={
            <AddRowButton onClick={() => append(emptyWorkflowStep())}>
              {t("addStep")}
            </AddRowButton>
          }
        >
          {stepsError ? <FieldError>{stepsError}</FieldError> : null}
          <FieldGroup className="gap-3">
            {fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noSteps")}</p>
            ) : (
              fields.map((field, index) => (
                <WorkflowStepEditor
                  key={field.id}
                  index={index}
                  form={form}
                  roles={roles}
                  users={users}
                  canRemove={fields.length > 1}
                  onRemove={() => remove(index)}
                />
              ))
            )}
          </FieldGroup>
        </FormSection>
      ) : (
        <FormSection>
          <p className="text-sm text-muted-foreground">
            {t("autoApproveHint")}
          </p>
        </FormSection>
      )}
      <FormPageActions className="-mx-4 border-t border-border sm:-mx-6">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href={"/admin/workflows" as Route}>
            {tAll("common.cancel")}
          </Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? <Spinner /> : null}
          {isPending ? t("saving") : t("save")}
        </Button>
      </FormPageActions>
    </form>
  );
}
