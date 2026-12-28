"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveIcon, RefreshCcw01Icon } from "@x1nx3r/altics-react-icons";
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
import { setLeaveTypeActiveAction } from "@/lib/attendance/ui-actions";
import { generateClientRequestId } from "./helpers";
import { resolveAttendanceActionError } from "./schemas";
import type { LeaveTypeView } from "./types";

type Translate = (key: string) => string;

export function LeaveTypeStatusButton({
  leaveType,
}: {
  leaveType: LeaveTypeView;
}) {
  const router = useRouter();
  const t = useTranslations("attendance.leaveTypes");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const action = useAction(setLeaveTypeActiveAction, {
    onSuccess: () => {
      toast.success(
        t(leaveType.active ? "messages.archived" : "messages.restored"),
      );
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      toast.error(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  function execute() {
    action.execute({
      leaveTypeId: leaveType.id,
      active: !leaveType.active,
      clientRequestId: generateClientRequestId("leave-type-status"),
    });
  }
  if (!leaveType.active) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={action.isPending}
        aria-label={`${t("actions.restore")} ${leaveType.code}`}
        onClick={execute}
      >
        {action.isPending ? <Spinner /> : <RefreshCcw01Icon />}
        {t("actions.restore")}
      </Button>
    );
  }
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          aria-label={`${t("actions.archive")} ${leaveType.code}`}
        >
          <ArchiveIcon />
          {t("actions.archive")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("archiveConfirm.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("archiveConfirm.description", { name: leaveType.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={action.isPending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={action.isPending}
            onClick={(event) => {
              event.preventDefault();
              execute();
            }}
          >
            {action.isPending ? <Spinner /> : null}
            {t("actions.archive")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
