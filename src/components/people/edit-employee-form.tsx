"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection, FormSectionGrid } from "@/components/common/form-section";
import { FormTabs } from "@/components/common/form-tabs";
import { Button } from "@/components/ui/button";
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
import { updateEmployeeProfileAction } from "@/lib/people/ui-actions";
import {
  buildEmployeeProfilePatch,
  EMPLOYEE_PROFILE_FIELDS,
  employeeProfileFormSchema,
  GENDER_OPTIONS,
  isGenderOption,
  isMaskedField,
  MASKED_PLACEHOLDER,
  serverErrorMessageKey,
  serverFieldMessageKey,
  type EmployeeProfileFormInput,
} from "@/lib/people/ui-helpers";

const IDENTITY_FIELDS = [
  "legalName",
  "preferredName",
  "personalEmail",
  "phone",
  "dateOfBirth",
  "gender",
  "maritalStatus",
  "religion",
] as const;
const CONTACT_FIELDS = [
  "addressLine",
  "addressCity",
  "addressProvince",
  "addressPostalCode",
  "emergencyName",
  "emergencyPhone",
] as const;
const EDUCATION_FIELDS = [
  "educationSchool",
  "educationLevel",
  "educationYear",
] as const;
const STATUTORY_FIELDS = [
  "nik",
  "npwp",
  "bpjsKesehatanNo",
  "bpjsTkNo",
] as const;
const BANK_FIELDS = [
  "bankName",
  "bankAccountNumber",
  "bankAccountHolder",
] as const;

type TabValue = "identity" | "contact" | "education" | "statutory" | "bank";

