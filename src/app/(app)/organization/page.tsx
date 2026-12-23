import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArchiveButton } from "@/components/organization/archive-dialogs";
import {
  annotateOrgTree,
  flattenOrgTreeForSelect,
  parseMasterTypeParam,
  parseOrganizationTab,
} from "@/components/organization/helpers";
import { MasterDialog } from "@/components/organization/master-dialog";
import { MasterTypeFilter } from "@/components/organization/master-type-filter";
import { OrganizationTabs } from "@/components/organization/organization-tabs";
import { OrgTree } from "@/components/organization/org-tree";
import { PositionDialog } from "@/components/organization/position-dialog";
import {
  listOrganizationCompanies,
  listOrganizationUnitRefs,
} from "@/components/organization/queries";
import type {
  CompanyOption,
  MasterTypeValue,
  MasterValueOption,
  OrgUnitRef,
  PositionRowView,
  PositionStatusValue,
} from "@/components/organization/types";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireActor } from "@/lib/identity/actor";
import { can } from "@/lib/identity/authorize";
import {
  getOrgTree,
  listMasterValues,
  listPositions,
  type OrgTreeNode,
  type PositionSummary,
} from "@/lib/people/org-queries";
import type { MasterValue } from "@/generated/prisma/client";

type SearchParams = Record<string, string | string[] | undefined>;

function toMasterOption(value: MasterValue): MasterValueOption {
  return {
    id: value.id,
    type: value.type as MasterTypeValue,
    code: value.code,
    name: value.name,
    rank: value.rank,
    description: value.description,
    parentId: value.parentId,
    active: value.active,
  };
}

function statusVariant(status: PositionStatusValue) {
  if (status === "ACTIVE") return "default" as const;
  if (status === "ARCHIVED") return "secondary" as const;
  return "outline" as const;
}

