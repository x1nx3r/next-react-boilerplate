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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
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
  const isMobile = useIsMobile();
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
  function handleOpenChange(next: boolean) {
    setOpen(next);
    setFormError(null);
  }
  const trigger = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11 w-full sm:min-h-0 sm:w-auto"
    >
      {t("cancel")}
    </Button>
  );
  const reasonField = (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor={`cancel-reason-${requestId}`}>
          {t("cancelReason")}
        </FieldLabel>
        <Textarea
          id={`cancel-reason-${requestId}`}
          className="min-h-24"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t("cancelReasonHint")}
        />
      </Field>
    </FieldGroup>
  );
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] gap-0 overflow-hidden p-0 pb-[env(safe-area-inset-bottom)]"
        >
          <SheetHeader className="shrink-0 border-b border-border pr-12">
            <SheetTitle>{t("cancelTitle")}</SheetTitle>
            <SheetDescription>{t("cancelDescription")}</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="flex flex-col gap-4">
              <FormAlert message={formError} />
              {reasonField}
            </div>
          </div>
          <SheetFooter className="shrink-0 border-t border-border bg-background p-4">
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full"
              disabled={action.isPending}
              onClick={() => handleOpenChange(false)}
            >
              {t("cancelKeep")}
            </Button>
            <Button
              type="button"
              className="h-11 w-full"
              disabled={action.isPending}
              onClick={submit}
            >
              {action.isPending ? <Spinner /> : null}
              {action.isPending ? t("cancelling") : t("cancelConfirm")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("cancelTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("cancelDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormAlert message={formError} />
        {reasonField}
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
