"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save01Icon as Save } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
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
import { createEmployeeAction } from "@/lib/people/ui-actions";
import {
  buildCreateEmployeeInput,
  createEmployeeFormDefaults,
  createEmployeeFormSchema,
  GENDER_OPTIONS,
  isGenderOption,
  serverErrorMessageKey,
  serverFieldMessageKey,
  type CreateEmployeeFormInput,
  type OrgUnitSelectOption,
} from "@/lib/people/ui-helpers";

export type CreateEmploymentTypeOption = {
  id: string;
  name: string;
  code: string;
};

export type CreatePositionOption = {
  id: string;
  title: string;
  orgUnitId: string | null;
};

export function CreateEmployeeForm({
  employmentTypes,
  orgUnits,
  positions,
}: {
  employmentTypes: CreateEmploymentTypeOption[];
  orgUnits: OrgUnitSelectOption[];
  positions: CreatePositionOption[];
}) {
  const t = useTranslations("people.create");
  const tFields = useTranslations("people.fields");
  const tGenders = useTranslations("people.genders");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const translate = tAll as unknown as (key: string) => string;
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const defaults = createEmployeeFormDefaults();
  const form = useForm<CreateEmployeeFormInput>({
    resolver: zodResolver(createEmployeeFormSchema),
    defaultValues: defaults,
  });
  const employmentTypeId =
    useWatch({ control: form.control, name: "employmentTypeId" }) ?? "";
  const orgUnitId =
    useWatch({ control: form.control, name: "orgUnitId" }) ?? "";
  const positionId =
    useWatch({ control: form.control, name: "positionId" }) ?? "";
  const gender = useWatch({ control: form.control, name: "gender" }) ?? "";
  const positionOptions = filterPositionsByOrgUnit(positions, orgUnitId);
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(createEmployeeAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("success"));
        router.push(`/people/${data.employeeId}` as Route);
        router.refresh();
        return;
      }
      handleFailure(data);
    },
    onError: ({ error }) => {
      if (error.validationErrors) {
        setFormError(translate("errors.validationFailed"));
        return;
      }
      setFormError(translate(serverErrorMessageKey(error.serverError)));
    },
  });
  function handleFailure(data: {
    code: string;
    fields?: Record<string, string>;
  }) {
    setFormError(translate(serverErrorMessageKey(data.code)));
    if (!data.fields) return;
    for (const [field, value] of Object.entries(data.fields)) {
      if (!Object.prototype.hasOwnProperty.call(defaults, field)) continue;
      form.setError(field as FieldPath<CreateEmployeeFormInput>, {
        message: translate(serverFieldMessageKey(value, data.code)),
      });
    }
  }
  function onSubmit(values: CreateEmployeeFormInput) {
    setFormError(null);
    const idempotencyKey = crypto.randomUUID();
    execute({
      ...buildCreateEmployeeInput(values),
      idempotencyKey,
    });
  }
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Card>
        <CardHeader>
          <CardTitle>{t("formTitle")}</CardTitle>
          <CardDescription>{t("formDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <FormAlert message={formError} />
          <section className="flex flex-col gap-4">
            <h2 className="text-base font-medium">{t("sections.identity")}</h2>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.legalName}>
                <FieldLabel htmlFor="create-legal-name">
                  {tFields("legalName")}
                </FieldLabel>
                <Input
                  id="create-legal-name"
                  autoComplete="name"
                  aria-invalid={!!form.formState.errors.legalName}
                  {...form.register("legalName")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.legalName?.message)}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="create-preferred-name">
                  {tFields("preferredName")}
                </FieldLabel>
                <Input
                  id="create-preferred-name"
                  {...form.register("preferredName")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.preferredName?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.personalEmail}>
                <FieldLabel htmlFor="create-personal-email">
                  {tFields("personalEmail")}
                </FieldLabel>
                <Input
                  id="create-personal-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={!!form.formState.errors.personalEmail}
                  {...form.register("personalEmail")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.personalEmail?.message)}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="create-phone">
                  {tFields("phone")}
                </FieldLabel>
                <Input
                  id="create-phone"
                  type="tel"
                  autoComplete="tel"
                  {...form.register("phone")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.phone?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.dateOfBirth}>
                <FieldLabel htmlFor="create-date-of-birth">
                  {tFields("dateOfBirth")}
                </FieldLabel>
                <Input
                  id="create-date-of-birth"
                  type="date"
                  aria-invalid={!!form.formState.errors.dateOfBirth}
                  {...form.register("dateOfBirth")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.dateOfBirth?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.gender}>
                <FieldLabel htmlFor="create-gender">
                  {tFields("gender")}
                </FieldLabel>
                <Select
                  value={gender || "none"}
                  onValueChange={(value) =>
                    form.setValue(
                      "gender",
                      value === "none"
                        ? ""
                        : isGenderOption(value)
                          ? value
                          : "",
                      {
                        shouldValidate: true,
                      },
                    )
                  }
                >
                  <SelectTrigger id="create-gender" className="w-full">
                    <SelectValue placeholder={tFields("genderPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      {tFields("genderPlaceholder")}
                    </SelectItem>
                    {GENDER_OPTIONS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {tGenders(value)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.gender?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.religion}>
                <FieldLabel htmlFor="create-religion">
                  {tFields("religion")}
                </FieldLabel>
                <Input
                  id="create-religion"
                  aria-invalid={!!form.formState.errors.religion}
                  {...form.register("religion")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.religion?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </section>
          <section className="flex flex-col gap-4">
            <h2 className="text-base font-medium">{t("sections.statutory")}</h2>
            <FieldDescription>{t("sections.statutoryHint")}</FieldDescription>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.nik}>
                <FieldLabel htmlFor="create-nik">{tFields("nik")}</FieldLabel>
                <Input
                  id="create-nik"
                  inputMode="numeric"
                  aria-invalid={!!form.formState.errors.nik}
                  {...form.register("nik")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.nik?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.npwp}>
                <FieldLabel htmlFor="create-npwp">{tFields("npwp")}</FieldLabel>
                <Input
                  id="create-npwp"
                  aria-invalid={!!form.formState.errors.npwp}
                  {...form.register("npwp")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.npwp?.message)}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="create-bank-name">
                  {tFields("bankName")}
                </FieldLabel>
                <Input id="create-bank-name" {...form.register("bankName")} />
                <FieldError>
                  {fieldError(form.formState.errors.bankName?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.bankAccountNumber}>
                <FieldLabel htmlFor="create-bank-account-number">
                  {tFields("bankAccountNumber")}
                </FieldLabel>
                <Input
                  id="create-bank-account-number"
                  inputMode="numeric"
                  aria-invalid={!!form.formState.errors.bankAccountNumber}
                  {...form.register("bankAccountNumber")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.bankAccountNumber?.message)}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="create-bank-account-holder">
                  {tFields("bankAccountHolder")}
                </FieldLabel>
                <Input
                  id="create-bank-account-holder"
                  {...form.register("bankAccountHolder")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.bankAccountHolder?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </section>
          <section className="flex flex-col gap-4">
            <h2 className="text-base font-medium">
              {t("sections.employment")}
            </h2>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.employmentTypeId}>
                <FieldLabel htmlFor="create-employment-type">
                  {tFields("employmentType")}
                </FieldLabel>
                <Select
                  value={employmentTypeId || "none"}
                  onValueChange={(value) =>
                    form.setValue(
                      "employmentTypeId",
                      value === "none" ? "" : value,
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger id="create-employment-type" className="w-full">
                    <SelectValue
                      placeholder={tFields("employmentTypePlaceholder")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      {tFields("employmentTypePlaceholder")}
                    </SelectItem>
                    {employmentTypes.map((type) => (
                      <SelectItem key={type.id} value={type.id}>
                        {type.code} · {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.employmentTypeId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.orgUnitId}>
                <FieldLabel htmlFor="create-org-unit">
                  {tFields("orgUnit")}
                </FieldLabel>
                <Select
                  value={orgUnitId || "none"}
                  onValueChange={(value) => {
                    form.setValue("orgUnitId", value === "none" ? "" : value, {
                      shouldValidate: true,
                    });
                    form.setValue("positionId", "", { shouldValidate: true });
                  }}
                >
                  <SelectTrigger id="create-org-unit" className="w-full">
                    <SelectValue placeholder={tFields("orgUnitPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      {tFields("orgUnitPlaceholder")}
                    </SelectItem>
                    {orgUnits.map((unit) => (
                      <SelectItem key={unit.id} value={unit.id}>
                        {"\u00a0".repeat(unit.depth * 2)}
                        {unit.code} · {unit.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.orgUnitId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.positionId}>
                <FieldLabel htmlFor="create-position">
                  {tFields("position")}
                </FieldLabel>
                <Select
                  value={positionId || "none"}
                  onValueChange={(value) =>
                    form.setValue("positionId", value === "none" ? "" : value, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger id="create-position" className="w-full">
                    <SelectValue placeholder={tFields("positionPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" disabled>
                      {tFields("positionPlaceholder")}
                    </SelectItem>
                    {positionOptions.map((position) => (
                      <SelectItem key={position.id} value={position.id}>
                        {position.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.positionId?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.startDate}>
                <FieldLabel htmlFor="create-start-date">
                  {tFields("startDate")}
                </FieldLabel>
                <Input
                  id="create-start-date"
                  type="date"
                  aria-invalid={!!form.formState.errors.startDate}
                  {...form.register("startDate")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.startDate?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.probationEndDate}>
                <FieldLabel htmlFor="create-probation-end-date">
                  {tFields("probationEndDate")}
                </FieldLabel>
                <Input
                  id="create-probation-end-date"
                  type="date"
                  aria-invalid={!!form.formState.errors.probationEndDate}
                  {...form.register("probationEndDate")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.probationEndDate?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          </section>
        </CardContent>
        <CardFooter className="justify-end gap-2 border-t">
          <Button asChild type="button" variant="ghost">
            <Link href={"/people" as Route}>{tAll("common.cancel")}</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Save data-icon="inline-start" />
            )}
            {isPending ? t("submitPending") : t("submit")}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
