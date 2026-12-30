"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  PlusIcon,
  Settings02Icon,
  Trash02Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useLocale, useTranslations } from "next-intl";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
  type UseFormReturn,
} from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Switch } from "@/components/ui/switch";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import { saveWorkflowDefinitionAction } from "@/lib/workflow/actions";
import {
  WORKFLOW_APPROVER_SOURCES,
  WORKFLOW_STEP_MODES,
  buildWorkflowConfigPayload,
  emptyWorkflowStep,
  formValuesFromDefinition,
  workflowFormSchema,
  type WorkflowConfigStep,
  type WorkflowDefinitionAdminRow,
  type WorkflowFormValues,
} from "./workflow-definition-helpers";

export type WorkflowCompanyOption = {
  id: string;
  code: string;
  name: string;
};

export type WorkflowUserOption = {
  id: string;
  name: string;
  email: string;
};

export type WorkflowRoleOption = {
  code: string;
  name: string;
  kind: string;
};

type Translate = (key: string) => string;

function stepApproverLabel(
  step: WorkflowConfigStep,
  t: Translate,
  roles: readonly WorkflowRoleOption[],
  users: readonly WorkflowUserOption[],
): string {
  if (step.approverSource === "MANAGER") return t("sources.MANAGER");
  if (step.approverSource === "ROLE") {
    const role = roles.find((item) => item.code === step.roleCode);
    return role ? `${role.name} (${role.code})` : (step.roleCode ?? "—");
  }
  const user = users.find((item) => item.id === step.userId);
  return user ? `${user.name} (${user.email})` : (step.userId ?? "—");
}

