"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon } from "@x1nx3r/altics-react-icons";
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
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  decideCorrectionAction,
  decideLeaveAction,
} from "@/lib/attendance/me-actions";
import { generateClientRequestId } from "./helpers";
import { resolveAttendanceActionError } from "./schemas";

type Translate = (key: string) => string;
type DecisionAction = "APPROVE" | "REJECT" | "RETURN";

export function ApprovalDecisionForm(props: {
  kind: "leave" | "correction";
  entityId: string;
}) {
  return (
    <ApprovalDecisionFormInner
      key={`${props.kind}:${props.entityId}`}
      {...props}
    />
  );
}

function ApprovalDecisionFormInner({
  kind,
  entityId,
}: {
  kind: "leave" | "correction";
  entityId: string;
}) {
  const router = useRouter();
  const t = useTranslations("approvals.detail");
  const tAll = useTranslations();
  const [comment, setComment] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<DecisionAction | null>(
    null,
  );
  const leaveAction = useAction(decideLeaveAction, {
    onSuccess: () => {
      toast.success(t("decided"));
      setComment("");
      setFormError(null);
      setPendingAction(null);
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
  const isPending =
    leaveAction.isPending ||
    correctionAction.isPending ||
    pendingAction !== null;
  function submit(action: DecisionAction) {
    setFormError(null);
    const commentText = comment.trim();
    if ((action === "REJECT" || action === "RETURN") && !commentText) {
      setFormError(t("commentRequired"));
      return;
    }
    setPendingAction(action);
    if (kind === "leave") {
      leaveAction.execute({
        requestId: entityId,
        action,
        comment: commentText.length > 0 ? commentText : undefined,
        clientRequestId: generateClientRequestId("leave-decision"),
      });
      return;
    }
    correctionAction.execute({
      correctionId: entityId,
      action,
      comment: commentText.length > 0 ? commentText : undefined,
      clientRequestId: generateClientRequestId("correction-decision"),
    });
  }
  return (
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
  );
}
