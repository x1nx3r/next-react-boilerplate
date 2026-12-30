"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon, Send01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { translateFieldError } from "@/lib/i18n/translate-error";
import type { OfferTemplateView } from "@/lib/hiring/offer-templates";
import type { OfferView } from "@/lib/hiring/offers";
import {
  createOfferAction,
  createOfferTemplateAction,
  sendOfferAction,
  updateOfferTemplateAction,
} from "@/lib/hiring/ui-actions";
import {
  buildCreateOfferPayload,
  createOfferFormSchema,
  createOfferTemplateFormSchema,
  OFFER_CREATE_STATUS_VALUES,
  OFFER_DELIVERY_CHANNELS,
  resolveHiringActionError,
  sendOfferFormSchema,
  type CreateOfferFormValues,
  type CreateOfferTemplateFormValues,
  type SendOfferFormValues,
} from "./schemas";
import type { TranslateFn } from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_VALUE = "__none__";

export function CreateOfferDialog({
  applications,
  templates,
}: {
  applications: Array<{ id: string; label: string }>;
  templates: OfferTemplateView[];
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults = useMemo<CreateOfferFormValues>(
    () => ({
      applicationId: applications[0]?.id ?? "",
      templateId: "",
      offeredSalary: "",
      proposedStartDate: "",
      expiryDate: "",
      status: "DRAFT",
    }),
    [applications],
  );
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify(applications.map((application) => application.id)),
  );
  const form = useForm<CreateOfferFormValues>({
    resolver: zodResolver(createOfferFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [defaults, form, reset]);
  const hook = useAction(createOfferAction, {
    onSuccess: () => {
      toast.success(t("messages.offerCreated"));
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
  const applicationId = useWatch({
    control: form.control,
    name: "applicationId",
  });
  const status = useWatch({ control: form.control, name: "status" });
  const templateId = useWatch({ control: form.control, name: "templateId" });
  function onSubmit(values: CreateOfferFormValues) {
    setFormError(null);
    const payload = buildCreateOfferPayload(values);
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
          <PlusIcon />
          {t("offers.create")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("offers.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("offers.createDescription")}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection title={t("offers.sections.candidate")}>
                <Field data-invalid={!!form.formState.errors.applicationId}>
                  <FieldLabel htmlFor="offer-application">
                    {t("offers.fields.application")}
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
                      id="offer-application"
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
                <Field data-invalid={!!form.formState.errors.templateId}>
                  <FieldLabel htmlFor="offer-template">
                    {t("offers.fields.template")}
                  </FieldLabel>
                  <Select
                    value={templateId.trim() ? templateId : NONE_VALUE}
                    onValueChange={(value) =>
                      form.setValue(
                        "templateId",
                        value === NONE_VALUE ? "" : value,
                        { shouldValidate: true },
                      )
                    }
                  >
                    <SelectTrigger id="offer-template" className="w-full">
                      <SelectValue
                        placeholder={t("offers.fields.defaultTemplate")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE_VALUE}>
                        {t("offers.fields.defaultTemplate")}
                      </SelectItem>
                      {templates
                        .filter((template) => template.active)
                        .map((template) => (
                          <SelectItem
                            key={template.templateId}
                            value={template.templateId}
                          >
                            {template.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              </FormSection>
              <FormSection title={t("offers.sections.package")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.offeredSalary}>
                    <FieldLabel htmlFor="offer-salary">
                      {t("offers.fields.offeredSalary")}
                    </FieldLabel>
                    <Input
                      id="offer-salary"
                      inputMode="decimal"
                      placeholder="8500000"
                      aria-invalid={!!form.formState.errors.offeredSalary}
                      {...form.register("offeredSalary")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.offeredSalary?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.status}>
                    <FieldLabel htmlFor="offer-status">
                      {t("offers.fields.status")}
                    </FieldLabel>
                    <Select
                      value={status}
                      onValueChange={(value) =>
                        form.setValue(
                          "status",
                          value as CreateOfferFormValues["status"],
                          { shouldValidate: true },
                        )
                      }
                    >
                      <SelectTrigger id="offer-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {OFFER_CREATE_STATUS_VALUES.map((value) => (
                          <SelectItem key={value} value={value}>
                            {t(`enums.offerStatus.${value}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    data-invalid={!!form.formState.errors.proposedStartDate}
                  >
                    <FieldLabel htmlFor="offer-start-date">
                      {t("offers.fields.proposedStartDate")}
                    </FieldLabel>
                    <Input
                      id="offer-start-date"
                      type="date"
                      aria-invalid={!!form.formState.errors.proposedStartDate}
                      {...form.register("proposedStartDate")}
                    />
                    <FieldError>
                      {fieldError(
                        form.formState.errors.proposedStartDate?.message,
                      )}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.expiryDate}>
                    <FieldLabel htmlFor="offer-expiry-date">
                      {t("offers.fields.expiryDate")}
                    </FieldLabel>
                    <Input
                      id="offer-expiry-date"
                      type="date"
                      aria-invalid={!!form.formState.errors.expiryDate}
                      {...form.register("expiryDate")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t("offers.expiryHint")}
                    </p>
                    <FieldError>
                      {fieldError(form.formState.errors.expiryDate?.message)}
                    </FieldError>
                  </Field>
                </div>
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
              {t("offers.createConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function SendOfferDialog({ offer }: { offer: OfferView }) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const [formError, setFormError] = useTargetedMessage(offer.offerId);
  const form = useForm<SendOfferFormValues>({
    resolver: zodResolver(sendOfferFormSchema),
    defaultValues: { deliveryChannel: "EMAIL" },
  });
  useEffect(() => {
    form.reset({ deliveryChannel: "EMAIL" });
    reset();
  }, [offer.offerId, form, reset]);
  const hook = useAction(sendOfferAction, {
    onSuccess: () => {
      toast.success(t("messages.offerSent"));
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
  const channel = useWatch({ control: form.control, name: "deliveryChannel" });
  function onSubmit() {
    setFormError(null);
    const payload = { offerId: offer.offerId, deliveryChannel: channel };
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
        <Button type="button" variant="outline" size="sm">
          <Send01Icon />
          {t("offers.send")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("offers.sendTitle")}</DialogTitle>
            <DialogDescription>
              {t("offers.sendDescription", {
                candidate: offer.candidateName,
                vacancy: offer.vacancyTitle,
              })}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
            noValidate
          >
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection>
                <Field data-invalid={!!form.formState.errors.deliveryChannel}>
                  <FieldLabel htmlFor="offer-channel">
                    {t("offers.fields.deliveryChannel")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="deliveryChannel"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="offer-channel"
                          className="w-full"
                          aria-invalid={!!form.formState.errors.deliveryChannel}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {OFFER_DELIVERY_CHANNELS.map((value) => (
                            <SelectItem key={value} value={value}>
                              {t(`enums.deliveryChannel.${value}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("offers.sendChannelHelp")}
                  </p>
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
              onClick={() => onSubmit()}
            >
              {hook.isPending ? <Spinner /> : null}
              {t("offers.sendConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}

export function OfferTemplateDialog({
  mode,
  template,
}: {
  mode: "create" | "edit";
  template?: OfferTemplateView;
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults = useMemo<CreateOfferTemplateFormValues>(
    () => ({
      name: template?.name ?? "",
      bodyTemplate: template?.bodyTemplate ?? "",
      active: template?.active ?? true,
    }),
    [template],
  );
  const [formError, setFormError] = useTargetedMessage(
    JSON.stringify([mode, template?.templateId, template?.updatedAt]),
  );
  const form = useForm<CreateOfferTemplateFormValues>({
    resolver: zodResolver(createOfferTemplateFormSchema),
    defaultValues: defaults,
  });
  useEffect(() => {
    form.reset(defaults);
    reset();
  }, [defaults, form, reset]);
  const createHook = useAction(createOfferTemplateAction, {
    onSuccess: () => {
      toast.success(t("messages.templateCreated"));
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
  const updateHook = useAction(updateOfferTemplateAction, {
    onSuccess: () => {
      toast.success(t("messages.templateUpdated"));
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
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  function onSubmit(values: CreateOfferTemplateFormValues) {
    setFormError(null);
    if (mode === "edit" && template) {
      const payload = {
        templateId: template.templateId,
        name: values.name,
        bodyTemplate: values.bodyTemplate,
        active: values.active,
      };
      updateHook.execute({
        ...payload,
        client_request_id: keyFor(JSON.stringify(payload)),
      });
      return;
    }
    const payload = {
      name: values.name,
      bodyTemplate: values.bodyTemplate,
      active: values.active,
    };
    createHook.execute({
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
        {mode === "create" ? (
          <Button type="button" variant="outline" size="sm">
            <PlusIcon />
            {t("templates.create")}
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>
              {mode === "create"
                ? t("templates.createTitle")
                : t("templates.editTitle")}
            </DialogTitle>
            <DialogDescription>{t("templates.description")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`template-${mode}-name`}>
                    {t("templates.fields.name")}
                  </FieldLabel>
                  <Input
                    id={`template-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.bodyTemplate}>
                  <FieldLabel htmlFor={`template-${mode}-body`}>
                    {t("templates.fields.bodyTemplate")}
                  </FieldLabel>
                  <Textarea
                    id={`template-${mode}-body`}
                    rows={8}
                    aria-invalid={!!form.formState.errors.bodyTemplate}
                    {...form.register("bodyTemplate")}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("templates.placeholders")}
                  </p>
                  <FieldError>
                    {fieldError(form.formState.errors.bodyTemplate?.message)}
                  </FieldError>
                </Field>
                <Field orientation="horizontal">
                  <FieldLabel htmlFor={`template-${mode}-active`}>
                    {t("templates.fields.active")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="active"
                    render={({ field }) => (
                      <Switch
                        id={`template-${mode}-active`}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </Field>
              </FormSection>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={form.handleSubmit(onSubmit)}
            >
              {isPending ? <Spinner /> : null}
              {mode === "create"
                ? t("templates.submitCreate")
                : t("templates.submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
