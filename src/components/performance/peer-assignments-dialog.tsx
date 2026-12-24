"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Users03Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import type { TranslateFn } from "./helpers";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Spinner } from "@/components/ui/spinner";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { assignPeerReviewersAction } from "@/lib/performance/ui-actions";
import {
  assignPeerReviewersFormSchema,
  resolvePerformanceActionError,
  type AssignPeerReviewersFormValues,
} from "./schemas";
import type { EmployeeOption } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

export function AssignPeerReviewersDialog({
  cycleId,
  subjectId,
  subjectLabel,
  employees,
  disabled,
}: {
  cycleId: string;
  subjectId: string;
  subjectLabel: string;
  employees: EmployeeOption[];
  disabled?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations("performance") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([
      cycleId,
      subjectId,
      employees.map((employee) => employee.id),
    ]),
  );
  const candidates = employees.filter((employee) => employee.id !== subjectId);
  const form = useForm<AssignPeerReviewersFormValues>({
    resolver: zodResolver(assignPeerReviewersFormSchema),
    defaultValues: { reviewerEmployeeIds: [] },
  });
  useEffect(() => {
    form.reset({ reviewerEmployeeIds: [] });
    reset();
  }, [cycleId, subjectId, employees, form, reset]);
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const hook = useAction(assignPeerReviewersAction, {
    onSuccess: () => {
      toast.success(t("messages.peerReviewersAssigned"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolvePerformanceActionError(error.serverError),
        ),
      ),
  });
  function onSubmit(values: AssignPeerReviewersFormValues) {
    setFormError(null);
    const payload = {
      cycleId,
      employeeId: subjectId,
      reviewerEmployeeIds: values.reviewerEmployeeIds,
    };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={disabled}>
          <Users03Icon />
          {t("peers.assign")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("peers.assignTitle")}</DialogTitle>
            <DialogDescription>
              {t("peers.assignDescription", { name: subjectLabel })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-3">
              <FormAlert message={formError} />
              <Controller
                control={form.control}
                name="reviewerEmployeeIds"
                render={({ field }) => (
                  <div className="flex flex-col gap-2">
                    {candidates.map((employee) => {
                      const checked = field.value.includes(employee.id);
                      return (
                        <Field key={employee.id} orientation="horizontal">
                          <Checkbox
                            id={`peer-${cycleId}-${subjectId}-${employee.id}`}
                            checked={checked}
                            onCheckedChange={(next) => {
                              const value = next
                                ? [...field.value, employee.id]
                                : field.value.filter(
                                    (id) => id !== employee.id,
                                  );
                              field.onChange(value);
                            }}
                          />
                          <FieldLabel
                            htmlFor={`peer-${cycleId}-${subjectId}-${employee.id}`}
                          >
                            {employee.label}
                          </FieldLabel>
                        </Field>
                      );
                    })}
                  </div>
                )}
              />
              <FieldError>
                {fieldError(form.formState.errors.reviewerEmployeeIds?.message)}
              </FieldError>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={hook.isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={hook.isPending}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("peers.assignConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