export function EditEmployeeForm({
  employeeId,
  initialValues,
  maskedFields,
}: {
  employeeId: string;
  initialValues: EmployeeProfileFormInput;
  maskedFields: string[];
}) {
  const t = useTranslations("people.edit");
  const tFields = useTranslations("people.fields");
  const tGenders = useTranslations("people.genders");
  const tDetail = useTranslations("people.detail");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const translate = tAll as unknown as (key: string) => string;
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabValue>("identity");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<EmployeeProfileFormInput>({
    resolver: zodResolver(employeeProfileFormSchema),
    defaultValues: initialValues,
  });
  const gender = useWatch({ control: form.control, name: "gender" }) ?? "";
  const editableFields = EMPLOYEE_PROFILE_FIELDS.filter(
    (field) => !isMaskedField(maskedFields, field),
  );
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(updateEmployeeProfileAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("success"));
        router.push(`/people/${employeeId}` as Route);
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
      if (!Object.prototype.hasOwnProperty.call(initialValues, field)) continue;
      form.setError(field as FieldPath<EmployeeProfileFormInput>, {
        message: translate(serverFieldMessageKey(value, data.code)),
      });
    }
  }
  function onSubmit(values: EmployeeProfileFormInput) {
    setFormError(null);
    execute({
      employeeId,
      patch: buildEmployeeProfilePatch(values, editableFields),
    });
  }
  const addressMasked = isMaskedField(maskedFields, "address");
  const emergencyMasked = isMaskedField(maskedFields, "emergencyContact");
  const educationMasked = isMaskedField(maskedFields, "education");
  const textProps = (field: string) => ({
    disabled: isMaskedField(maskedFields, field),
    placeholder: isMaskedField(maskedFields, field)
      ? MASKED_PLACEHOLDER
      : undefined,
  });
  const errors = form.formState.errors;
  const errorCount = (fields: readonly string[]) =>
    fields.filter((field) =>
      Boolean((errors as Record<string, unknown>)[field]),
    ).length;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup className="gap-4">
        <FormAlert message={formError} />
        <FormTabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as TabValue)}
          items={[
            {
              value: "identity",
              label: tDetail("sections.identity"),
              error: errorCount(IDENTITY_FIELDS),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field data-invalid={!!errors.legalName}>
                      <FieldLabel htmlFor="edit-legal-name">
                        {tFields("legalName")}
                      </FieldLabel>
                      <Input
                        id="edit-legal-name"
                        aria-invalid={!!errors.legalName}
                        {...textProps("legalName")}
                        {...form.register("legalName")}
                      />
                      <FieldError>
                        {fieldError(errors.legalName?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-preferred-name">
                        {tFields("preferredName")}
                      </FieldLabel>
                      <Input
                        id="edit-preferred-name"
                        {...textProps("preferredName")}
                        {...form.register("preferredName")}
                      />
                      <FieldError>
                        {fieldError(errors.preferredName?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.personalEmail}>
                      <FieldLabel htmlFor="edit-personal-email">
                        {tFields("personalEmail")}
                      </FieldLabel>
                      <Input
                        id="edit-personal-email"
                        type="email"
                        aria-invalid={!!errors.personalEmail}
                        {...textProps("personalEmail")}
                        {...form.register("personalEmail")}
                      />
                      <FieldError>
                        {fieldError(errors.personalEmail?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-phone">
                        {tFields("phone")}
                      </FieldLabel>
                      <Input
                        id="edit-phone"
                        type="tel"
                        {...textProps("phone")}
                        {...form.register("phone")}
                      />
                      <FieldError>
                        {fieldError(errors.phone?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.dateOfBirth}>
                      <FieldLabel htmlFor="edit-date-of-birth">
                        {tFields("dateOfBirth")}
                      </FieldLabel>
                      <Input
                        id="edit-date-of-birth"
                        type="date"
                        aria-invalid={!!errors.dateOfBirth}
                        {...textProps("dateOfBirth")}
                        {...form.register("dateOfBirth")}
                      />
                      <FieldError>
                        {fieldError(errors.dateOfBirth?.message)}
                      </FieldError>
                    </Field>
                    <Field data-invalid={!!errors.gender}>
                      <FieldLabel htmlFor="edit-gender">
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
                            { shouldValidate: true },
                          )
                        }
                        disabled={isMaskedField(maskedFields, "gender")}
                      >
                        <SelectTrigger id="edit-gender" className="w-full">
                          <SelectValue
                            placeholder={tFields("genderPlaceholder")}
                          />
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
                        {fieldError(errors.gender?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-marital-status">
                        {tFields("maritalStatus")}
                      </FieldLabel>
                      <Input
                        id="edit-marital-status"
                        {...textProps("maritalStatus")}
                        {...form.register("maritalStatus")}
                      />
                      <FieldError>
                        {fieldError(errors.maritalStatus?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-religion">
                        {tFields("religion")}
                      </FieldLabel>
                      <Input
                        id="edit-religion"
                        {...textProps("religion")}
                        {...form.register("religion")}
                      />
                      <FieldError>
                        {fieldError(errors.religion?.message)}
                      </FieldError>
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
            {
              value: "contact",
              label: tDetail("sections.contact"),
              error: errorCount(CONTACT_FIELDS),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field>
                      <FieldLabel htmlFor="edit-address-line">
                        {tFields("addressLine")}
                      </FieldLabel>
                      <Input
                        id="edit-address-line"
                        disabled={addressMasked}
                        placeholder={
                          addressMasked ? MASKED_PLACEHOLDER : undefined
                        }
                        {...form.register("addressLine")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-address-city">
                        {tFields("addressCity")}
                      </FieldLabel>
                      <Input
                        id="edit-address-city"
                        disabled={addressMasked}
                        {...form.register("addressCity")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-address-province">
                        {tFields("addressProvince")}
                      </FieldLabel>
                      <Input
                        id="edit-address-province"
                        disabled={addressMasked}
                        {...form.register("addressProvince")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-address-postal-code">
                        {tFields("addressPostalCode")}
                      </FieldLabel>
                      <Input
                        id="edit-address-postal-code"
                        disabled={addressMasked}
                        {...form.register("addressPostalCode")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-emergency-name">
                        {tFields("emergencyName")}
                      </FieldLabel>
                      <Input
                        id="edit-emergency-name"
                        disabled={emergencyMasked}
                        placeholder={
                          emergencyMasked ? MASKED_PLACEHOLDER : undefined
                        }
                        {...form.register("emergencyName")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-emergency-phone">
                        {tFields("emergencyPhone")}
                      </FieldLabel>
                      <Input
                        id="edit-emergency-phone"
                        disabled={emergencyMasked}
                        {...form.register("emergencyPhone")}
                      />
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
            {
              value: "education",
              label: tFields("education"),
              error: errorCount(EDUCATION_FIELDS),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field>
                      <FieldLabel htmlFor="edit-education-school">
                        {tFields("educationSchool")}
                      </FieldLabel>
                      <Input
                        id="edit-education-school"
                        disabled={educationMasked}
                        placeholder={
                          educationMasked ? MASKED_PLACEHOLDER : undefined
                        }
                        {...form.register("educationSchool")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-education-level">
                        {tFields("educationLevel")}
                      </FieldLabel>
                      <Input
                        id="edit-education-level"
                        disabled={educationMasked}
                        {...form.register("educationLevel")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-education-year">
                        {tFields("educationYear")}
                      </FieldLabel>
                      <Input
                        id="edit-education-year"
                        disabled={educationMasked}
                        {...form.register("educationYear")}
                      />
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
            {
              value: "statutory",
              label: tDetail("sections.statutory"),
              error: errorCount(STATUTORY_FIELDS),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field data-invalid={!!errors.nik}>
                      <FieldLabel htmlFor="edit-nik">
                        {tFields("nik")}
                      </FieldLabel>
                      <Input
                        id="edit-nik"
                        inputMode="numeric"
                        aria-invalid={!!errors.nik}
                        {...textProps("nik")}
                        {...form.register("nik")}
                      />
                      <FieldError>{fieldError(errors.nik?.message)}</FieldError>
                    </Field>
                    <Field data-invalid={!!errors.npwp}>
                      <FieldLabel htmlFor="edit-npwp">
                        {tFields("npwp")}
                      </FieldLabel>
                      <Input
                        id="edit-npwp"
                        aria-invalid={!!errors.npwp}
                        {...textProps("npwp")}
                        {...form.register("npwp")}
                      />
                      <FieldError>
                        {fieldError(errors.npwp?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-bpjs-kesehatan">
                        {tFields("bpjsKesehatanNo")}
                      </FieldLabel>
                      <Input
                        id="edit-bpjs-kesehatan"
                        {...textProps("bpjsKesehatanNo")}
                        {...form.register("bpjsKesehatanNo")}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-bpjs-tk">
                        {tFields("bpjsTkNo")}
                      </FieldLabel>
                      <Input
                        id="edit-bpjs-tk"
                        {...textProps("bpjsTkNo")}
                        {...form.register("bpjsTkNo")}
                      />
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
            {
              value: "bank",
              label: tDetail("sections.bank"),
              error: errorCount(BANK_FIELDS),
              content: (
                <FormSection>
                  <FormSectionGrid>
                    <Field>
                      <FieldLabel htmlFor="edit-bank-name">
                        {tFields("bankName")}
                      </FieldLabel>
                      <Input
                        id="edit-bank-name"
                        {...textProps("bankName")}
                        {...form.register("bankName")}
                      />
                    </Field>
                    <Field data-invalid={!!errors.bankAccountNumber}>
                      <FieldLabel htmlFor="edit-bank-account-number">
                        {tFields("bankAccountNumber")}
                      </FieldLabel>
                      <Input
                        id="edit-bank-account-number"
                        inputMode="numeric"
                        aria-invalid={!!errors.bankAccountNumber}
                        {...textProps("bankAccountNumber")}
                        {...form.register("bankAccountNumber")}
                      />
                      <FieldError>
                        {fieldError(errors.bankAccountNumber?.message)}
                      </FieldError>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="edit-bank-account-holder">
                        {tFields("bankAccountHolder")}
                      </FieldLabel>
                      <Input
                        id="edit-bank-account-holder"
                        {...textProps("bankAccountHolder")}
                        {...form.register("bankAccountHolder")}
                      />
                    </Field>
                  </FormSectionGrid>
                </FormSection>
              ),
            },
          ]}
        />
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button asChild variant="outline" disabled={isPending}>
            <Link href={`/people/${employeeId}` as Route}>
              {tAll("common.cancel")}
            </Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {isPending ? t("submitPending") : t("submit")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
