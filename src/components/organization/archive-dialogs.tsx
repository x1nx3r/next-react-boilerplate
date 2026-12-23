"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveIcon } from "@x1nx3r/altics-react-icons";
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
import { Spinner } from "@/components/ui/spinner";
import {
  archiveMasterValueAction,
  archiveOrgUnitAction,
  archivePositionAction,
} from "@/lib/people/ui-org-actions";
import { resolveOrganizationActionError } from "./schemas";

type ArchiveTarget =
  | { kind: "unit"; id: string; name: string }
  | { kind: "position"; id: string; name: string }
  | { kind: "master"; id: string; name: string };

export function ArchiveButton({ target }: { target: ArchiveTarget }) {
  const router = useRouter();
  const t = useTranslations("organization");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);

  function finish() {
    const successKey =
      target.kind === "unit"
        ? "organization.messages.unitArchived"
        : target.kind === "position"
          ? "organization.messages.positionArchived"
          : "organization.messages.masterArchived";
    toast.success((tAll as unknown as (key: string) => string)(successKey));
    setOpen(false);
    router.refresh();
  }

  function fail(serverError?: string) {
    toast.error(
      (tAll as unknown as (key: string) => string)(
        resolveOrganizationActionError(serverError),
      ),
    );
  }

  const unitAction = useAction(archiveOrgUnitAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });
  const positionAction = useAction(archivePositionAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });
  const masterAction = useAction(archiveMasterValueAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });

  const isPending =
    unitAction.isPending || positionAction.isPending || masterAction.isPending;

  function confirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (target.kind === "unit") {
      unitAction.execute({ orgUnitId: target.id });
      return;
    }
    if (target.kind === "position") {
      positionAction.execute({ positionId: target.id });
      return;
    }
    masterAction.execute({ masterValueId: target.id });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="destructive" size="sm">
          <ArchiveIcon />
          {t("actions.archive")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("confirm.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("confirm.description", { name: target.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction disabled={isPending} onClick={confirm}>
            {isPending ? <Spinner /> : null}
            {t("actions.archive")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