export default async function OrganizationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const [actor, params] = await Promise.all([requireActor(), searchParams]);
  if (!can(actor, "hris.org.read")) {
    redirect("/403");
  }
  const tab = parseOrganizationTab(params.tab);
  const canReadPositions = can(actor, "hris.position.read");
  const canReadMasters = can(actor, "hris.master.read");
  if (
    (tab === "positions" && !canReadPositions) ||
    (tab === "masters" && !canReadMasters)
  ) {
    redirect("/403");
  }
  const canManageOrg = can(actor, "hris.org.manage");
  const canManagePositions = can(actor, "hris.position.manage");
  const canManageMasters = can(actor, "hris.master.manage");

  const [t, tAll, tEnums] = await Promise.all([
    getTranslations("organization"),
    getTranslations(),
    getTranslations("organization.enums"),
  ]);

  let tree: OrgTreeNode[] = [];
  let companies: CompanyOption[] = [];
  let unitRefs: OrgUnitRef[] = [];
  let positions: PositionSummary[] = [];
  let jobFamilies: MasterValue[] = [];
  let levels: MasterValue[] = [];
  let grades: MasterValue[] = [];
  let masterRows: MasterValueOption[] = [];
  let masterType: MasterTypeValue = parseMasterTypeParam(params.type);

  if (tab === "tree") {
    tree = await getOrgTree(actor);
    if (canManageOrg) {
      [companies, unitRefs] = await Promise.all([
        listOrganizationCompanies(actor),
        listOrganizationUnitRefs(actor),
      ]);
    }
  } else if (tab === "positions") {
    tree = await getOrgTree(actor);
    positions = await listPositions(actor);
    if (canReadMasters) {
      [jobFamilies, levels, grades] = await Promise.all([
        listMasterValues(actor, { type: "JOB_FAMILY" }),
        listMasterValues(actor, { type: "LEVEL" }),
        listMasterValues(actor, { type: "GRADE" }),
      ]);
    }
  } else {
    masterType = parseMasterTypeParam(params.type);
    const values = await listMasterValues(actor, { type: masterType });
    masterRows = values.map(toMasterOption);
  }

  const orgUnitOptions = flattenOrgTreeForSelect(tree);
  const orgUnitLabelById = new Map(
    orgUnitOptions.map((option) => [option.id, option.label]),
  );
  const masterLabelById = new Map(
    [...jobFamilies, ...levels, ...grades].map((value) => [
      value.id,
      value.name,
    ]),
  );
  const activeMasterOptions = (values: MasterValue[]) =>
    values.map(toMasterOption).filter((value) => value.active);
  const positionRows: PositionRowView[] = positions.map((position) => ({
    positionId: position.positionId,
    title: position.title,
    orgUnitId: position.orgUnitId,
    jobFamilyId: position.jobFamilyId,
    levelId: position.levelId,
    gradeId: position.gradeId,
    status: position.status as PositionStatusValue,
    occupancyCount: position.occupancyCount,
  }));
  const masterNameById = new Map(
    masterRows.map((value) => [value.id, `${value.name} (${value.code})`]),
  );
  const tabs = [
    { value: "tree" as const, label: t("tabs.tree") },
    ...(canReadPositions
      ? [{ value: "positions" as const, label: t("tabs.positions") }]
      : []),
    ...(canReadMasters
      ? [{ value: "masters" as const, label: t("tabs.masters") }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <OrganizationTabs tab={tab} tabs={tabs} />

      {tab === "tree" ? (
        <OrgTree
          nodes={annotateOrgTree(tree, unitRefs)}
          canManage={canManageOrg}
          companies={companies}
          unitRefs={unitRefs}
        />
      ) : null}

      {tab === "positions" ? (
        <div className="flex flex-col gap-4">
          {positionRows.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("positions.empty")}</EmptyTitle>
                <EmptyDescription>
                  {t("positions.emptyHelper")}
                </EmptyDescription>
              </EmptyHeader>
              {canManagePositions ? (
                <EmptyContent>
                  <PositionDialog
                    mode="create"
                    orgUnits={orgUnitOptions}
                    jobFamilies={activeMasterOptions(jobFamilies)}
                    levels={activeMasterOptions(levels)}
                    grades={activeMasterOptions(grades)}
                  />
                </EmptyContent>
              ) : null}
            </Empty>
          ) : (
            <>
              {canManagePositions ? (
                <div className="flex justify-end">
                  <PositionDialog
                    mode="create"
                    orgUnits={orgUnitOptions}
                    jobFamilies={activeMasterOptions(jobFamilies)}
                    levels={activeMasterOptions(levels)}
                    grades={activeMasterOptions(grades)}
                  />
                </div>
              ) : null}
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("positions.columns.title")}</TableHead>
                      <TableHead>{t("positions.columns.orgUnit")}</TableHead>
                      <TableHead>{t("positions.columns.jobFamily")}</TableHead>
                      <TableHead>{t("positions.columns.level")}</TableHead>
                      <TableHead>{t("positions.columns.grade")}</TableHead>
                      <TableHead>{t("positions.columns.status")}</TableHead>
                      <TableHead>{t("positions.columns.occupancy")}</TableHead>
                      {canManagePositions ? (
                        <TableHead className="text-right">
                          {tAll("common.actions")}
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {positionRows.map((position) => (
                      <TableRow key={position.positionId}>
                        <TableCell className="font-medium">
                          {position.title}
                        </TableCell>
                        <TableCell className="text-sm">
                          {position.orgUnitId
                            ? (orgUnitLabelById.get(position.orgUnitId) ?? "—")
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {position.jobFamilyId
                            ? (masterLabelById.get(position.jobFamilyId) ?? "—")
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {position.levelId
                            ? (masterLabelById.get(position.levelId) ?? "—")
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {position.gradeId
                            ? (masterLabelById.get(position.gradeId) ?? "—")
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(position.status)}>
                            {tEnums(`statuses.${position.status}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {t("positions.occupancyValue", {
                            count: position.occupancyCount,
                          })}
                        </TableCell>
                        {canManagePositions ? (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <PositionDialog
                                mode="edit"
                                position={position}
                                orgUnits={orgUnitOptions}
                                jobFamilies={activeMasterOptions(jobFamilies)}
                                levels={activeMasterOptions(levels)}
                                grades={activeMasterOptions(grades)}
                              />
                              {position.status !== "ARCHIVED" ? (
                                <ArchiveButton
                                  target={{
                                    kind: "position",
                                    id: position.positionId,
                                    name: position.title,
                                  }}
                                />
                              ) : null}
                            </div>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      ) : null}

      {tab === "masters" ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <MasterTypeFilter value={masterType} />
            {canManageMasters ? (
              <MasterDialog
                key={masterType}
                mode="create"
                type={masterType}
                values={masterRows}
              />
            ) : null}
          </div>
          {masterRows.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("masters.empty")}</EmptyTitle>
                <EmptyDescription>{t("masters.emptyHelper")}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("masters.columns.code")}</TableHead>
                    <TableHead>{t("masters.columns.name")}</TableHead>
                    <TableHead>{t("masters.columns.rank")}</TableHead>
                    <TableHead>{t("masters.columns.parent")}</TableHead>
                    <TableHead>{t("masters.columns.description")}</TableHead>
                    <TableHead>{t("masters.columns.status")}</TableHead>
                    {canManageMasters ? (
                      <TableHead className="text-right">
                        {tAll("common.actions")}
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {masterRows.map((master) => (
                    <TableRow key={master.id}>
                      <TableCell className="font-mono text-xs">
                        {master.code}
                      </TableCell>
                      <TableCell className="font-medium">
                        {master.name}
                      </TableCell>
                      <TableCell className="text-sm">
                        {master.rank ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {master.parentId
                          ? (masterNameById.get(master.parentId) ?? "—")
                          : "—"}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {master.description ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={master.active ? "default" : "secondary"}
                        >
                          {master.active
                            ? tEnums(`statuses.ACTIVE`)
                            : tEnums(`statuses.ARCHIVED`)}
                        </Badge>
                      </TableCell>
                      {canManageMasters ? (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <MasterDialog
                              key={`${masterType}-${master.id}`}
                              mode="edit"
                              type={masterType}
                              master={master}
                              values={masterRows}
                            />
                            {master.active ? (
                              <ArchiveButton
                                target={{
                                  kind: "master",
                                  id: master.id,
                                  name: master.name,
                                }}
                              />
                            ) : null}
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
