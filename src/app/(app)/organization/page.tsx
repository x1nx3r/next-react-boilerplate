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
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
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
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery } from "@/lib/table/query";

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
  const positionColumns: DataTableColumn<PositionRowView>[] = [
    {
      key: "title",
      header: t("positions.columns.title"),
      type: "text",
      sortKey: "title",
      className: "font-medium",
      render: (position) => position.title,
    },
    {
      key: "orgUnit",
      header: t("positions.columns.orgUnit"),
      type: "text",
      sortKey: "orgUnit",
      render: (position) =>
        position.orgUnitId
          ? (orgUnitLabelById.get(position.orgUnitId) ?? "—")
          : "—",
    },
    {
      key: "jobFamily",
      header: t("positions.columns.jobFamily"),
      type: "text",
      sortKey: "jobFamily",
      render: (position) =>
        position.jobFamilyId
          ? (masterLabelById.get(position.jobFamilyId) ?? "—")
          : "—",
    },
    {
      key: "level",
      header: t("positions.columns.level"),
      type: "text",
      sortKey: "level",
      render: (position) =>
        position.levelId ? (masterLabelById.get(position.levelId) ?? "—") : "—",
    },
    {
      key: "grade",
      header: t("positions.columns.grade"),
      type: "text",
      sortKey: "grade",
      render: (position) =>
        position.gradeId ? (masterLabelById.get(position.gradeId) ?? "—") : "—",
    },
    {
      key: "status",
      header: t("positions.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["ACTIVE", "INACTIVE", "ARCHIVED"] as const).map((value) => ({
          value,
          label: tEnums(`statuses.${value}`),
        })),
      },
      render: (position) => (
        <Badge variant={statusVariant(position.status)}>
          {tEnums(`statuses.${position.status}`)}
        </Badge>
      ),
    },
    {
      key: "occupancy",
      header: t("positions.columns.occupancy"),
      type: "number",
      sortKey: "occupancyCount",
      align: "right",
      render: (position) =>
        t("positions.occupancyValue", { count: position.occupancyCount }),
    },
  ];
  if (canManagePositions) {
    positionColumns.push({
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (position) => (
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
      ),
    });
  }
  const positionQuery = parseTableQuery(params, positionColumns);
  const filteredPositions = filterAndSortTableRows(positionRows, {
    query: positionQuery,
    columns: positionColumns,
    getValue: (position, key) => {
      switch (key) {
        case "title":
          return position.title;
        case "orgUnit":
          return position.orgUnitId
            ? (orgUnitLabelById.get(position.orgUnitId) ?? "—")
            : "—";
        case "jobFamily":
          return position.jobFamilyId
            ? (masterLabelById.get(position.jobFamilyId) ?? "—")
            : "—";
        case "level":
          return position.levelId
            ? (masterLabelById.get(position.levelId) ?? "—")
            : "—";
        case "grade":
          return position.gradeId
            ? (masterLabelById.get(position.gradeId) ?? "—")
            : "—";
        case "status":
          return position.status;
        case "occupancy":
        case "occupancyCount":
          return position.occupancyCount;
        default:
          return null;
      }
    },
  });
  const masterColumns: DataTableColumn<MasterValueOption>[] = [
    {
      key: "code",
      header: t("masters.columns.code"),
      type: "code",
      sortKey: "code",
      className: "font-mono text-xs",
      render: (master) => master.code,
    },
    {
      key: "name",
      header: t("masters.columns.name"),
      type: "text",
      sortKey: "name",
      className: "font-medium",
      render: (master) => master.name,
    },
    {
      key: "rank",
      header: t("masters.columns.rank"),
      type: "number",
      sortKey: "rank",
      render: (master) => master.rank ?? "—",
    },
    {
      key: "parent",
      header: t("masters.columns.parent"),
      type: "text",
      sortKey: "parent",
      render: (master) =>
        master.parentId ? (masterNameById.get(master.parentId) ?? "—") : "—",
    },
    {
      key: "description",
      header: t("masters.columns.description"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs truncate",
      render: (master) => master.description ?? "—",
    },
    {
      key: "status",
      header: t("masters.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: (["ACTIVE", "ARCHIVED"] as const).map((value) => ({
          value,
          label: tEnums(`statuses.${value}`),
        })),
      },
      render: (master) => (
        <Badge variant={master.active ? "default" : "secondary"}>
          {master.active
            ? tEnums(`statuses.ACTIVE`)
            : tEnums(`statuses.ARCHIVED`)}
        </Badge>
      ),
    },
  ];
  if (canManageMasters) {
    masterColumns.push({
      key: "actions",
      header: tAll("common.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (master) => (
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
      ),
    });
  }
  const masterQuery = parseTableQuery(params, masterColumns);
  const filteredMasters = filterAndSortTableRows(masterRows, {
    query: masterQuery,
    columns: masterColumns,
    getValue: (master, key) => {
      switch (key) {
        case "code":
          return master.code;
        case "name":
          return master.name;
        case "rank":
          return master.rank;
        case "parent":
          return master.parentId
            ? (masterNameById.get(master.parentId) ?? "—")
            : "—";
        case "description":
          return master.description ?? "";
        case "status":
          return master.active ? "ACTIVE" : "ARCHIVED";
        default:
          return null;
      }
    },
  });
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
              <DataTable
                columns={positionColumns}
                rows={filteredPositions}
                rowKey={(position) => position.positionId}
                query={positionQuery}
                label={t("positions.columns.title")}
                resultCount={filteredPositions.length}
              />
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
            <DataTable
              columns={masterColumns}
              rows={filteredMasters}
              rowKey={(master) => master.id}
              query={masterQuery}
              label={t("masters.columns.name")}
              resultCount={filteredMasters.length}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
