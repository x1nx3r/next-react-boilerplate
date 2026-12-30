"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarPlus01Icon,
  Edit01Icon,
  XCloseIcon,
} from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { InterviewView } from "@/lib/hiring/interviews";
import {
  cancelInterviewAction,
  scheduleInterviewAction,
  updateInterviewAction,
} from "@/lib/hiring/ui-actions";
import { interviewDefaults } from "./helpers";
import {
  buildInterviewPayload,
  buildInterviewUpdatePayload,
  cancelInterviewFormSchema,
  INTERVIEW_MODE_VALUES,
  interviewEditFormSchema,
  interviewFormSchema,
  resolveHiringActionError,
  type CancelInterviewFormValues,
  type InterviewEditFormValues,
  type InterviewFormValues,
} from "./schemas";
import type { HiringEmployeeOption, TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

function InterviewerPicker({
  employees,
  selected,
  onToggle,
}: {
  employees: HiringEmployeeOption[];
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  const t = useTranslations("hiring.interviews") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const [search, setSearch] = useState("");
  if (employees.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("noEmployees")}</p>;
  }
  const term = search.trim().toLowerCase();
  const filtered = term
    ? employees.filter((employee) =>
        employee.label.toLowerCase().includes(term),
      )
    : employees;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("interviewerSearch")}
          aria-label={t("interviewerSearch")}
          className="h-8 max-w-xs"
        />
        <span className="text-xs text-muted-foreground">
          {t("interviewerSelected", { count: selected.length })}
        </span>
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tAll("common.noResults")}
        </p>
      ) : (
        <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-2">
          {filtered.map((employee) => (
            <label
              key={employee.id}
              className="flex items-center gap-2 text-sm"
              htmlFor={`interviewer-${employee.id}`}
            >
              <Checkbox
                id={`interviewer-${employee.id}`}
                checked={selected.includes(employee.id)}
                onCheckedChange={(checked) =>
                  onToggle(employee.id, checked === true)
                }
              />
              <span>{employee.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScheduleInterviewDialog({
  applications,
  employees,
}: {
  applications: Array<{ id: string; label: string }>;
  employees: HiringEmployeeOption[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults: InterviewFormValues = {
    applicationId: applications[0]?.id ?? "",
    scheduledAt: "",
    durationMinutes: 60,
    mode: "ONLINE",
    locationOrUrl: "",
    interviewerEmployeeIds: [],
  };
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify(applications.map((application) => application.id)),
  );
  const form = useForm<InterviewFormValues>({
    resolver: zodResolver(interviewFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset({
      applicationId: applications[0]?.id ?? "",
      scheduledAt: "",
      durationMinutes: 60,
      mode: "ONLINE",
      locationOrUrl: "",
      interviewerEmployeeIds: [],
    });
    reset();
  }, [applications, form, reset]);
  const hook = useAction(scheduleInterviewAction, {
    onSuccess: ({ data }) => {
      const warnings = data?.warnings ?? 0;
      toast.success(
        warnings > 0
          ? t("messages.interviewScheduledWithWarnings", {
              count: warnings,
            })
          : t("messages.interviewScheduled"),
      );
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const selected = useWatch({
    control: form.control,
    name: "interviewerEmployeeIds",
  });
  const applicationId = useWatch({
    control: form.control,
    name: "applicationId",
  });
  const mode = useWatch({ control: form.control, name: "mode" });
  function toggleInterviewer(id: string, checked: boolean) {
    const current = form.getValues("interviewerEmployeeIds");
    form.setValue(
      "interviewerEmployeeIds",
      checked
        ? [...new Set([...current, id])]
        : current.filter((entry) => entry !== id),
      { shouldValidate: true },
    );
  }
  function onSubmit(values: InterviewFormValues) {
    setFormError(null);
    const payload = buildInterviewPayload(values);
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
        <Button type="button" size="sm" disabled={applications.length === 0}>
          <CalendarPlus01Icon />
          {t("interviews.schedule")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("interviews.scheduleTitle")}</DialogTitle>
            <DialogDescription>
              {t("interviews.scheduleDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("interviews.sections.interview")}>
                <Field data-invalid={!!form.formState.errors.applicationId}>
                  <FieldLabel htmlFor="interview-application">
                    {t("interviews.fields.application")}
                  </FieldLabel>
                  <Select
                    value={applicationId}
                    onValueChange={(value) =>
                      form.setValue("applicationId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger
                      id="interview-application"
                      className="w-full"
                      aria-invalid={!!form.formState.errors.applicationId}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {applications.map((application) => (
                        <SelectItem key={application.id} value={application.id}>
                          {application.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.applicationId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.scheduledAt}>
                  <FieldLabel htmlFor="interview-scheduled-at">
                    {t("interviews.fields.scheduledAt")}
                  </FieldLabel>
                  <Input
                    id="interview-scheduled-at"
                    type="datetime-local"
                    aria-invalid={!!form.formState.errors.scheduledAt}
                    {...form.register("scheduledAt")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.scheduledAt?.message)}
                  </FieldError>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.durationMinutes}>
                    <FieldLabel htmlFor="interview-duration">
                      {t("interviews.fields.durationMinutes")}
                    </FieldLabel>
                    <Input
                      id="interview-duration"
                      type="number"
                      min={1}
                      max={1440}
                      step={1}
                      aria-invalid={!!form.formState.errors.durationMinutes}
                      {...form.register("durationMinutes", {
                        valueAsNumber: true,
                      })}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.durationMinutes?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.mode}>
                    <FieldLabel htmlFor="interview-mode">
                      {t("interviews.fields.mode")}
                    </FieldLabel>
                    <Select
                      value={mode}
                      onValueChange={(value) =>
                        form.setValue("mode", value as "ONLINE" | "OFFLINE", {
                          shouldValidate: true,
                        })
                      }
                    >
                      <SelectTrigger
                        id="interview-mode"
                        className="w-full"
                        aria-invalid={!!form.formState.errors.mode}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INTERVIEW_MODE_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {t(`enums.interviewMode.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(form.formState.errors.mode?.message)}
                    </FieldError>
                  </Field>
                </div>
              </FormSection>
              <FormSection title={t("interviews.sections.logistics")}>
                <Field data-invalid={!!form.formState.errors.locationOrUrl}>
                  <FieldLabel htmlFor="interview-location">
                    {mode === "ONLINE"
                      ? t("interviews.fields.url")
                      : t("interviews.fields.location")}
                  </FieldLabel>
                  <Input
                    id="interview-location"
                    aria-invalid={!!form.formState.errors.locationOrUrl}
                    {...form.register("locationOrUrl")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.locationOrUrl?.message)}
                  </FieldError>
                </Field>
                <Field
                  data-invalid={!!form.formState.errors.interviewerEmployeeIds}
                >
                  <FieldLabel>{t("interviews.fields.interviewers")}</FieldLabel>
                  <InterviewerPicker
                    employees={employees}
                    selected={selected}
                    onToggle={toggleInterviewer}
                  />
                  <FieldError>
                    {fieldError(
                      form.formState.errors.interviewerEmployeeIds?.message,
                    )}
                  </FieldError>
                </Field>
              </FormSection>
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
              disabled={hook.isPending}
              onClick={form.handleSubmit(onSubmit)}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("interviews.scheduleConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function UpdateInterviewDialog({
  interview,
  employees,
}: {
  interview: InterviewView;
  employees: HiringEmployeeOption[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([interview.interviewId, interview.updatedAt]),
  );
  const form = useForm<InterviewEditFormValues>({
    resolver: zodResolver(interviewEditFormSchema),
    defaultValues: interviewDefaults(interview),
  });
  useEffect(() => {
    form.reset(interviewDefaults(interview));
    reset();
  }, [interview, form, reset]);
  const hook = useAction(updateInterviewAction, {
    onSuccess: () => {
      toast.success(t("messages.interviewUpdated"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const selected = useWatch({
    control: form.control,
    name: "interviewerEmployeeIds",
  });
  const mode = useWatch({ control: form.control, name: "mode" });
  function toggleInterviewer(id: string, checked: boolean) {
    const current = form.getValues("interviewerEmployeeIds");
    form.setValue(
      "interviewerEmployeeIds",
      checked
        ? [...new Set([...current, id])]
        : current.filter((entry) => entry !== id),
      { shouldValidate: true },
    );
  }
  function onSubmit(values: InterviewEditFormValues) {
    setFormError(null);
    const payload = buildInterviewUpdatePayload(values);
    hook.execute({
      interviewId: interview.interviewId,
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
        <Button type="button" variant="outline" size="sm">
          <Edit01Icon />
          {tAll("common.edit")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("interviews.updateTitle")}</DialogTitle>
            <DialogDescription>
              {t("interviews.updateDescription", {
                candidate: interview.candidateName,
              })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("interviews.sections.interview")}>
                <Field data-invalid={!!form.formState.errors.scheduledAt}>
                  <FieldLabel
                    htmlFor={`interview-edit-scheduled-${interview.interviewId}`}
                  >
                    {t("interviews.fields.scheduledAt")}
                  </FieldLabel>
                  <Input
                    id={`interview-edit-scheduled-${interview.interviewId}`}
                    type="datetime-local"
                    aria-invalid={!!form.formState.errors.scheduledAt}
                    {...form.register("scheduledAt")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.scheduledAt?.message)}
                  </FieldError>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.durationMinutes}>
                    <FieldLabel
                      htmlFor={`interview-edit-duration-${interview.interviewId}`}
                    >
                      {t("interviews.fields.durationMinutes")}
                    </FieldLabel>
                    <Input
                      id={`interview-edit-duration-${interview.interviewId}`}
                      type="number"
                      min={1}
                      max={1440}
                      step={1}
                      aria-invalid={!!form.formState.errors.durationMinutes}
                      {...form.register("durationMinutes", {
                        valueAsNumber: true,
                      })}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.durationMinutes?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.mode}>
                    <FieldLabel
                      htmlFor={`interview-edit-mode-${interview.interviewId}`}
                    >
                      {t("interviews.fields.mode")}
                    </FieldLabel>
                    <Select
                      value={mode}
                      onValueChange={(value) =>
                        form.setValue("mode", value as "ONLINE" | "OFFLINE", {
                          shouldValidate: true,
                        })
                      }
                    >
                      <SelectTrigger
                        id={`interview-edit-mode-${interview.interviewId}`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INTERVIEW_MODE_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {t(`enums.interviewMode.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError>
                      {fieldError(form.formState.errors.mode?.message)}
                    </FieldError>
                  </Field>
                </div>
              </FormSection>
              <FormSection title={t("interviews.sections.logistics")}>
                <Field data-invalid={!!form.formState.errors.locationOrUrl}>
                  <FieldLabel
                    htmlFor={`interview-edit-location-${interview.interviewId}`}
                  >
                    {mode === "ONLINE"
                      ? t("interviews.fields.url")
                      : t("interviews.fields.location")}
                  </FieldLabel>
                  <Input
                    id={`interview-edit-location-${interview.interviewId}`}
                    aria-invalid={!!form.formState.errors.locationOrUrl}
                    {...form.register("locationOrUrl")}
                  />
                </Field>
                <Field
                  data-invalid={!!form.formState.errors.interviewerEmployeeIds}
                >
                  <FieldLabel>{t("interviews.fields.interviewers")}</FieldLabel>
                  <InterviewerPicker
                    employees={employees}
                    selected={selected}
                    onToggle={toggleInterviewer}
                  />
                  <FieldError>
                    {fieldError(
                      form.formState.errors.interviewerEmployeeIds?.message,
                    )}
                  </FieldError>
                </Field>
              </FormSection>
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
              disabled={hook.isPending}
              onClick={form.handleSubmit(onSubmit)}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("interviews.updateConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function CancelInterviewDialog({
  interview,
}: {
  interview: InterviewView;
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([interview.interviewId, interview.status]),
  );
  const form = useForm<CancelInterviewFormValues>({
    resolver: zodResolver(cancelInterviewFormSchema),
    defaultValues: { reason: "" },
  });
  useEffect(() => {
    form.reset({ reason: "" });
    reset();
  }, [interview.interviewId, interview.status, form, reset]);
  const hook = useAction(cancelInterviewAction, {
    onSuccess: () => {
      toast.success(t("messages.interviewCancelled"));
      setOpen(false);
      setFormError(null);
      reset();
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as (key: string) => string)(
          resolveHiringActionError(error.serverError),
        ),
      ),
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: CancelInterviewFormValues) {
    setFormError(null);
    const payload = {
      interviewId: interview.interviewId,
      reason: values.reason,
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
        <Button type="button" variant="ghost" size="sm">
          <XCloseIcon />
          {t("interviews.cancel")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("interviews.cancelTitle")}</DialogTitle>
            <DialogDescription>
              {t("interviews.cancelDescription", {
                candidate: interview.candidateName,
              })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection>
                <Field data-invalid={!!form.formState.errors.reason}>
                  <FieldLabel
                    htmlFor={`interview-cancel-reason-${interview.interviewId}`}
                  >
                    {tAll("common.optional")}
                  </FieldLabel>
                  <Textarea
                    id={`interview-cancel-reason-${interview.interviewId}`}
                    rows={3}
                    {...form.register("reason")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.reason?.message)}
                  </FieldError>
                </Field>
              </FormSection>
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
              disabled={hook.isPending}
              onClick={form.handleSubmit(onSubmit)}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("interviews.cancelConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
