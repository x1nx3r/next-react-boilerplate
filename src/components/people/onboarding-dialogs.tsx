"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckDone02Icon,
  PlusIcon,
  StopCircleIcon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  completeOnboardingTaskAction,
  generateOnboardingTasksAction,
  waiveOnboardingTaskAction,
} from "@/lib/people/ui-record-actions";
import {
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

type Translate = (key: string) => string;
type DocumentOption = { id: string; label: string };

export function CompleteTaskDialog({
  employeeId,
  task,
  documents,
}: {
  employeeId: string;
  task: { id: string; title: string; requiresEvidence: boolean };
  documents: DocumentOption[];
}) {
  const t = useTranslations("people.detail.onboarding");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const contextKey = `${employeeId}:${task.id}:${documents.map((document) => document.id).join(",")}`;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ contextKey, evidenceDocumentId: "" });
  const [errorState, setErrorState] = useState({
    contextKey,
    formError: null as string | null,
    evidenceError: null as string | null,
  });
  const activeDraft =
    draft.contextKey === contextKey
      ? draft
      : { contextKey, evidenceDocumentId: "" };
  const activeErrors =
    errorState.contextKey === contextKey
      ? errorState
      : {
          contextKey,
          formError: null as string | null,
          evidenceError: null as string | null,
        };
  const evidenceDocumentId = activeDraft.evidenceDocumentId;
  const formError = activeErrors.formError;
  const evidenceError = activeErrors.evidenceError;

  function resetState() {
    setDraft({ contextKey, evidenceDocumentId: "" });
    setErrorState({ contextKey, formError: null, evidenceError: null });
  }

  const { execute, isPending } = useAction(completeOnboardingTaskAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setErrorState({
          contextKey,
          formError: translate("errors.unexpected"),
          evidenceError: null,
        });
        return;
      }
      if (data.ok) {
        toast.success(t("completeSuccess"));
        resetState();
        setOpen(false);
        router.refresh();
        return;
      }
      let evidenceMessage: string | null = null;
      if (
        data.code === "VALIDATION_FAILED" &&
        data.fields?.evidenceDocumentId
      ) {
        const value = data.fields.evidenceDocumentId;
        evidenceMessage =
          value === "required"
            ? t("evidenceRequired")
            : translate(serverFieldMessageKey(value, data.code));
      }
      setErrorState({
        contextKey,
        formError: translate(serverErrorMessageKey(data.code)),
        evidenceError: evidenceMessage,
      });
    },
    onError: ({ error }) =>
      setErrorState({
        contextKey,
        formError: translate(serverErrorMessageKey(error.serverError)),
        evidenceError: null,
      }),
  });

  function submit() {
    if (task.requiresEvidence && !evidenceDocumentId) {
      setErrorState({
        contextKey,
        formError: null,
        evidenceError: t("evidenceRequired"),
      });
      return;
    }
    setErrorState({ contextKey, formError: null, evidenceError: null });
    execute({
      employeeId,
      taskId: task.id,
      ...(evidenceDocumentId ? { evidenceDocumentId } : {}),
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) resetState();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <CheckDone02Icon />
          {t("completeTrigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("completeTitle")}</DialogTitle>
          <DialogDescription>
            {t("completeDescription", { task: task.title })}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <FormAlert message={formError} />
          <Field data-invalid={!!evidenceError}>
            <FieldLabel htmlFor={`onboarding-evidence-${task.id}`}>
              {t("evidence")}
            </FieldLabel>
            <Select
              value={evidenceDocumentId || "none"}
              onValueChange={(value) => {
                setDraft({
                  ...activeDraft,
                  evidenceDocumentId: value === "none" ? "" : value,
                });
                setErrorState({
                  contextKey,
                  formError,
                  evidenceError: null,
                });
              }}
            >
              <SelectTrigger
                id={`onboarding-evidence-${task.id}`}
                className="w-full"
                aria-invalid={!!evidenceError}
              >
                <SelectValue placeholder={t("evidencePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("noEvidence")}</SelectItem>
                {documents.map((document) => (
                  <SelectItem key={document.id} value={document.id}>
                    {document.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{evidenceError}</FieldError>
            {task.requiresEvidence && documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("noDocuments")}
              </p>
            ) : null}
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            {tAll("common.cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {isPending ? t("completePending") : t("completeSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function WaiveTaskDialog({
  employeeId,
  task,
}: {
  employeeId: string;
  task: { id: string; title: string };
}) {
  const t = useTranslations("people.detail.onboarding");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const contextKey = `${employeeId}:${task.id}`;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ contextKey, reason: "" });
  const [errorState, setErrorState] = useState({
    contextKey,
    formError: null as string | null,
    reasonError: null as string | null,
  });
  const activeDraft =
    draft.contextKey === contextKey ? draft : { contextKey, reason: "" };
  const activeErrors =
    errorState.contextKey === contextKey
      ? errorState
      : {
          contextKey,
          formError: null as string | null,
          reasonError: null as string | null,
        };
  const reason = activeDraft.reason;
  const formError = activeErrors.formError;
  const reasonError = activeErrors.reasonError;

  function resetState() {
    setDraft({ contextKey, reason: "" });
    setErrorState({ contextKey, formError: null, reasonError: null });
  }

  const { execute, isPending } = useAction(waiveOnboardingTaskAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setErrorState({
          contextKey,
          formError: translate("errors.unexpected"),
          reasonError: null,
        });
        return;
      }
      if (data.ok) {
        toast.success(t("waiveSuccess"));
        resetState();
        setOpen(false);
        router.refresh();
        return;
      }
      let message: string | null = null;
      if (data.code === "VALIDATION_FAILED" && data.fields?.reason) {
        message = translate(
          serverFieldMessageKey(data.fields.reason, data.code),
        );
      }
      setErrorState({
        contextKey,
        formError: translate(serverErrorMessageKey(data.code)),
        reasonError: message,
      });
    },
    onError: ({ error }) =>
      setErrorState({
        contextKey,
        formError: translate(serverErrorMessageKey(error.serverError)),
        reasonError: null,
      }),
  });

  function submit() {
    if (reason.trim().length === 0) {
      setErrorState({
        contextKey,
        formError: null,
        reasonError: translate("validation.required"),
      });
      return;
    }
    setErrorState({ contextKey, formError: null, reasonError: null });
    execute({ employeeId, taskId: task.id, reason: reason.trim() });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) resetState();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <StopCircleIcon />
          {t("waiveTrigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("waiveTitle")}</DialogTitle>
          <DialogDescription>
            {t("waiveDescription", { task: task.title })}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <FormAlert message={formError} />
          <Field data-invalid={!!reasonError}>
            <FieldLabel htmlFor={`onboarding-waive-reason-${task.id}`}>
              {t("waiveReason")}
            </FieldLabel>
            <Textarea
              id={`onboarding-waive-reason-${task.id}`}
              rows={3}
              value={reason}
              onChange={(event) => {
                setDraft({ ...activeDraft, reason: event.target.value });
                setErrorState({
                  contextKey,
                  formError,
                  reasonError: null,
                });
              }}
              placeholder={t("waiveReasonPlaceholder")}
              aria-invalid={!!reasonError}
            />
            <FieldError>{reasonError}</FieldError>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            {tAll("common.cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {isPending ? t("waivePending") : t("waiveSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GenerateTasksButton({ employeeId }: { employeeId: string }) {
  const t = useTranslations("people.detail.onboarding");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const { execute, isPending } = useAction(generateOnboardingTasksAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        toast.error(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("generateSuccess", { created: data.created }));
        router.refresh();
        return;
      }
      toast.error(translate(serverErrorMessageKey(data.code)));
    },
    onError: ({ error }) =>
      toast.error(translate(serverErrorMessageKey(error.serverError))),
  });
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={() => execute({ employeeId })}
    >
      {isPending ? <Spinner /> : <PlusIcon />}
      {isPending ? t("generatePending") : t("generateTrigger")}
    </Button>
  );
}
