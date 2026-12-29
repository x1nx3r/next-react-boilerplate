"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveIcon, CheckCircleIcon } from "@x1nx3r/altics-react-icons";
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
import { setCompanyStatusAction } from "@/lib/platform/company-actions";
import type { CompanyStatusValue } from "@/lib/platform/company-schemas";

type Translate = (key: string) => string;

export function CompanyStatusButton({
  company,
  disabled = false,
}: {
  company: {
    id: string;
    name: string;
    status: string;
  };
  disabled?: boolean;
}) {
  const t = useTranslations("admin.companies");
  const tAll = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const nextStatus: CompanyStatusValue =
    company.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  const mode = nextStatus === "INACTIVE" ? "archive" : "activate";
  const { execute, isPending } = useAction(setCompanyStatusAction, {
    onSuccess: () => {
      toast.success(
        t(`messages.${mode === "archive" ? "archived" : "activated"}`),
      );
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      toast.error(
        (tAll as unknown as Translate)(
          error.serverError ?? "errors.unexpected",
        ),
      ),
  });

  function confirm(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    execute({ companyId: company.id, status: nextStatus });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={mode === "archive" ? "destructive" : "outline"}
          size="sm"
          disabled={disabled}
          title={disabled ? t("lastActiveHint") : undefined}
        >
          {mode === "archive" ? <ArchiveIcon /> : <CheckCircleIcon />}
          {t(`actions.${mode}`)}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(
              `confirm.${mode === "archive" ? "archiveTitle" : "activateTitle"}`,
            )}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              `confirm.${mode === "archive" ? "archiveDescription" : "activateDescription"}`,
              { name: company.name },
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction disabled={isPending} onClick={confirm}>
            {isPending ? <Spinner /> : null}
            {t(`actions.${mode}`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
