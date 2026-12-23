"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  DotsHorizontalIcon,
  Edit01Icon,
  EyeIcon,
  UserMinus01Icon,
  UserPlus01Icon,
  UserX01Icon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setIdentityUserStatusAction } from "@/lib/identity/actions";
import { AssignRoleDialog } from "./assign-role-dialog";
import { EditUserDialog } from "./edit-user-dialog";
import { ImpersonateDialog } from "./impersonate-dialog";
import { RevokeRoleDialog } from "./revoke-role-dialog";
import type { CompanyOption, RoleOption, UserRowView } from "./types";

export function UserRowActions({
  user,
  roles,
  companies,
  canManageUser,
  canManageRole,
  canImpersonate,
  isSelf,
}: {
  user: UserRowView;
  roles: RoleOption[];
  companies: CompanyOption[];
  canManageUser: boolean;
  canManageRole: boolean;
  canImpersonate: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const tStatus = useTranslations("users.statusActions");
  const tRoles = useTranslations("users.roles");
  const tImpersonation = useTranslations("users.impersonation");
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [revokeRoleOpen, setRevokeRoleOpen] = useState(false);
  const [impersonateOpen, setImpersonateOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const { execute: executeStatus, isPending: statusPending } = useAction(
    setIdentityUserStatusAction,
    {
      onSuccess: () => {
        toast.success(tAll("users.messages.statusUpdated"));
        router.refresh();
      },
      onError: ({ error }) => {
        toast.error(
          (tAll as unknown as (key: string) => string)(
            error.serverError ?? "errors.unexpected",
          ),
        );
      },
    },
  );
  const assignableRoles = roles.filter(
    (role) => role.tenantId === null || role.tenantId === user.tenantId,
  );
  const userCompanies = companies.filter(
    (company) => company.tenantId === user.tenantId,
  );
  const hasOpenRoles = user.roles.some((role) => !role.effectiveTo);
  const canImpersonateTarget =
    canImpersonate && !isSelf && user.status === "ACTIVE";
  const hasMenuItems = canManageUser || canManageRole || canImpersonateTarget;
  if (!hasMenuItems) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={tCommon("actions")}
          >
            <DotsHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canManageUser ? (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Edit01Icon />
              {tAll("users.actions.edit")}
            </DropdownMenuItem>
          ) : null}
          {canManageUser && !isSelf && user.status !== "ACTIVE" ? (
            <DropdownMenuItem
              onSelect={() =>
                executeStatus({ userId: user.id, status: "ACTIVE" })
              }
            >
              <CheckCircleIcon />
              {tStatus("activate")}
            </DropdownMenuItem>
          ) : null}
          {canManageUser && !isSelf && user.status !== "SUSPENDED" ? (
            <DropdownMenuItem onSelect={() => setSuspendOpen(true)}>
              <AlertTriangleIcon />
              {tStatus("suspend")}
            </DropdownMenuItem>
          ) : null}
          {canManageUser && !isSelf && user.status !== "REVOKED" ? (
            <DropdownMenuItem onSelect={() => setRevokeOpen(true)}>
              <UserX01Icon />
              {tStatus("revoke")}
            </DropdownMenuItem>
          ) : null}
          {canManageRole ? (
            <DropdownMenuItem onSelect={() => setAssignOpen(true)}>
              <UserPlus01Icon />
              {tRoles("assign")}
            </DropdownMenuItem>
          ) : null}
          {canManageRole ? (
            <DropdownMenuItem
              disabled={!hasOpenRoles}
              onSelect={() => setRevokeRoleOpen(true)}
            >
              <UserMinus01Icon />
              {tRoles("revoke")}
            </DropdownMenuItem>
          ) : null}
          {canImpersonateTarget ? (
            <DropdownMenuItem onSelect={() => setImpersonateOpen(true)}>
              <EyeIcon />
              {tImpersonation("action")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {canManageUser ? (
        <EditUserDialog
          user={user}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      ) : null}
      {canManageRole ? (
        <>
          <AssignRoleDialog
            user={user}
            roles={assignableRoles}
            companies={userCompanies}
            open={assignOpen}
            onOpenChange={setAssignOpen}
          />
          <RevokeRoleDialog
            user={user}
            open={revokeRoleOpen}
            onOpenChange={setRevokeRoleOpen}
          />
        </>
      ) : null}
      {canImpersonateTarget ? (
        <ImpersonateDialog
          user={user}
          open={impersonateOpen}
          onOpenChange={setImpersonateOpen}
        />
      ) : null}
      <AlertDialog open={suspendOpen} onOpenChange={setSuspendOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tStatus("suspendTitle", { name: user.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tStatus("suspendDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={statusPending}>
              {tCommon("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={statusPending}
              onClick={() =>
                executeStatus({ userId: user.id, status: "SUSPENDED" })
              }
            >
              {tStatus("confirmSuspend")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tStatus("revokeTitle", { name: user.name })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tStatus("revokeDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={statusPending}>
              {tCommon("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={statusPending}
              onClick={() =>
                executeStatus({ userId: user.id, status: "REVOKED" })
              }
            >
              {tStatus("confirmRevoke")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
