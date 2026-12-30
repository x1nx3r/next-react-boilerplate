"use client";

import Link from "next/link";
import type { Route } from "next";
import { Settings02Icon, Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useLocale, useTranslations } from "next-intl";
import {
  Controller,
  useWatch,
  type FieldPath,
  type UseFormReturn,
} from "react-hook-form";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import {
  WORKFLOW_APPROVER_SOURCES,
  WORKFLOW_STEP_MODES,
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
  users,
  roles,
}: {
  rows: readonly WorkflowDefinitionAdminRow[];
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
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/workflows/${row.type}` as Route}>
                    <Settings02Icon />
                    {t("configure")}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export function WorkflowStepEditor({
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
