import Link from "next/link";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@x1nx3r/altics-react-icons";
import {
  WORKFLOW_DEFINITION_TYPES,
  type WorkflowDefinitionAdminRow,
  type WorkflowDefinitionConfigValue,
  type WorkflowDefinitionTypeValue,
} from "@/components/admin/workflow-definition-helpers";
import { WorkflowDefinitionForm } from "@/components/admin/workflow-definition-form";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  listWorkflowDefinitionAdminOptions,
  listWorkflowDefinitions,
  parseWorkflowDefinitionConfig,
} from "@/lib/workflow";

function parseDefinitionConfig(
  raw: unknown,
): WorkflowDefinitionConfigValue | null {
  try {
    const parsed = parseWorkflowDefinitionConfig(raw);
    return {
      steps: parsed.steps.map((step) => ({
        key: step.key,
        mode: step.mode,
        approverSource: step.approverSource,
        ...(step.roleCode !== undefined ? { roleCode: step.roleCode } : {}),
        ...(step.userId !== undefined ? { userId: step.userId } : {}),
        ...(step.assigneeStrategy !== undefined
          ? { assigneeStrategy: step.assigneeStrategy }
          : {}),
        ...(step.slaHours !== undefined ? { slaHours: step.slaHours } : {}),
        ...(step.escalateAfterHours !== undefined
          ? { escalateAfterHours: step.escalateAfterHours }
          : {}),
        ...(step.escalationRoleCode !== undefined
          ? { escalationRoleCode: step.escalationRoleCode }
          : {}),
      })),
      allowSelfApproval: parsed.allowSelfApproval,
      ...(parsed.scopeCompanyId !== undefined
        ? { scopeCompanyId: parsed.scopeCompanyId }
        : {}),
    };
  } catch {
    return null;
  }
}

export default async function WorkflowDefinitionPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const actor = await requireActor();
  if (!can(actor, "hris.workflow.config")) {
    redirect("/403");
  }
  const { type } = await params;
  if (!(WORKFLOW_DEFINITION_TYPES as readonly string[]).includes(type)) {
    notFound();
  }
  const workflowType = type as WorkflowDefinitionTypeValue;
  const [definitions, options, t, tApprovals, tCommon] = await Promise.all([
    listWorkflowDefinitions(actor),
    listWorkflowDefinitionAdminOptions(actor),
    getTranslations("admin.workflows"),
    getTranslations("approvals"),
    getTranslations("common"),
  ]);
  const history = definitions.filter((row) => row.type === workflowType);
  const activeRow = history.find((row) => row.active) ?? null;
  const activeConfig = activeRow
    ? parseDefinitionConfig(activeRow.config)
    : null;
  let fallbackConfig: WorkflowDefinitionConfigValue | null = null;
  for (const row of history) {
    const config = parseDefinitionConfig(row.config);
    if (config && config.steps.length > 0) {
      fallbackConfig = config;
      break;
    }
  }
  const current: WorkflowDefinitionAdminRow = {
    type: workflowType,
    active:
      activeRow && activeConfig
        ? {
            id: activeRow.id,
            version: activeRow.version,
            updatedAt: activeRow.updatedAt.toISOString(),
            config: activeConfig,
          }
        : null,
    fallbackConfig,
    versionCount: history.length,
  };
  const typeLabel = tApprovals(`types.${workflowType}` as never);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={typeLabel}
        description={t(`descriptions.${workflowType}` as never)}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={"/admin/workflows" as Route}>
              <ArrowLeftIcon />
              {tCommon("back")}
            </Link>
          </Button>
        }
      />
      <WorkflowDefinitionForm
        row={current}
        companies={options.companies}
        users={options.users}
        roles={options.roles}
      />
    </div>
  );
}
