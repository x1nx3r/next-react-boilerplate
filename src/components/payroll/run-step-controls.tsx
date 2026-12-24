"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
  approveRunAction,
  calculateRunAction,
  finalizeRunAction,
  financeSignOffAction,
  recordPayoutAction,
  verifyRunAction,
} from "@/lib/payroll/ui-actions";
import {
  generateClientRequestId,
  resolvePayrollActionError,
  resolveRunStepAvailability,
  translatePayrollFieldError,
  type PayrollRunStepAction,
} from "./helpers";
import {
  payoutFormSchema,
  type PaymentAttemptStatusValue,
  type PayoutFormValues,
} from "./schemas";
import type { PayrollRunStepState } from "./types";

type Translate = (key: string) => string;

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  pending: boolean;
  onConfirm: () => void;
}) {
  const tAll = useTranslations();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {tAll("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {pending ? <Spinner /> : null}
            {submitLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function buildPayoutDefaults(
  run: PayrollRunStepState,
  totalNet: string | null,
): PayoutFormValues {
  return {
    runId: run.id,
    paidAmount: totalNet ?? "",
    paymentRef: "",
    attemptStatus: "SUCCEEDED",
    expectedVersion: run.version,
    clientRequestId: generateClientRequestId(),
  };
}

export function RunStepControls({
  run,
  actorUserId,
  permissions,
  totalNet,
}: {
  run: PayrollRunStepState;
  actorUserId: string;
  permissions: string[];
  totalNet: string | null;
}) {
  const router = useRouter();
  const t = useTranslations("payroll.runs.steps");
  const tPayroll = useTranslations("payroll");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [openStep, setOpenStep] = useState<PayrollRunStepAction | null>(null);
  const [requestId, setRequestId] = useState(() => generateClientRequestId());
  const [verifyNotes, setVerifyNotes] = useState("");
  const [payoutError, setPayoutError] = useState<{
    message: string;
    context: string;
  } | null>(null);
  const runContext = `${run.id}:${run.status}:${run.version}:${totalNet ?? ""}`;
  const visiblePayoutError =
    payoutError?.context === runContext ? payoutError.message : null;
  const availability = useMemo(
    () =>
      resolveRunStepAvailability({
        run,
        actorUserId,
        permissions,
      }),
    [run, actorUserId, permissions],
  );
  const payoutForm = useForm<PayoutFormValues>({
    resolver: zodResolver(payoutFormSchema),
    defaultValues: buildPayoutDefaults(run, totalNet),
  });
  useEffect(() => {
    payoutForm.reset(buildPayoutDefaults(run, totalNet));
    // Reset forms when the underlying run version/status changes.
  }, [run, totalNet, payoutForm]);
  const attemptStatus = useWatch({
    control: payoutForm.control,
    name: "attemptStatus",
  });
  const fieldError = (message?: string) =>
    translatePayrollFieldError(
      message,
      tValidation as unknown as Translate,
      tPayroll as unknown as Translate,
    );
  function handleSuccess(messageKey: string) {
    toast.success((tPayroll as unknown as Translate)(messageKey));
    setOpenStep(null);
    setPayoutError(null);
    router.refresh();
  }
  function handleError(serverError?: string | null, keepOpen = false) {
    const translated = (tAll as unknown as Translate)(
      resolvePayrollActionError(serverError),
    );
    if (keepOpen) {
      setPayoutError({ message: translated, context: runContext });
    } else {
      toast.error(translated);
      setOpenStep(null);
    }
    router.refresh();
  }
  function openDialog(step: PayrollRunStepAction) {
    setRequestId(generateClientRequestId());
    setVerifyNotes("");
    setPayoutError(null);
    if (step === "recordPayout") {
      payoutForm.reset({
        ...buildPayoutDefaults(run, totalNet),
        clientRequestId: generateClientRequestId(),
      });
    }
    setOpenStep(step);
  }
  const calculateHook = useAction(calculateRunAction, {
    onSuccess: () => handleSuccess("messages.calculated"),
    onError: ({ error }) => handleError(error.serverError),
  });
  const verifyHook = useAction(verifyRunAction, {
    onSuccess: () => handleSuccess("messages.verified"),
    onError: ({ error }) => handleError(error.serverError),
  });
  const approveHook = useAction(approveRunAction, {
    onSuccess: () => handleSuccess("messages.approved"),
    onError: ({ error }) => handleError(error.serverError),
  });
  const financeHook = useAction(financeSignOffAction, {
    onSuccess: () => handleSuccess("messages.financeSignedOff"),
    onError: ({ error }) => handleError(error.serverError),
  });
  const finalizeHook = useAction(finalizeRunAction, {
    onSuccess: () => handleSuccess("messages.finalized"),
    onError: ({ error }) => handleError(error.serverError),
  });
  const payoutHook = useAction(recordPayoutAction, {
    onSuccess: () => handleSuccess("messages.paid"),
    onError: ({ error }) => handleError(error.serverError, true),
  });
  const anyPending =
    calculateHook.isPending ||
    verifyHook.isPending ||
    approveHook.isPending ||
    financeHook.isPending ||
    finalizeHook.isPending ||
    payoutHook.isPending;
  const anyVisible = (
    [
      "calculate",
      "verify",
      "approve",
      "financeSignOff",
      "finalize",
      "recordPayout",
    ] as PayrollRunStepAction[]
  ).some((action) => availability[action].visible);
  if (!anyVisible) {
    return <p className="text-sm text-muted-foreground">{t("none")}</p>;
  }
  const stepLabel: Record<PayrollRunStepAction, string> = {
    calculate: t("calculate"),
    verify: t("verify"),
    approve: t("approve"),
    financeSignOff: t("financeSignOff"),
    finalize: t("finalize"),
    recordPayout: t("recordPayout"),
  };
  const blockedNotice = (action: PayrollRunStepAction) => {
    const blocked = availability[action].blockedReason;
    if (!blocked) return null;
    return (
      <p className="text-xs text-destructive">{t(`reasons.${blocked}`)}</p>
    );
  };
  function renderTrigger(action: PayrollRunStepAction) {
    const step = availability[action];
    if (!step.visible) return null;
    if (!step.enabled) {
      return (
        <div key={action} className="flex flex-col gap-1">
          <Button type="button" size="sm" variant="outline" disabled>
            {stepLabel[action]}
          </Button>
          {blockedNotice(action)}
        </div>
      );
    }
    return (
      <Button
        key={action}
        type="button"
        size="sm"
        onClick={() => openDialog(action)}
        disabled={anyPending}
      >
        {stepLabel[action]}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-2">
        {(
          [
            "calculate",
            "verify",
            "approve",
            "financeSignOff",
            "finalize",
            "recordPayout",
          ] as PayrollRunStepAction[]
        ).map((action) => renderTrigger(action))}
      </div>
      <ConfirmDialog
        open={openStep === "calculate"}
        onOpenChange={(next) => setOpenStep(next ? "calculate" : null)}
        title={t("calculateTitle")}
        description={t("calculateDescription")}
        submitLabel={t("calculate")}
        pending={calculateHook.isPending}
        onConfirm={() =>
          calculateHook.execute({
            runId: run.id,
            clientRequestId: requestId,
          })
        }
      />
      <ConfirmDialog
        open={openStep === "approve"}
        onOpenChange={(next) => setOpenStep(next ? "approve" : null)}
        title={t("approveTitle")}
        description={t("approveDescription")}
        submitLabel={t("approve")}
        pending={approveHook.isPending}
        onConfirm={() =>
          approveHook.execute({
            runId: run.id,
            expectedVersion: run.version,
            clientRequestId: requestId,
          })
        }
      />
      <ConfirmDialog
        open={openStep === "financeSignOff"}
        onOpenChange={(next) => setOpenStep(next ? "financeSignOff" : null)}
        title={t("financeTitle")}
        description={t("financeDescription")}
        submitLabel={t("financeSignOff")}
        pending={financeHook.isPending}
        onConfirm={() =>
          financeHook.execute({
            runId: run.id,
            expectedVersion: run.version,
            clientRequestId: requestId,
          })
        }
      />
      <ConfirmDialog
        open={openStep === "finalize"}
        onOpenChange={(next) => setOpenStep(next ? "finalize" : null)}
        title={t("finalizeTitle")}
        description={t("finalizeDescription", { version: run.version })}
        submitLabel={t("finalize")}
        pending={finalizeHook.isPending}
        onConfirm={() =>
          finalizeHook.execute({
            runId: run.id,
            expectedVersion: run.version,
            clientRequestId: requestId,
          })
        }
      />
      <Dialog
        open={openStep === "verify"}
        onOpenChange={(next) => setOpenStep(next ? "verify" : null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
            <DialogHeader>
              <DialogTitle>{t("verifyTitle")}</DialogTitle>
              <DialogDescription>{t("verifyDescription")}</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                verifyHook.execute({
                  runId: run.id,
                  notes: verifyNotes,
                  expectedVersion: run.version,
                  clientRequestId: requestId,
                });
              }}
              noValidate
            >
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="payroll-verify-notes">
                    {t("notes")}
                  </FieldLabel>
                  <Textarea
                    id="payroll-verify-notes"
                    value={verifyNotes}
                    onChange={(event) => setVerifyNotes(event.target.value)}
                  />
                </Field>
              </FieldGroup>
              <DialogFooter className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpenStep(null)}
                  disabled={verifyHook.isPending}
                >
                  {tAll("common.cancel")}
                </Button>
                <Button type="submit" disabled={verifyHook.isPending}>
                  {verifyHook.isPending ? <Spinner /> : null}
                  {t("verify")}
                </Button>
              </DialogFooter>
            </form>
          </DialogErrorBoundary>
        </DialogContent>
      </Dialog>
      <Dialog
        open={openStep === "recordPayout"}
        onOpenChange={(next) => {
          setOpenStep(next ? "recordPayout" : null);
          if (!next) setPayoutError(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
            <DialogHeader>
              <DialogTitle>{t("payoutTitle")}</DialogTitle>
              <DialogDescription>{t("payoutDescription")}</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={payoutForm.handleSubmit((values) => {
                setPayoutError(null);
                payoutHook.execute(values);
              })}
              noValidate
            >
              <FieldGroup className="gap-4">
                <FormAlert message={visiblePayoutError} />
                <input
                  type="hidden"
                  {...payoutForm.register("clientRequestId")}
                />
                <input
                  type="hidden"
                  {...payoutForm.register("expectedVersion")}
                />
                <Field data-invalid={!!payoutForm.formState.errors.paidAmount}>
                  <FieldLabel htmlFor="payroll-payout-amount">
                    {t("paidAmount")}
                  </FieldLabel>
                  <Input
                    id="payroll-payout-amount"
                    inputMode="decimal"
                    aria-invalid={!!payoutForm.formState.errors.paidAmount}
                    {...payoutForm.register("paidAmount")}
                  />
                  <FieldError>
                    {fieldError(
                      payoutForm.formState.errors.paidAmount?.message,
                    )}
                  </FieldError>
                </Field>
                <Field data-invalid={!!payoutForm.formState.errors.paymentRef}>
                  <FieldLabel htmlFor="payroll-payout-ref">
                    {t("paymentRef")}
                  </FieldLabel>
                  <Input
                    id="payroll-payout-ref"
                    placeholder={t("paymentRefPlaceholder")}
                    aria-invalid={!!payoutForm.formState.errors.paymentRef}
                    {...payoutForm.register("paymentRef")}
                  />
                  <FieldError>
                    {fieldError(
                      payoutForm.formState.errors.paymentRef?.message,
                    )}
                  </FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="payroll-payout-status">
                    {t("attemptStatus")}
                  </FieldLabel>
                  <Select
                    value={attemptStatus ?? "SUCCEEDED"}
                    onValueChange={(value) =>
                      payoutForm.setValue(
                        "attemptStatus",
                        value as PaymentAttemptStatusValue,
                        { shouldValidate: true },
                      )
                    }
                  >
                    <SelectTrigger
                      id="payroll-payout-status"
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SUCCEEDED">
                        {tPayroll("paymentAttempts.SUCCEEDED")}
                      </SelectItem>
                      <SelectItem value="FAILED">
                        {tPayroll("paymentAttempts.FAILED")}
                      </SelectItem>
                      <SelectItem value="RETURNED">
                        {tPayroll("paymentAttempts.RETURNED")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </FieldGroup>
              <DialogFooter className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpenStep(null)}
                  disabled={payoutHook.isPending}
                >
                  {tAll("common.cancel")}
                </Button>
                <Button type="submit" disabled={payoutHook.isPending}>
                  {payoutHook.isPending ? <Spinner /> : null}
                  {t("recordPayout")}
                </Button>
              </DialogFooter>
            </form>
          </DialogErrorBoundary>
        </DialogContent>
      </Dialog>
    </div>
  );
}
