"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Users03Icon, XCloseIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { cn } from "cn";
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
import { FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
  const [search, setSearch] = useState("");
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
      setSearch("");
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
  function closeDialog() {
    setSearch("");
    setOpen(false);
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
        if (!next) setSearch("");
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={disabled}>
          <Users03Icon />
          {t("peers.assign")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("peers.assignTitle")}</DialogTitle>
            <DialogDescription>
              {t("peers.assignDescription", { name: subjectLabel })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Controller
                control={form.control}
                name="reviewerEmployeeIds"
                render={({ field }) => {
                  const selected = field.value;
                  const selectedSet = new Set(selected);
                  const selectedEmployees = selected
                    .map((id) =>
                      candidates.find((employee) => employee.id === id),
                    )
                    .filter((employee): employee is EmployeeOption =>
                      Boolean(employee),
                    );
                  const term = search.trim().toLowerCase();
                  const filteredCandidates = term
                    ? candidates.filter((employee) =>
                        employee.label.toLowerCase().includes(term),
                      )
                    : candidates;
                  return (
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <FieldLabel>
                            {t("peers.selectedReviewers")}
                          </FieldLabel>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-muted-foreground">
                              {t("peers.selectedCount", {
                                count: selected.length,
                              })}
                            </span>
                            {selected.length > 0 ? (
                              <button
                                type="button"
                                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                                onClick={() => field.onChange([])}
                              >
                                {t("peers.clearSelection")}
                              </button>
                            ) : null}
                          </div>
                        </div>
                        {selectedEmployees.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                            {t("peers.selectedEmpty")}
                          </p>
                        ) : (
                          <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                            {selectedEmployees.map((employee) => (
                              <span
                                key={employee.id}
                                className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/50 py-1 pr-1 pl-3 text-xs font-medium"
                              >
                                <span className="truncate">
                                  {employee.label}
                                </span>
                                <button
                                  type="button"
                                  className="rounded-full p-0.5 text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                                  aria-label={`${tAll("common.remove")} ${employee.label}`}
                                  onClick={() =>
                                    field.onChange(
                                      selected.filter(
                                        (id) => id !== employee.id,
                                      ),
                                    )
                                  }
                                >
                                  <XCloseIcon
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col gap-2">
                        <Input
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder={t("peers.searchPlaceholder")}
                          aria-label={t("peers.searchPlaceholder")}
                          className="sm:max-w-sm"
                        />
                        <div className="grid max-h-72 gap-2 overflow-y-auto rounded-lg border border-border bg-muted/20 p-2 sm:grid-cols-2">
                          {filteredCandidates.length === 0 ? (
                            <p className="col-span-full px-3 py-6 text-center text-sm text-muted-foreground">
                              {t("peers.noCandidates")}
                            </p>
                          ) : (
                            filteredCandidates.map((employee) => {
                              const checked = selectedSet.has(employee.id);
                              const inputId = `peer-${cycleId}-${subjectId}-${employee.id}`;
                              return (
                                <label
                                  key={employee.id}
                                  htmlFor={inputId}
                                  className={cn(
                                    "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                                    checked
                                      ? "border-primary/50 bg-primary/5"
                                      : "border-border bg-background hover:bg-muted/60",
                                  )}
                                >
                                  <Checkbox
                                    id={inputId}
                                    checked={checked}
                                    onCheckedChange={(next) => {
                                      field.onChange(
                                        next
                                          ? [...selected, employee.id]
                                          : selected.filter(
                                              (id) => id !== employee.id,
                                            ),
                                      );
                                    }}
                                  />
                                  <span className="min-w-0 truncate">
                                    {employee.label}
                                  </span>
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  );
                }}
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
              onClick={closeDialog}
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
