export type PositionWithOrgUnit = {
  orgUnitId?: string | null;
};

/** Returns positions attached to the selected organization unit. */
export function filterPositionsByOrgUnit<T extends PositionWithOrgUnit>(
  positions: readonly T[],
  orgUnitId: string | null | undefined,
): T[] {
  const unitId = typeof orgUnitId === "string" ? orgUnitId.trim() : "";
  if (!unitId) return [];
  return positions.filter((position) => {
    const positionUnitId =
      typeof position.orgUnitId === "string" ? position.orgUnitId.trim() : "";
    return positionUnitId === "" || positionUnitId === unitId;
  });
}
