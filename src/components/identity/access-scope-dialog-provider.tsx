"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Edit01Icon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  AccessScopeFormDialog,
  type EditableAccessScope,
} from "./access-scope-form-dialog";
import type { AccessUserView, CompanyOption, OrgUnitOption } from "./types";

type AccessDialogContextValue = {
  openEdit: (scope: EditableAccessScope) => void;
};

const AccessDialogContext = createContext<AccessDialogContextValue | null>(
  null,
);

/**
 * Keeps one edit dialog and one copy of the user/company/org-unit option
 * lists for the whole access table. Row actions only render a lightweight
 * trigger button, avoiding hundreds of hydrated form dialogs.
 */
export function AccessScopeDialogProvider({
  users,
  companies,
  orgUnits,
  children,
}: {
  users: AccessUserView[];
  companies: CompanyOption[];
  orgUnits: OrgUnitOption[];
  children: ReactNode;
}) {
  const [editScope, setEditScope] = useState<EditableAccessScope | null>(null);
  const openEdit = useCallback((scope: EditableAccessScope) => {
    setEditScope(scope);
  }, []);
  const contextValue = useMemo(() => ({ openEdit }), [openEdit]);
  return (
    <AccessDialogContext.Provider value={contextValue}>
      {children}
      {editScope ? (
        <AccessScopeFormDialog
          key={editScope.id}
          mode="edit"
          scope={editScope}
          users={users}
          companies={companies}
          orgUnits={orgUnits}
          open
          hideTrigger
          onOpenChange={(open) => {
            if (!open) setEditScope(null);
          }}
        />
      ) : null}
    </AccessDialogContext.Provider>
  );
}

export function AccessScopeEditButton({
  scope,
}: {
  scope: EditableAccessScope;
}) {
  const context = useContext(AccessDialogContext);
  const t = useTranslations("access");
  if (!context) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={() => context.openEdit(scope)}
    >
      <Edit01Icon />
      {t("edit")}
    </Button>
  );
}
