import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { ArchiveButton } from "./archive-dialogs";
import { OrgUnitDialog } from "./org-unit-dialog";
import type { CompanyOption, OrgUnitRef, OrgUnitView } from "./types";

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

function OrgTreeNodeItem({
  node,
  canManage,
  companies,
  unitRefs,
  t,
  tEnums,
}: {
  node: OrgUnitView;
  canManage: boolean;
  companies: CompanyOption[];
  unitRefs: OrgUnitRef[];
  t: Translate;
  tEnums: Translate;
}) {
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{node.name}</span>
            <Badge variant="outline" className="font-mono">
              {node.code}
            </Badge>
            <Badge variant="secondary">
              {tEnums(`orgUnitTypes.${node.type}`)}
            </Badge>
            {node.status !== "ACTIVE" ? (
              <Badge variant="outline">
                {tEnums(`statuses.${node.status}`)}
              </Badge>
            ) : null}
          </div>
          <span className="text-xs text-muted-foreground">
            {t("tree.occupancy", { count: node.occupancyCount })}
          </span>
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <OrgUnitDialog
              mode="edit"
              unit={node}
              companies={companies}
              unitRefs={unitRefs}
            />
            {node.status === "ACTIVE" ? (
              <ArchiveButton
                target={{
                  kind: "unit",
                  id: node.orgUnitId,
                  name: node.name,
                }}
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {node.children.length > 0 ? (
        <ul className="ml-4 flex flex-col gap-3 border-l border-border pl-4">
          {node.children.map((child) => (
            <OrgTreeNodeItem
              key={child.orgUnitId}
              node={child}
              canManage={canManage}
              companies={companies}
              unitRefs={unitRefs}
              t={t}
              tEnums={tEnums}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export async function OrgTree({
  nodes,
  canManage,
  companies,
  unitRefs,
}: {
  nodes: OrgUnitView[];
  canManage: boolean;
  companies: CompanyOption[];
  unitRefs: OrgUnitRef[];
}) {
  const t = (await getTranslations("organization")) as unknown as Translate;
  const tEnums = (await getTranslations(
    "organization.enums",
  )) as unknown as Translate;

  if (nodes.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("tree.empty")}</EmptyTitle>
          <EmptyDescription>{t("tree.emptyHelper")}</EmptyDescription>
        </EmptyHeader>
        {canManage && companies.length > 0 ? (
          <EmptyContent>
            <OrgUnitDialog
              mode="create"
              companies={companies}
              unitRefs={unitRefs}
            />
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {canManage && companies.length > 0 ? (
        <div className="flex justify-end">
          <OrgUnitDialog
            mode="create"
            companies={companies}
            unitRefs={unitRefs}
          />
        </div>
      ) : null}
      <ul className="flex flex-col gap-3">
        {nodes.map((node) => (
          <OrgTreeNodeItem
            key={node.orgUnitId}
            node={node}
            canManage={canManage}
            companies={companies}
            unitRefs={unitRefs}
            t={t}
            tEnums={tEnums}
          />
        ))}
      </ul>
    </div>
  );
}
