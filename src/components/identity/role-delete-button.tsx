"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Trash01Icon } from "@x1nx3r/altics-react-icons";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteTenantRoleAction } from "@/lib/identity/actions";

export function RoleDeleteButton({
  role,
  inUse,
  redirectTo,
}: {
  role: { id: string; name: string };
  inUse: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const t = useTranslations("roles");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const { execute, isPending } = useAction(deleteTenantRoleAction, {
    onSuccess: () => {
      toast.success(tAll("roles.messages.deleted"));
      setOpen(false);
      if (redirectTo) router.push(redirectTo as Route);
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={inUse}
          title={inUse ? t("deleteInUse") : undefined}
        >
          <Trash01Icon />
          {t("detail.delete")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("delete.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("delete.description", { name: role.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending || inUse}
            onClick={() => execute({ roleId: role.id })}
          >
            {t("delete.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
