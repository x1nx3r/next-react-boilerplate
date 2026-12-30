"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserCheck01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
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
import { translateFieldError } from "@/lib/i18n/translate-error";
import { filterPositionsByOrgUnit } from "@/lib/people/position-filter";
import { convertApplicationAction } from "@/lib/hiring/ui-actions";
import {
  buildConvertPayload,
  convertFormSchema,
  resolveHiringActionError,
  type ConvertFormValues,
} from "./schemas";
import type {
  EmploymentTypeOption,
  OrgUnitOption,
  PositionOption,
  TranslateFn,
} from "./types";
import {
  useClientRequestId,
  useTargetedMessage,
} from "./use-client-request-id";

const NONE_VALUE = "__none__";

export function ConvertApplicationDialog({
  applicationId,
  candidateName,
  vacancyTitle,
  options,
}: {
  applicationId: string;
  candidateName: string;
  vacancyTitle: string;
  options: {
    employmentTypes: EmploymentTypeOption[];
    orgUnits: OrgUnitOption[];
    positions: PositionOption[];
  };
}) {
  const router = useRouter();
  const t = useTranslations("hiring") as unknown as TranslateFn;
  const tAll = useTranslations() as unknown as TranslateFn;
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const { keyFor, reset } = useClientRequestId();
  const defaults: ConvertFormValues = {
    startDate: "",
    employmentTypeId: "",
    orgUnitId: "",
    positionId: "",
  };
  const [formError, setFormError] = useTargetedMessage(applicationId);
  const form = useForm<ConvertFormValues>({
    resolver: zodResolver(convertFormSchema),
    defaultValues: defaults,
  });
  const orgUnitId =
    useWatch({ control: form.control, name: "orgUnitId" }) ?? "";
  const positionOptions = orgUnitId
    ? filterPositionsByOrgUnit(options.positions, orgUnitId)
    : options.positions;
  useEffect(() => {
    form.reset({
      startDate: "",
      employmentTypeId: "",
      orgUnitId: "",
      positionId: "",
    });
    reset();
  }, [applicationId, form, reset]);
  const hook = useAction(convertApplicationAction, {
    onSuccess: ({ data }) => {
      const code = data?.employeeCode ?? "";
      toast.success(
        data?.alreadyConverted
          ? t("messages.alreadyConverted", { code })
          : t("messages.converted", { code }),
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
  function onSubmit(values: ConvertFormValues) {
    setFormError(null);
    const payload = buildConvertPayload(values);
    hook.execute({
      applicationId,
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  function noneSelect(
    id: string,
    value: string,
    onChange: (next: string) => void,
    placeholder: string,
    items: Array<{ value: string; label: string }>,
    invalid?: boolean,
  ) {
    return (
      <Select
        value={value.trim() ? value : NONE_VALUE}
        onValueChange={(next) => onChange(next === NONE_VALUE ? "" : next)}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE_VALUE}>{placeholder}</SelectItem>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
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
          <UserCheck01Icon />
          {t("candidates.actions.convert")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{t("candidates.convertTitle")}</DialogTitle>
            <DialogDescription>
              {t("candidates.convertDescription", {
                candidate: candidateName,
                vacancy: vacancyTitle,
              })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <Field data-invalid={!!form.formState.errors.startDate}>
                <FieldLabel htmlFor="convert-start-date">
                  {t("candidates.fields.startDate")}
                </FieldLabel>
                <Input
                  id="convert-start-date"
                  type="date"
                  aria-invalid={!!form.formState.errors.startDate}
                  {...form.register("startDate")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.startDate?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.employmentTypeId}>
                <FieldLabel htmlFor="convert-employment-type">
                  {t("candidates.fields.employmentType")}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name="employmentTypeId"
                  render={({ field }) =>
                    noneSelect(
                      "convert-employment-type",
                      field.value,
                      field.onChange,
                      tAll("common.optional"),
                      options.employmentTypes.map((type) => ({
                        value: type.id,
                        label: type.name,
                      })),
                      !!form.formState.errors.employmentTypeId,
                    )
                  }
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!form.formState.errors.orgUnitId}>
                  <FieldLabel htmlFor="convert-org-unit">
                    {t("candidates.fields.orgUnit")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="orgUnitId"
                    render={({ field }) =>
                      noneSelect(
                        "convert-org-unit",
                        field.value,
                        (next) => {
                          field.onChange(next);
                          form.setValue("positionId", "", {
                            shouldValidate: true,
                          });
                        },
                        tAll("common.optional"),
                        options.orgUnits.map((unit) => ({
                          value: unit.id,
                          label: unit.name,
                        })),
                        !!form.formState.errors.orgUnitId,
                      )
                    }
                  />
                </Field>
                <Field data-invalid={!!form.formState.errors.positionId}>
                  <FieldLabel htmlFor="convert-position">
                    {t("candidates.fields.position")}
                  </FieldLabel>
                  <Controller
                    control={form.control}
                    name="positionId"
                    render={({ field }) =>
                      noneSelect(
                        "convert-position",
                        field.value,
                        field.onChange,
                        tAll("common.optional"),
                        positionOptions.map((position) => ({
                          value: position.id,
                          label: position.title,
                        })),
                        !!form.formState.errors.positionId,
                      )
                    }
                  />
                </Field>
              </div>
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
              {t("candidates.convertConfirm")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
