"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, XIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Sheet,
  SheetClose,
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
import {
  decideCorrectionAction,
  decideLeaveAction,
} from "@/lib/attendance/me-actions";
import { decideWorkflowTaskAction } from "@/lib/workflow/actions";
import { generateClientRequestId } from "./helpers";
import { resolveAttendanceActionError } from "./schemas";

type Translate = (key: string) => string;
type DecisionAction = "APPROVE" | "REJECT" | "RETURN";

type ApprovalDecisionFormProps =
  | { kind: "leave" | "correction"; entityId: string }
  | {
      kind: "employment-event";
      instanceId: string;
      taskId: string;
      entityId?: string;
    };

export function ApprovalDecisionForm(props: ApprovalDecisionFormProps) {
  const key =
    props.kind === "employment-event"
      ? `${props.kind}:${props.taskId}`
      : `${props.kind}:${props.entityId}`;
  return <ApprovalDecisionFormInner key={key} {...props} />;
}

function ApprovalDecisionFormInner(props: ApprovalDecisionFormProps) {
  const router = useRouter();
  const t = useTranslations("approvals.detail");
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const isMobile = useIsMobile();
  const [comment, setComment] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<DecisionAction | null>(
    null,
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const leaveAction = useAction(decideLeaveAction, {
    onSuccess: () => {
      toast.success(t("decided"));
      setComment("");
      setFormError(null);
      setPendingAction(null);
      setSheetOpen(false);
      router.refresh();
    },
    onError: ({ error }) => {
      setPendingAction(null);
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      );
    },
  });
  const correctionAction = useAction(decideCorrectionAction, {
    onSuccess: () => {
      toast.success(t("decided"));
      setComment("");
      setFormError(null);
      setPendingAction(null);
      setSheetOpen(false);
      router.refresh();
    },
    onError: ({ error }) => {
      setPendingAction(null);
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      );
    },
  });
  const workflowAction = useAction(decideWorkflowTaskAction, {
    onSuccess: () => {
      toast.success(t("decided"));
      setComment("");
      setFormError(null);
      setPendingAction(null);
      setSheetOpen(false);
      router.refresh();
    },
    onError: ({ error }) => {
      setPendingAction(null);
      setFormError(
        (tAll as unknown as Translate)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });
  const isPending =
    leaveAction.isPending ||
    correctionAction.isPending ||
    workflowAction.isPending ||
    pendingAction !== null;
  function submit(action: DecisionAction) {
    setFormError(null);
    const commentText = comment.trim();
    if ((action === "REJECT" || action === "RETURN") && !commentText) {
      setFormError(t("commentRequired"));
      return;
    }
    setPendingAction(action);
    if (props.kind === "leave") {
      leaveAction.execute({
        requestId: props.entityId,
        action,
        comment: commentText.length > 0 ? commentText : undefined,
        clientRequestId: generateClientRequestId("leave-decision"),
      });
      return;
    }
    if (props.kind === "correction") {
      correctionAction.execute({
        correctionId: props.entityId,
        action,
        comment: commentText.length > 0 ? commentText : undefined,
        clientRequestId: generateClientRequestId("correction-decision"),
      });
      return;
    }
    if (props.kind === "employment-event") {
      workflowAction.execute({
        instanceId: props.instanceId,
        taskId: props.taskId,
        action,
        comment: commentText.length > 0 ? commentText : undefined,
      });
    }
  }
  function handleSheetOpenChange(open: boolean) {
    setSheetOpen(open);
    if (!open) {
      setFormError(null);
    }
  }
  if (isMobile) {
    return (
      <div className="md:hidden">
        <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
          <SheetTrigger asChild>
            <Button type="button" className="h-11 w-full">
              <CheckIcon />
              {t("decisionTitle")}
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            className="max-h-[85dvh] gap-0 p-0"
          >
            <SheetHeader className="relative shrink-0 border-b border-border p-4 pr-14 text-left">
              <SheetTitle>{t("decisionTitle")}</SheetTitle>
              <SheetDescription>{t("decisionDescription")}</SheetDescription>
              <SheetClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-2 right-2 size-11"
                >
                  <XIcon aria-hidden="true" />
                  <span className="sr-only">{tCommon("close")}</span>
                </Button>
              </SheetClose>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
              <FormAlert message={formError} />
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="approval-comment-mobile">
                    {t("comment")}
                  </FieldLabel>
                  <Textarea
                    id="approval-comment-mobile"
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder={t("commentHint")}
                  />
                </Field>
              </FieldGroup>
            </div>
            <SheetFooter className="shrink-0 border-t border-border bg-popover p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="grid gap-2">
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={() => submit("APPROVE")}
                  className="h-11 w-full"
                >
                  {pendingAction === "APPROVE" ? <Spinner /> : <CheckIcon />}
                  {pendingAction === "APPROVE" ? t("submitting") : t("approve")}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isPending}
                    onClick={() => submit("REJECT")}
                    className="h-11 w-full"
                  >
                    {pendingAction === "REJECT" ? <Spinner /> : null}
                    {pendingAction === "REJECT" ? t("submitting") : t("reject")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => submit("RETURN")}
                    className="h-11 w-full"
                  >
                    {pendingAction === "RETURN" ? <Spinner /> : null}
                    {pendingAction === "RETURN" ? t("submitting") : t("return")}
                  </Button>
                </div>
              </div>
            </SheetFooter>
          </SheetContent>
        </Sheet>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {t("commentHint")}
        </p>
      </div>
    );
  }
  return (
    <div className="hidden md:block">
      <Card>
        <CardHeader>
          <CardTitle>{t("decisionTitle")}</CardTitle>
          <CardDescription>{t("decisionDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FormAlert message={formError} />
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="approval-comment">{t("comment")}</FieldLabel>
              <Textarea
                id="approval-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder={t("commentHint")}
              />
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={isPending}
              onClick={() => submit("APPROVE")}
            >
              {pendingAction === "APPROVE" ? <Spinner /> : <CheckIcon />}
              {pendingAction === "APPROVE" ? t("submitting") : t("approve")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={() => submit("REJECT")}
            >
              {pendingAction === "REJECT" ? <Spinner /> : null}
              {pendingAction === "REJECT" ? t("submitting") : t("reject")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => submit("RETURN")}
            >
              {pendingAction === "RETURN" ? <Spinner /> : null}
              {pendingAction === "RETURN" ? t("submitting") : t("return")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
