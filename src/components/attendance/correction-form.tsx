"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { createCorrectionAction } from "@/lib/attendance/me-actions";
import {
  CORRECTION_TYPE_VALUES,
  generateClientRequestId,
  translateAttendanceFieldError,
  type CorrectionTypeValue,
} from "./helpers";
import {
  correctionFormSchema,
  resolveAttendanceActionError,
  type CorrectionFormValues,
} from "./schemas";

type Translate = (key: string) => string;

export function CorrectionForm() {
  const router = useRouter();
  const t = useTranslations("me.attendance.corrections");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionFormSchema),
    defaultValues: {
      workDate: "",
      correctionType: "MISSING_IN",
      proposedTime: "",
      reason: "",
    },
  });
  const correctionType = useWatch({
    control: form.control,
    name: "correctionType",
  });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(createCorrectionAction, {
    onSuccess: () => {
      toast.success(t("submitted"));
      form.reset();
      setFormError(null);
      router.refresh();
    },
    onError: ({ error }) => {
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      );
    },
  });
  function onSubmit(values: CorrectionFormValues) {
    setFormError(null);
    const proposed = new Date(values.proposedTime);
    if (Number.isNaN(proposed.getTime())) {
      setFormError((tValidation as unknown as Translate)("date"));
      return;
    }
    action.execute({
      ...values,
      proposedTime: proposed.toISOString(),
      clientRequestId: generateClientRequestId("correction"),
    });
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("requestTitle")}</CardTitle>
        <CardDescription>{t("requestDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormAlert message={formError} />
          <FieldGroup className="grid gap-4 md:grid-cols-2">
            <Field data-invalid={!!form.formState.errors.workDate}>
              <FieldLabel htmlFor="correction-work-date">
                {t("workDate")}
              </FieldLabel>
              <Input
                id="correction-work-date"
                type="date"
                className="h-11 md:h-9"
                aria-invalid={!!form.formState.errors.workDate}
                {...form.register("workDate")}
              />
              <FieldError>
                {fieldError(form.formState.errors.workDate?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.correctionType}>
              <FieldLabel htmlFor="correction-type">
                {t("correctionType")}
              </FieldLabel>
              <Select
                value={correctionType}
                onValueChange={(value) =>
                  form.setValue(
                    "correctionType",
                    value as CorrectionTypeValue,
                    { shouldValidate: true },
                  )
                }
              >
                <SelectTrigger
                  id="correction-type"
                  className="h-11 w-full md:h-9"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CORRECTION_TYPE_VALUES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`types.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>
                {fieldError(form.formState.errors.correctionType?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.proposedTime}>
              <FieldLabel htmlFor="correction-proposed-time">
                {t("proposedTime")}
              </FieldLabel>
              <Input
                id="correction-proposed-time"
                type="datetime-local"
                className="h-11 md:h-9"
                aria-invalid={!!form.formState.errors.proposedTime}
                {...form.register("proposedTime")}
              />
              <FieldError>
                {fieldError(form.formState.errors.proposedTime?.message)}
              </FieldError>
            </Field>
            <Field
              data-invalid={!!form.formState.errors.reason}
              className="md:col-span-2"
            >
              <FieldLabel htmlFor="correction-reason">{t("reason")}</FieldLabel>
              <Textarea
                id="correction-reason"
                className="min-h-24"
                aria-invalid={!!form.formState.errors.reason}
                {...form.register("reason")}
              />
              <FieldError>
                {fieldError(form.formState.errors.reason?.message)}
              </FieldError>
            </Field>
          </FieldGroup>
          <div className="flex flex-col sm:flex-row">
            <Button
              type="submit"
              className="h-11 w-full sm:h-9 sm:w-auto"
              disabled={action.isPending}
            >
              {action.isPending ? <Spinner /> : <Edit01Icon />}
              {action.isPending ? t("submitting") : t("submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
