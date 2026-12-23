import { MASTER_TYPE_VALUES, ORGANIZATION_TAB_VALUES } from "./schemas";
import type {
  FlatOption,
  MasterTypeValue,
  MasterValueOption,
  OrgTreeSelectNode,
  OrgTreeSourceNode,
  OrgUnitRef,
  OrgUnitStatusValue,
  OrgUnitTypeValue,
  OrgUnitView,
  OrganizationTab,
} from "./types";

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function parseOrganizationTab(
  value: string | string[] | undefined,
): OrganizationTab {
  const candidate = firstValue(value).trim().toLowerCase();
  return (ORGANIZATION_TAB_VALUES as readonly string[]).includes(candidate)
    ? (candidate as OrganizationTab)
    : "tree";
}

export function parseMasterTypeParam(
  value: string | string[] | undefined,
): MasterTypeValue {
  const candidate = firstValue(value).trim().toUpperCase();
  return (MASTER_TYPE_VALUES as readonly string[]).includes(candidate)
    ? (candidate as MasterTypeValue)
    : "JOB_FAMILY";
}

export function buildOrganizationHref(
  tab: OrganizationTab,
  masterType?: MasterTypeValue,
): string {
  if (tab === "tree") return "/organization";
  if (tab === "positions") return "/organization?tab=positions";
  return masterType
    ? `/organization?tab=masters&type=${masterType}`
    : "/organization?tab=masters";
}

/** Depth-first flattening of the nested org tree for select inputs. */
export function flattenOrgTreeForSelect(
  nodes: readonly OrgTreeSelectNode[],
): FlatOption[] {
  const out: FlatOption[] = [];
  function walk(items: readonly OrgTreeSelectNode[], depth: number) {
    for (const item of items) {
      out.push({
        id: item.orgUnitId,
        label: `${item.name} (${item.code})`,
        depth,
      });
      walk(item.children, depth + 1);
    }
  }
  walk(nodes, 0);
  return out;
}

function sortByCodeAndName<T extends { code: string; name: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name),
  );
}

/**
 * Builds indented parent options for the selected company. When `excludeUnitId`
 * is given, that unit and every descendant are removed so a reparent can never
 * target the unit itself or form a cycle.
 */
export function buildOrgParentOptions(
  units: readonly OrgUnitRef[],
  companyId: string,
  excludeUnitId?: string | null,
): FlatOption[] {
  const scoped = units.filter((unit) => unit.companyId === companyId);
  const ids = new Set(scoped.map((unit) => unit.id));
  const childrenByParent = new Map<string, OrgUnitRef[]>();
  for (const unit of scoped) {
    if (!unit.parentId || !ids.has(unit.parentId)) continue;
    const siblings = childrenByParent.get(unit.parentId);
    if (siblings) siblings.push(unit);
    else childrenByParent.set(unit.parentId, [unit]);
  }
  const excluded = new Set<string>();
  if (excludeUnitId) {
    const stack = [excludeUnitId];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || excluded.has(current)) continue;
      excluded.add(current);
      for (const child of childrenByParent.get(current) ?? []) {
        stack.push(child.id);
      }
    }
  }
  const roots = sortByCodeAndName(
    scoped.filter((unit) => !unit.parentId || !ids.has(unit.parentId)),
  );
  const out: FlatOption[] = [];
  function walk(items: readonly OrgUnitRef[], depth: number) {
    for (const item of items) {
      if (excluded.has(item.id)) continue;
      out.push({
        id: item.id,
        label: `${item.name} (${item.code})`,
        depth,
      });
      walk(sortByCodeAndName(childrenByParent.get(item.id) ?? []), depth + 1);
    }
  }
  walk(roots, 0);
  return out;
}

/** Same-type parent options for the master dialog, excluding self/descendants. */
export function buildMasterParentOptions(
  values: readonly MasterValueOption[],
  excludeId?: string | null,
): FlatOption[] {
  const ids = new Set(values.map((value) => value.id));
  const childrenByParent = new Map<string, MasterValueOption[]>();
  for (const value of values) {
    if (!value.parentId || !ids.has(value.parentId)) continue;
    const siblings = childrenByParent.get(value.parentId);
    if (siblings) siblings.push(value);
    else childrenByParent.set(value.parentId, [value]);
  }
  const excluded = new Set<string>();
  if (excludeId) {
    const stack = [excludeId];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || excluded.has(current)) continue;
      excluded.add(current);
      for (const child of childrenByParent.get(current) ?? []) {
        stack.push(child.id);
      }
    }
  }
  const sortByRank = (items: readonly MasterValueOption[]) =>
    [...items].sort(
      (a, b) =>
        (a.rank ?? Number.MAX_SAFE_INTEGER) -
          (b.rank ?? Number.MAX_SAFE_INTEGER) || a.code.localeCompare(b.code),
    );
  const roots = sortByRank(
    values.filter((value) => !value.parentId || !ids.has(value.parentId)),
  );
  const out: FlatOption[] = [];
  function walk(items: readonly MasterValueOption[], depth: number) {
    for (const item of items) {
      if (excluded.has(item.id)) continue;
      out.push({ id: item.id, label: `${item.name} (${item.code})`, depth });
      walk(sortByRank(childrenByParent.get(item.id) ?? []), depth + 1);
    }
  }
  walk(roots, 0);
  return out;
}

export function annotateOrgTree(
  nodes: readonly OrgTreeSourceNode[],
  units: readonly OrgUnitRef[],
): OrgUnitView[] {
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  function walk(items: readonly OrgTreeSourceNode[]): OrgUnitView[] {
    return items.map((node) => {
      const ref = unitById.get(node.orgUnitId);
      return {
        orgUnitId: node.orgUnitId,
        companyId: ref?.companyId ?? "",
        parentId: ref?.parentId ?? null,
        type: node.type as OrgUnitTypeValue,
        name: node.name,
        code: node.code,
        status: node.status as OrgUnitStatusValue,
        occupancyCount: node.occupancyCount,
        children: walk(node.children),
      };
    });
  }
  return walk(nodes);
}

export function translateOrganizationFieldError(
  message: string | undefined,
  translateValidation: (key: string) => string,
  translateOrganization: (key: string) => string,
): string | undefined {
  if (!message) return undefined;
  if (message.startsWith("validation.")) {
    return translateValidation(message.slice("validation.".length));
  }
  if (message.startsWith("organization.")) {
    return translateOrganization(message.slice("organization.".length));
  }
  return message;
}
