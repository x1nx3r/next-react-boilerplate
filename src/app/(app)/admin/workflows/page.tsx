import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import {
  WORKFLOW_DEFINITION_TYPES,
  type WorkflowDefinitionAdminRow,
  type WorkflowDefinitionConfigValue,
} from "@/components/admin/workflow-definition-helpers";
import { WorkflowDefinitionsManager } from "@/components/admin/workflow-definitions-manager";
import { PageHeader } from "@/components/common/page-header";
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

export default async function AdminWorkflowsPage() {
  const actor = await requireActor();
  if (!can(actor, "hris.workflow.config")) {
    redirect("/403");
  }
  const [definitions, options, t] = await Promise.all([
    listWorkflowDefinitions(actor),
    listWorkflowDefinitionAdminOptions(actor),
    getTranslations("admin.workflows"),
  ]);
  const rows: WorkflowDefinitionAdminRow[] = WORKFLOW_DEFINITION_TYPES.map(
    (type) => {
      const history = definitions.filter((row) => row.type === type);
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
      return {
        type,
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
    },
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <WorkflowDefinitionsManager
        rows={rows}
        companies={options.companies}
        users={options.users}
        roles={options.roles}
      />
    </div>
  );
}
