"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save01Icon as Save } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, type FieldPath } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { translateFieldError } from "@/lib/i18n/translate-error";
import { updateSelfProfileAction } from "@/lib/people/ui-actions";
import {
  buildEmployeeProfilePatch,
  employeeProfileFormSchema,
  SELF_PROFILE_SUPPORTED_FIELDS,
  serverErrorMessageKey,
  serverFieldMessageKey,
  type EmployeeProfileFormInput,
} from "@/lib/people/ui-helpers";

export function SelfProfileForm({
  initialValues,
  allowedFields,
}: {
  initialValues: EmployeeProfileFormInput;
  allowedFields: string[];
}) {
  const t = useTranslations("me.profile");
  const tFields = useTranslations("people.fields");
  const tValidation = useTranslations("validation");
  const tAll = useTranslations();
  const translate = tAll as unknown as (key: string) => string;
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const allowed = new Set(allowedFields);
  const editableFields = SELF_PROFILE_SUPPORTED_FIELDS.filter((field) =>
    allowed.has(field),
  );
  const form = useForm<EmployeeProfileFormInput>({
    resolver: zodResolver(employeeProfileFormSchema),
    defaultValues: initialValues,
  });
  const fieldError = (message?: string) =>
    translateFieldError(
      message,
      tValidation as unknown as (key: string) => string,
    );
  const { execute, isPending } = useAction(updateSelfProfileAction, {
    onSuccess: ({ data }) => {
      if (!data) {
        setFormError(translate("errors.unexpected"));
        return;
      }
      if (data.ok) {
        toast.success(t("saved"));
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
    execute(buildEmployeeProfilePatch(values, editableFields));
  }
  const show = (field: string) => allowed.has(field);
  const hasEditable = editableFields.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("editTitle")}</CardTitle>
        <CardDescription>{t("editDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <FieldGroup className="gap-4">
            <FormAlert message={formError} />
            {!hasEditable ? (
              <Alert>
                <AlertDescription>{t("noEditableFields")}</AlertDescription>
              </Alert>
            ) : null}
            <FieldGroup className="grid gap-4 md:grid-cols-2">
              {show("phone") ? (
                <Field>
                  <FieldLabel htmlFor="self-phone">
                    {tFields("phone")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-phone"
                    type="tel"
                    autoComplete="tel"
                    {...form.register("phone")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.phone?.message)}
                  </FieldError>
                </Field>
              ) : null}
              {show("personalEmail") ? (
                <Field data-invalid={!!form.formState.errors.personalEmail}>
                  <FieldLabel htmlFor="self-personal-email">
                    {tFields("personalEmail")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-personal-email"
                    type="email"
                    autoComplete="email"
                    aria-invalid={!!form.formState.errors.personalEmail}
                    {...form.register("personalEmail")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.personalEmail?.message)}
                  </FieldError>
                </Field>
              ) : null}
              {show("preferredName") ? (
                <Field>
                  <FieldLabel htmlFor="self-preferred-name">
                    {tFields("preferredName")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-preferred-name"
                    {...form.register("preferredName")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.preferredName?.message)}
                  </FieldError>
                </Field>
              ) : null}
              {show("religion") ? (
                <Field>
                  <FieldLabel htmlFor="self-religion">
                    {tFields("religion")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-religion"
                    {...form.register("religion")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.religion?.message)}
                  </FieldError>
                </Field>
              ) : null}
              {show("maritalStatus") ? (
                <Field>
                  <FieldLabel htmlFor="self-marital-status">
                    {tFields("maritalStatus")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-marital-status"
                    {...form.register("maritalStatus")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.maritalStatus?.message)}
                  </FieldError>
                </Field>
              ) : null}
            </FieldGroup>
            {show("address") ? (
              <FieldGroup className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="self-address-line">
                    {tFields("addressLine")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-address-line"
                    autoComplete="street-address"
                    {...form.register("addressLine")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-address-city">
                    {tFields("addressCity")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-address-city"
                    autoComplete="address-level2"
                    {...form.register("addressCity")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-address-province">
                    {tFields("addressProvince")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-address-province"
                    autoComplete="address-level1"
                    {...form.register("addressProvince")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-address-postal-code">
                    {tFields("addressPostalCode")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-address-postal-code"
                    autoComplete="postal-code"
                    {...form.register("addressPostalCode")}
                  />
                </Field>
              </FieldGroup>
            ) : null}
            {show("emergencyContact") ? (
              <FieldGroup className="grid gap-4 md:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="self-emergency-name">
                    {tFields("emergencyName")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-emergency-name"
                    {...form.register("emergencyName")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-emergency-phone">
                    {tFields("emergencyPhone")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-emergency-phone"
                    type="tel"
                    {...form.register("emergencyPhone")}
                  />
                </Field>
              </FieldGroup>
            ) : null}
            {show("education") ? (
              <FieldGroup className="grid gap-4 md:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="self-education-school">
                    {tFields("educationSchool")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-education-school"
                    {...form.register("educationSchool")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-education-level">
                    {tFields("educationLevel")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-education-level"
                    {...form.register("educationLevel")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="self-education-year">
                    {tFields("educationYear")}
                  </FieldLabel>
                  <Input
                    className="h-11 md:h-9"
                    id="self-education-year"
                    {...form.register("educationYear")}
                  />
                </Field>
              </FieldGroup>
            ) : null}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-end border-t">
        <Button
          type="button"
          className="h-11 w-full sm:h-9 sm:w-auto"
          onClick={form.handleSubmit(onSubmit)}
          disabled={isPending || !hasEditable}
        >
          {isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <Save data-icon="inline-start" />
          )}
          {isPending ? t("saving") : t("save")}
        </Button>
      </CardFooter>
    </Card>
  );
}
