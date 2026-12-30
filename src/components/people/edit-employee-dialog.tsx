"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit02Icon as Edit } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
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

export function EditEmployeeDialog({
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
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const translate = tAll as unknown as (key: string) => string;
  const router = useRouter();
  const [open, setOpen] = useState(false);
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
        setOpen(false);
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
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          form.reset(initialValues);
          setFormError(null);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Edit />
          {t("trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.legalName}>
                <FieldLabel htmlFor="edit-legal-name">
                  {tFields("legalName")}
                </FieldLabel>
                <Input
                  id="edit-legal-name"
                  aria-invalid={!!form.formState.errors.legalName}
                  {...textProps("legalName")}
                  {...form.register("legalName")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.legalName?.message)}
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
                  {fieldError(form.formState.errors.preferredName?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.personalEmail}>
                <FieldLabel htmlFor="edit-personal-email">
                  {tFields("personalEmail")}
                </FieldLabel>
                <Input
                  id="edit-personal-email"
                  type="email"
                  aria-invalid={!!form.formState.errors.personalEmail}
                  {...textProps("personalEmail")}
                  {...form.register("personalEmail")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.personalEmail?.message)}
                </FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-phone">{tFields("phone")}</FieldLabel>
                <Input
                  id="edit-phone"
                  type="tel"
                  {...textProps("phone")}
                  {...form.register("phone")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.phone?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.dateOfBirth}>
                <FieldLabel htmlFor="edit-date-of-birth">
                  {tFields("dateOfBirth")}
                </FieldLabel>
                <Input
                  id="edit-date-of-birth"
                  type="date"
                  aria-invalid={!!form.formState.errors.dateOfBirth}
                  {...textProps("dateOfBirth")}
                  {...form.register("dateOfBirth")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.dateOfBirth?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.gender}>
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
                      {
                        shouldValidate: true,
                      },
                    )
                  }
                  disabled={isMaskedField(maskedFields, "gender")}
                >
                  <SelectTrigger id="edit-gender" className="w-full">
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
                  {fieldError(form.formState.errors.maritalStatus?.message)}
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
                  {fieldError(form.formState.errors.religion?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="edit-address-line">
                  {tFields("addressLine")}
                </FieldLabel>
                <Input
                  id="edit-address-line"
                  disabled={addressMasked}
                  placeholder={addressMasked ? MASKED_PLACEHOLDER : undefined}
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
                  placeholder={emergencyMasked ? MASKED_PLACEHOLDER : undefined}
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
              <Field>
                <FieldLabel htmlFor="edit-education-school">
                  {tFields("educationSchool")}
                </FieldLabel>
                <Input
                  id="edit-education-school"
                  disabled={educationMasked}
                  placeholder={educationMasked ? MASKED_PLACEHOLDER : undefined}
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
            </FieldGroup>
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              <Field data-invalid={!!form.formState.errors.nik}>
                <FieldLabel htmlFor="edit-nik">{tFields("nik")}</FieldLabel>
                <Input
                  id="edit-nik"
                  inputMode="numeric"
                  aria-invalid={!!form.formState.errors.nik}
                  {...textProps("nik")}
                  {...form.register("nik")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.nik?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={!!form.formState.errors.npwp}>
                <FieldLabel htmlFor="edit-npwp">{tFields("npwp")}</FieldLabel>
                <Input
                  id="edit-npwp"
                  aria-invalid={!!form.formState.errors.npwp}
                  {...textProps("npwp")}
                  {...form.register("npwp")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.npwp?.message)}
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
              <Field data-invalid={!!form.formState.errors.bankAccountNumber}>
                <FieldLabel htmlFor="edit-bank-account-number">
                  {tFields("bankAccountNumber")}
                </FieldLabel>
                <Input
                  id="edit-bank-account-number"
                  inputMode="numeric"
                  aria-invalid={!!form.formState.errors.bankAccountNumber}
                  {...textProps("bankAccountNumber")}
                  {...form.register("bankAccountNumber")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.bankAccountNumber?.message)}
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
            </FieldGroup>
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
              {isPending ? t("submitPending") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
