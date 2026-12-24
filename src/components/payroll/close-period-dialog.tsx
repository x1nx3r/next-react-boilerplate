"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { closePeriodAction } from "@/lib/payroll/ui-actions";
import { generateClientRequestId, resolvePayrollActionError } from "./helpers";

type Translate = (key: string) => string;

export function ClosePeriodDialog({
  periodId,
  periodMonth,
}: {
  periodId: string;
  periodMonth: string;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.periods.dialog");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const [requestId, setRequestId] = useState(() => generateClientRequestId());
  const action = useAction(closePeriodAction, {
    onSuccess: () => {
      toast.success(t("closeSuccess"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(
        (tAll as unknown as Translate)(
          resolvePayrollActionError(error.serverError),
        ),
      );
      router.refresh();
    },
  });
  function confirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    action.execute({ periodId, clientRequestId: requestId });
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setRequestId(generateClientRequestId());
      }}
    >
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("closeTrigger")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("closeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("closeDescription", { periodMonth })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={action.isPending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction disabled={action.isPending} onClick={confirm}>
            {action.isPending ? <Spinner /> : null}
            {t("closeSubmit")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
