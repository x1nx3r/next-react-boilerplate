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
import { setSalaryComponentStatusAction } from "@/lib/payroll/ui-actions";
import { generateClientRequestId, resolvePayrollActionError } from "./helpers";
import type { SalaryComponentView } from "./types";

type Translate = (key: string) => string;

export function SalaryComponentStatusButton({
  component,
}: {
  component: SalaryComponentView;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.components");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const isActive = component.status === "ACTIVE";
  const action = useAction(setSalaryComponentStatusAction, {
    onSuccess: () => {
      toast.success(t(isActive ? "messages.archived" : "messages.restored"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      toast.error(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      ),
  });

  function execute() {
    action.execute({
      componentId: component.id,
      status: isActive ? "ARCHIVED" : "ACTIVE",
      clientRequestId: generateClientRequestId(),
    });
  }

  if (!isActive) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={action.isPending}
        aria-label={`${t("actions.restore")} ${component.code}`}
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
          aria-label={`${t("actions.archive")} ${component.code}`}
        >
          <ArchiveIcon />
          {t("actions.archive")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("archiveConfirm.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("archiveConfirm.description", { name: component.name })}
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
