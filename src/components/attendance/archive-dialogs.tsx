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
  archiveScheduleAction,
  archiveShiftAction,
  archiveSiteAction,
} from "@/lib/attendance/ui-actions";
import { resolveAttendanceActionError } from "./schemas";

type ArchiveTarget =
  | { kind: "site"; id: string; name: string }
  | { kind: "shift"; id: string; name: string }
  | { kind: "schedule"; id: string; name: string };

export function AttendanceArchiveButton({ target }: { target: ArchiveTarget }) {
  const router = useRouter();
  const t = useTranslations("attendance");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  function finish() {
    const successKey =
      target.kind === "site"
        ? "attendance.messages.siteArchived"
        : target.kind === "shift"
          ? "attendance.messages.shiftArchived"
          : "attendance.messages.scheduleArchived";
    toast.success((tAll as unknown as (key: string) => string)(successKey));
    setOpen(false);
    router.refresh();
  }
  function fail(serverError?: string) {
    toast.error(
      (tAll as unknown as (key: string) => string)(
        resolveAttendanceActionError(serverError),
      ),
    );
  }
  const siteAction = useAction(archiveSiteAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });
  const shiftAction = useAction(archiveShiftAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });
  const scheduleAction = useAction(archiveScheduleAction, {
    onSuccess: finish,
    onError: ({ error }) => fail(error.serverError),
  });
  const isPending =
    siteAction.isPending || shiftAction.isPending || scheduleAction.isPending;
  function confirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (target.kind === "site") {
      siteAction.execute({ siteId: target.id });
      return;
    }
    if (target.kind === "shift") {
      shiftAction.execute({ shiftId: target.id });
      return;
    }
    scheduleAction.execute({ scheduleId: target.id });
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
