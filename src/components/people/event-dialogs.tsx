"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, StopCircleIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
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
import {
  buildEmploymentEventPayload,
  EVENT_EMPLOYMENT_STATUSES,
  EMPLOYMENT_EVENT_TYPES,
  eventFormDefaults,
  eventFormSchema,
  eventTypeFields,
  type EventFormValues,
} from "@/lib/people/ui-record-helpers";
import {
  cancelEmploymentEventAction,
  createEmploymentEventAction,
} from "@/lib/people/ui-record-actions";
import { filterPositionsByOrgUnit } from "@/lib/people/position-filter";
import {
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

type Option = { id: string; label: string };
export type EventFormOptions = {
  positions: Array<
    Option & {
      companyId?: string | null;
      orgUnitId?: string | null;
      tenantId?: string;
    }
  >;
  orgUnits: Array<Option & { companyId: string }>;
  managers: Option[];
  companies: Array<Option & { tenantId?: string }>;
  employmentTypes: Array<Option & { tenantId?: string }>;
  documents: Option[];
  employeeOrgUnitId?: string | null;
};

type Translate = (key: string) => string;

function SelectField({
  id,
  label,
  value,
  onValueChange,
  options,
  placeholder,
  error,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: ReadonlyArray<{ id: string; label: string }>;
  placeholder: string;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        value={value || "none"}
        onValueChange={(next) => onValueChange(next === "none" ? "" : next)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{placeholder}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError>{error}</FieldError>
    </Field>
  );
}

export function EventCreateDialog({
  employeeId,
  options,
}: {
  employeeId: string;
  options: EventFormOptions;
}) {
  const t = useTranslations("people.detail.events");
  const tAll = useTranslations();
  const tStatuses = useTranslations("people.statuses");
  const tValidation = useTranslations("validation");
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const defaults = useMemo(() => eventFormDefaults(), []);
  const context = useMemo(
    () => ({ employeeId, options }),
    [employeeId, options],
  );
  const [formErrorState, setFormErrorState] = useState<{
    context: typeof context;
    message: string | null;
  }>({ context, message: null });
  const formError =
    formErrorState.context === context ? formErrorState.message : null;
  const setFormError = (message: string | null) =>
    setFormErrorState({ context, message });
  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: defaults,
  });
  const eventType =
    useWatch({ control: form.control, name: "eventType" }) ?? "PROMOTION";
  const companyId =
    useWatch({ control: form.control, name: "companyId" }) ?? "";
  const status = useWatch({ control: form.control, name: "status" }) ?? "";
  const positionId =
    useWatch({ control: form.control, name: "positionId" }) ?? "";
  const orgUnitId =
    useWatch({ control: form.control, name: "orgUnitId" }) ?? "";
  const managerEmployeeId =
    useWatch({ control: form.control, name: "managerEmployeeId" }) ?? "";
  const employmentTypeId =
    useWatch({ control: form.control, name: "employmentTypeId" }) ?? "";
  const documentId =
    useWatch({ control: form.control, name: "documentId" }) ?? "";
  const fields = eventTypeFields(eventType);
  const orgUnitOptions =
    fields.company && companyId
      ? options.orgUnits.filter((unit) => unit.companyId === companyId)
      : options.orgUnits;
  const selectedCompany = fields.company
    ? options.companies.find((company) => company.id === companyId)
    : undefined;
  const selectedCompanyTenant = selectedCompany?.tenantId;
  const companyPositions =
    fields.company && companyId
      ? options.positions.filter(
          (position) =>
            position.companyId === companyId ||
            ((position.companyId === null ||
              position.companyId === undefined) &&
              (!selectedCompanyTenant ||
                position.tenantId === selectedCompanyTenant)),
        )
      : options.positions;
  const positionOrgUnitId = fields.orgUnit
    ? orgUnitId
    : eventType === "PROMOTION"
      ? (options.employeeOrgUnitId ?? "")
      : "";
  const positionOptions =
    fields.orgUnit && !orgUnitId
      ? []
      : positionOrgUnitId
        ? filterPositionsByOrgUnit(companyPositions, positionOrgUnitId)
        : companyPositions;
  const employmentTypeOptions =
    fields.company && selectedCompanyTenant
      ? options.employmentTypes.filter(
          (type) => !type.tenantId || type.tenantId === selectedCompanyTenant,
        )
      : options.employmentTypes;
  const statusOptions =
    eventType === "RESIGNATION"
      ? EVENT_EMPLOYMENT_STATUSES.filter(
          (value) => value === "NOTICE_PERIOD" || value === "TERMINATED",
        )
      : EVENT_EMPLOYMENT_STATUSES;
  const fieldError = (message?: string) =>
    translateFieldError(message, tValidation as unknown as Translate);
  useEffect(() => {
    form.reset(defaults, { keepFieldsRef: true });
  }, [employeeId, options, form, defaults]);
  const { execute, isPending } = useAction(createEmploymentEventAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("createSuccess"));
        form.reset(defaults, { keepFieldsRef: true });
        setOpen(false);
        router.refresh();
        return;
      }
      setFormError(translate(serverErrorMessageKey(data.code)));
      if (!data.fields) return;
      for (const [field, value] of Object.entries(data.fields)) {
        if (!Object.prototype.hasOwnProperty.call(defaults, field)) continue;
        form.setError(field as FieldPath<EventFormValues>, {
          message: translate(serverFieldMessageKey(value, data.code)),
        });
      }
    },
    onError: ({ error }) => {
      if (error.validationErrors) {
        setFormError(translate("errors.validationFailed"));
        return;
      }
      setFormError(translate(serverErrorMessageKey(error.serverError)));
    },
  });

  function onEventTypeChange(next: string) {
    const current = form.getValues();
    const nextType =
      EMPLOYMENT_EVENT_TYPES.find((value) => value === next) ?? "PROMOTION";
    form.reset(
      {
        ...eventFormDefaults(nextType),
        effectiveDate: current.effectiveDate,
        reason: current.reason,
        documentId: current.documentId,
      },
      { keepFieldsRef: true },
    );
    setFormError(null);
  }

  function onSubmit(values: EventFormValues) {
    setFormError(null);
    execute({ employeeId, event: buildEmploymentEventPayload(values) });
  }

  const documentOptions = options.documents;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(defaults, { keepFieldsRef: true });
          setFormError(null);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <PlusIcon />
          {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <FormSection title={t("sections.event")}>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  id="event-type"
                  label={t("type")}
                  value={eventType}
                  onValueChange={onEventTypeChange}
                  options={EMPLOYMENT_EVENT_TYPES.map((value) => ({
                    id: value,
                    label: t(`types.${value}`),
                  }))}
                  placeholder={t("typePlaceholder")}
                  error={fieldError(form.formState.errors.eventType?.message)}
                />
                <Field data-invalid={!!form.formState.errors.effectiveDate}>
                  <FieldLabel htmlFor="event-effective-date">
                    {t("effectiveDate")}
                  </FieldLabel>
                  <Input
                    id="event-effective-date"
                    type="date"
                    aria-invalid={!!form.formState.errors.effectiveDate}
                    {...form.register("effectiveDate")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.effectiveDate?.message)}
                  </FieldError>
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("effectiveDateHint")}
              </p>
              <Field data-invalid={!!form.formState.errors.reason}>
                <FieldLabel htmlFor="event-reason">{t("reason")}</FieldLabel>
                <Textarea
                  id="event-reason"
                  rows={3}
                  aria-invalid={!!form.formState.errors.reason}
                  placeholder={t("reasonPlaceholder")}
                  {...form.register("reason")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.reason?.message)}
                </FieldError>
              </Field>
            </FormSection>
            <FormSection title={t("sections.details")}>
              <div className="grid gap-4 sm:grid-cols-2">
                {fields.position ? (
                  <SelectField
                    id="event-position"
                    label={t("position")}
                    value={positionId}
                    onValueChange={(value) =>
                      form.setValue("positionId", value, {
                        shouldValidate: true,
                      })
                    }
                    options={positionOptions}
                    placeholder={t("positionPlaceholder")}
                    error={fieldError(
                      form.formState.errors.positionId?.message,
                    )}
                  />
                ) : null}
                {fields.orgUnit ? (
                  <SelectField
                    id="event-org-unit"
                    label={t("orgUnit")}
                    value={orgUnitId}
                    onValueChange={(value) => {
                      form.setValue("orgUnitId", value, {
                        shouldValidate: true,
                      });
                      if (fields.position) {
                        form.setValue("positionId", "", {
                          shouldValidate: true,
                        });
                      }
                    }}
                    options={orgUnitOptions}
                    placeholder={t("orgUnitPlaceholder")}
                    error={fieldError(form.formState.errors.orgUnitId?.message)}
                  />
                ) : null}
                {fields.company ? (
                  <SelectField
                    id="event-company"
                    label={t("company")}
                    value={companyId}
                    onValueChange={(value) => {
                      form.setValue("companyId", value, {
                        shouldValidate: true,
                      });
                      form.setValue("orgUnitId", "");
                      form.setValue("positionId", "");
                      form.setValue("employmentTypeId", "");
                    }}
                    options={options.companies}
                    placeholder={t("companyPlaceholder")}
                    error={fieldError(form.formState.errors.companyId?.message)}
                  />
                ) : null}
                {fields.employmentType ? (
                  <SelectField
                    id="event-employment-type"
                    label={t("employmentType")}
                    value={employmentTypeId}
                    onValueChange={(value) =>
                      form.setValue("employmentTypeId", value, {
                        shouldValidate: true,
                      })
                    }
                    options={employmentTypeOptions}
                    placeholder={t("employmentTypePlaceholder")}
                    error={fieldError(
                      form.formState.errors.employmentTypeId?.message,
                    )}
                  />
                ) : null}
                {fields.manager ? (
                  <SelectField
                    id="event-manager"
                    label={t("manager")}
                    value={managerEmployeeId}
                    onValueChange={(value) =>
                      form.setValue("managerEmployeeId", value, {
                        shouldValidate: true,
                      })
                    }
                    options={options.managers}
                    placeholder={t("managerPlaceholder")}
                    error={fieldError(
                      form.formState.errors.managerEmployeeId?.message,
                    )}
                  />
                ) : null}
                {fields.contractDates ? (
                  <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
                    <Field
                      data-invalid={!!form.formState.errors.contractEndDate}
                    >
                      <FieldLabel htmlFor="event-contract-end-date">
                        {t("contractEndDate")}
                      </FieldLabel>
                      <Input
                        id="event-contract-end-date"
                        type="date"
                        aria-invalid={!!form.formState.errors.contractEndDate}
                        {...form.register("contractEndDate")}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.contractEndDate?.message,
                        )}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="event-end-date">
                        {t("endDate")}
                      </FieldLabel>
                      <Input
                        id="event-end-date"
                        type="date"
                        {...form.register("endDate")}
                      />
                      <FieldError>
                        {fieldError(form.formState.errors.endDate?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="event-probation-end-date">
                        {t("probationEndDate")}
                      </FieldLabel>
                      <Input
                        id="event-probation-end-date"
                        type="date"
                        {...form.register("probationEndDate")}
                      />
                      <FieldError>
                        {fieldError(
                          form.formState.errors.probationEndDate?.message,
                        )}
                      </FieldError>
                    </Field>
                  </div>
                ) : null}
                {fields.status ? (
                  <SelectField
                    id="event-status"
                    label={t("status")}
                    value={status}
                    onValueChange={(value) =>
                      form.setValue(
                        "status",
                        value as EventFormValues["status"],
                        {
                          shouldValidate: true,
                        },
                      )
                    }
                    options={statusOptions.map((value) => ({
                      id: value,
                      label: tStatuses(value),
                    }))}
                    placeholder={t("statusPlaceholder")}
                    error={fieldError(form.formState.errors.status?.message)}
                  />
                ) : null}
              </div>
              <SelectField
                id="event-document"
                label={t("document")}
                value={documentId}
                onValueChange={(value) =>
                  form.setValue("documentId", value, { shouldValidate: true })
                }
                options={documentOptions}
                placeholder={
                  fields.requiresDocument && documentOptions.length === 0
                    ? t("noDocuments")
                    : t("documentPlaceholder")
                }
                error={fieldError(form.formState.errors.documentId?.message)}
              />
              {fields.requiresDocument && documentOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("noDocuments")}
                </p>
              ) : null}
              {fields.requiresDocument && documentOptions.length > 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("documentRequiredHint")}
                </p>
              ) : null}
            </FormSection>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? <Spinner /> : null}
              {isPending ? t("createPending") : t("createSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EventCancelDialog({
  employeeId,
  eventId,
  eventLabel,
  effectiveDate,
}: {
  employeeId: string;
  eventId: string;
  eventLabel: string;
  effectiveDate: string;
}) {
  const t = useTranslations("people.detail.events");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const { execute, isPending } = useAction(cancelEmploymentEventAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("cancelSuccess"));
        setReason("");
        setOpen(false);
        router.refresh();
        return;
      }
      setFormError(translate(serverErrorMessageKey(data.code)));
    },
    onError: ({ error }) =>
      setFormError(translate(serverErrorMessageKey(error.serverError))),
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setReason("");
          setFormError(null);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <StopCircleIcon />
          {t("cancelTrigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("cancelTitle")}</DialogTitle>
          <DialogDescription>
            {t("cancelDescription", {
              type: eventLabel,
              date: effectiveDate,
            })}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-4">
          <FormAlert message={formError} />
          <FormSection>
            <Field>
              <FieldLabel htmlFor={`cancel-event-reason-${eventId}`}>
                {t("cancelReason")}
              </FieldLabel>
              <Textarea
                id={`cancel-event-reason-${eventId}`}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          </FormSection>
        </FieldGroup>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            {t("cancelKeep")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              setFormError(null);
              execute({
                employeeId,
                eventId,
                ...(reason.trim().length > 0 ? { reason: reason.trim() } : {}),
              });
            }}
          >
            {isPending ? <Spinner /> : null}
            {t("cancelConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