export function WorkflowDefinitionsManager({
  rows,
  companies,
  users,
  roles,
}: {
  rows: readonly WorkflowDefinitionAdminRow[];
  companies: readonly WorkflowCompanyOption[];
  users: readonly WorkflowUserOption[];
  roles: readonly WorkflowRoleOption[];
}) {
  const tApprovals = useTranslations("approvals");
  const t = useTranslations("admin.workflows");
  const locale = useLocale();
  const dateFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { dateStyle: "medium", timeStyle: "short", timeZone: APP_TIME_ZONE },
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {rows.map((row) => {
        const active = row.active;
        const steps = active?.config.steps ?? [];
        const typeLabel = tApprovals(
          `types.${row.type}` as unknown as Parameters<typeof tApprovals>[0],
        );
        return (
          <Card key={row.type}>
            <CardHeader className="gap-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <CardTitle className="text-base">{typeLabel}</CardTitle>
                  <CardDescription>
                    {t(`descriptions.${row.type}` as Parameters<typeof t>[0])}
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    !active || steps.length === 0 ? "outline" : "default"
                  }
                  className="shrink-0"
                >
                  {!active
                    ? t("notConfigured")
                    : steps.length === 0
                      ? t("autoApprove")
                      : t("approvalRequired")}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!active ? (
                <p className="text-sm text-muted-foreground">
                  {t("notConfiguredHint")}
                </p>
              ) : steps.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("autoApproveHint")}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <ol className="flex flex-wrap items-center gap-1.5 text-sm">
                    {steps.map((step, index) => (
                      <li
                        key={`${row.type}-${index}`}
                        className="flex items-center gap-1.5"
                      >
                        {index > 0 ? (
                          <span aria-hidden className="text-muted-foreground">
                            →
                          </span>
                        ) : null}
                        <span className="rounded-lg border border-border px-2 py-1">
                          {stepApproverLabel(
                            step,
                            t as unknown as Translate,
                            roles,
                            users,
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-xs text-muted-foreground">
                    {t("stepsDetail", {
                      count: steps.length,
                      selfApproval: active.config.allowSelfApproval
                        ? t("selfApprovalAllowed")
                        : t("selfApprovalBlocked"),
                    })}
                  </p>
                </div>
              )}
              {active ? (
                <p className="text-xs text-muted-foreground">
                  {t("versionInfo", {
                    version: active.version,
                    date: dateFormatter.format(new Date(active.updatedAt)),
                  })}
                </p>
              ) : null}
              <div>
                <WorkflowDefinitionDialog
                  row={row}
                  companies={companies}
                  users={users}
                  roles={roles}
                />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function WorkflowDefinitionDialog({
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
  const [open, setOpen] = useState(false);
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
      setOpen(false);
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

  function handleOpenChange(next: boolean) {
    if (next) {
      form.reset(formValuesFromDefinition(row));
      setFormError(null);
    }
    setOpen(next);
  }

  function onSubmit(values: WorkflowFormValues) {
    setFormError(null);
    execute({
      type: row.type,
      config: buildWorkflowConfigPayload(values),
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleOpenChange(true)}
      >
        <Settings02Icon />
        {t("configure")}
      </Button>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("dialogTitle", { type: typeLabel })}</DialogTitle>
          <DialogDescription>{t("dialogDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <Field>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="workflow-require-approval">
                    {t("requireApproval")}
                  </FieldLabel>
                  <FieldDescription>
                    {t("requireApprovalHint")}
                  </FieldDescription>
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
            {requireApproval ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">
                      {t("stepsTitle")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t("stepsHint")}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append(emptyWorkflowStep())}
                  >
                    <PlusIcon />
                    {t("addStep")}
                  </Button>
                </div>
                {stepsError ? <FieldError>{stepsError}</FieldError> : null}
                {fields.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("noSteps")}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {fields.map((field, index) => (
                      <WorkflowStepEditor
                        key={field.id}
                        index={index}
                        form={form}
                        roles={roles}
                        users={users}
                        canRemove={fields.length > 1}
                        onRemove={() => remove(index)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("autoApproveHint")}
              </p>
            )}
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
                      <SelectTrigger
                        id="workflow-scope-company"
                        className="w-full"
                      >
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
            <p className="text-xs text-muted-foreground">
              {t("dialogScopeNote")}
            </p>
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
              {isPending ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function WorkflowStepEditor({
  index,
  form,
  roles,
  users,
  canRemove,
  onRemove,
}: {
  index: number;
  form: UseFormReturn<WorkflowFormValues>;
  roles: readonly WorkflowRoleOption[];
  users: readonly WorkflowUserOption[];
  canRemove: boolean;
  onRemove: () => void;
}) {
  const t = useTranslations("admin.workflows");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const fieldError = (message?: string) => {
    if (!message) return undefined;
    if (message.startsWith("validation.")) {
      return translateFieldError(message, tValidation as unknown as Translate);
    }
    return (tAll as unknown as Translate)(message);
  };
  const approverSource = useWatch({
    control: form.control,
    name: `steps.${index}.approverSource` as FieldPath<WorkflowFormValues>,
  });
  const errors = form.formState.errors.steps?.[index];
  const prefix = `workflow-step-${index}`;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">
          {t("stepNumber", { number: index + 1 })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onRemove}
          disabled={!canRemove}
          aria-label={t("removeStep")}
          title={t("removeStep")}
        >
          <Trash02Icon />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field data-invalid={!!errors?.key}>
          <FieldLabel htmlFor={`${prefix}-key`}>{t("fields.key")}</FieldLabel>
          <Input
            id={`${prefix}-key`}
            aria-invalid={!!errors?.key}
            placeholder={t("fields.keyPlaceholder")}
            {...form.register(`steps.${index}.key`)}
          />
          <FieldDescription>{t("fields.keyHint")}</FieldDescription>
          <FieldError>{fieldError(errors?.key?.message)}</FieldError>
        </Field>
        <Field data-invalid={!!errors?.mode}>
          <FieldLabel htmlFor={`${prefix}-mode`}>{t("fields.mode")}</FieldLabel>
          <Controller
            control={form.control}
            name={`steps.${index}.mode`}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${prefix}-mode`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKFLOW_STEP_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {t(`modes.${mode}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError>{fieldError(errors?.mode?.message)}</FieldError>
        </Field>
        <Field data-invalid={!!errors?.approverSource}>
          <FieldLabel htmlFor={`${prefix}-source`}>
            {t("fields.approverSource")}
          </FieldLabel>
          <Controller
            control={form.control}
            name={`steps.${index}.approverSource`}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${prefix}-source`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKFLOW_APPROVER_SOURCES.map((source) => (
                    <SelectItem key={source} value={source}>
                      {t(`sources.${source}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError>{fieldError(errors?.approverSource?.message)}</FieldError>
        </Field>
        {approverSource === "ROLE" ? (
          <Field data-invalid={!!errors?.roleCode}>
            <FieldLabel htmlFor={`${prefix}-role`}>
              {t("fields.role")}
            </FieldLabel>
            <Controller
              control={form.control}
              name={`steps.${index}.roleCode`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={`${prefix}-role`} className="w-full">
                    <SelectValue placeholder={t("fields.rolePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role.code} value={role.code}>
                        {role.name} ({role.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError>{fieldError(errors?.roleCode?.message)}</FieldError>
          </Field>
        ) : null}
        {approverSource === "USER" ? (
          <Field data-invalid={!!errors?.userId}>
            <FieldLabel htmlFor={`${prefix}-user`}>
              {t("fields.user")}
            </FieldLabel>
            <Controller
              control={form.control}
              name={`steps.${index}.userId`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id={`${prefix}-user`} className="w-full">
                    <SelectValue placeholder={t("fields.userPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} ({user.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError>{fieldError(errors?.userId?.message)}</FieldError>
          </Field>
        ) : null}
        <Field data-invalid={!!errors?.slaHours}>
          <FieldLabel htmlFor={`${prefix}-sla`}>
            {t("fields.slaHours")}
          </FieldLabel>
          <Input
            id={`${prefix}-sla`}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            aria-invalid={!!errors?.slaHours}
            {...form.register(`steps.${index}.slaHours`)}
          />
          <FieldError>{fieldError(errors?.slaHours?.message)}</FieldError>
        </Field>
        <Field data-invalid={!!errors?.escalateAfterHours}>
          <FieldLabel htmlFor={`${prefix}-escalate`}>
            {t("fields.escalateAfterHours")}
          </FieldLabel>
          <Input
            id={`${prefix}-escalate`}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            aria-invalid={!!errors?.escalateAfterHours}
            {...form.register(`steps.${index}.escalateAfterHours`)}
          />
          <FieldError>
            {fieldError(errors?.escalateAfterHours?.message)}
          </FieldError>
        </Field>
        <Field data-invalid={!!errors?.escalationRoleCode}>
          <FieldLabel htmlFor={`${prefix}-escalation-role`}>
            {t("fields.escalationRole")}
          </FieldLabel>
          <Controller
            control={form.control}
            name={`steps.${index}.escalationRoleCode`}
            render={({ field }) => (
              <Select
                value={field.value || "none"}
                onValueChange={(next) =>
                  field.onChange(next === "none" ? "" : next)
                }
              >
                <SelectTrigger
                  id={`${prefix}-escalation-role`}
                  className="w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {t("fields.escalationRoleNone")}
                  </SelectItem>
                  {roles.map((role) => (
                    <SelectItem key={role.code} value={role.code}>
                      {role.name} ({role.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError>
            {fieldError(errors?.escalationRoleCode?.message)}
          </FieldError>
        </Field>
      </div>
    </div>
  );
}
