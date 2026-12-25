"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cancelLeaveAction } from "@/lib/attendance/me-actions";
import { generateClientRequestId } from "./helpers";
import { resolveAttendanceActionError } from "./schemas";

type Translate = (key: string) => string;

export function LeaveCancelButton({
  requestId,
  requiresReason,
}: {
  requestId: string;
  requiresReason: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("me.leave");
  const tAll = useTranslations();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const action = useAction(cancelLeaveAction, {
    onSuccess: () => {
      toast.success(t("cancelled"));
      setOpen(false);
      setReason("");
      setFormError(null);
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      );
    },
  });
  function submit() {
    setFormError(null);
    if (requiresReason && reason.trim().length === 0) {
      setFormError(t("cancelReasonRequired"));
      return;
    }
    action.execute({
      requestId,
      reason: reason.trim().length > 0 ? reason.trim() : undefined,
      clientRequestId: generateClientRequestId("leave-cancel"),
    });
  }
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          {t("cancel")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("cancelTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("cancelDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={formError} />
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={`cancel-reason-${requestId}`}>
              {t("cancelReason")}
            </FieldLabel>
            <Textarea
              id={`cancel-reason-${requestId}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("cancelReasonHint")}
            />
          </Field>
        </FieldGroup>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={action.isPending}>
            {t("cancelKeep")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={action.isPending}
            onClick={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            {action.isPending ? <Spinner /> : null}
            {action.isPending ? t("cancelling") : t("cancelConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
