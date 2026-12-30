"use client";
import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FileUploadField } from "@/components/common/file-upload-field";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { submitLeaveAction } from "@/lib/attendance/me-actions";
import { roundLeaveAmount } from "@/lib/attendance/leave-calc";
import {
  computeLeaveDateCalculation,
  parseCalendarDate,
  projectedLeaveAvailable,
} from "@/lib/attendance/leave-request-policy";
import {
  generateClientRequestId,
  translateAttendanceFieldError,
} from "./helpers";
import {
  leaveRequestFormSchema,
  resolveAttendanceActionError,
  type LeaveRequestFormValues,
} from "./schemas";
import type { LeaveTypeOption, OwnLeaveBalanceView } from "./types";

type Translate = (key: string) => string;

export function LeaveRequestForm({
  leaveTypes,
  balances,
  workingWeek,
  holidays,
  today,
}: {
  leaveTypes: LeaveTypeOption[];
  balances: OwnLeaveBalanceView[];
  workingWeek: number[];
  holidays: string[];
  today: string;
}) {
  const router = useRouter();
  const t = useTranslations("me.leave.form");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [formError, setFormError] = useState<string | null>(null);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const form = useForm<LeaveRequestFormValues>({
    resolver: zodResolver(leaveRequestFormSchema),
    defaultValues: {
      leaveTypeId: leaveTypes[0]?.id ?? "",
      startDate: "",
      endDate: "",
      reason: "",
      halfDay: false,
      hours: "",
    },
  });
  const leaveTypeId = useWatch({ control: form.control, name: "leaveTypeId" });
  const startDate = useWatch({ control: form.control, name: "startDate" });
  const endDate = useWatch({ control: form.control, name: "endDate" });
  const halfDay = useWatch({ control: form.control, name: "halfDay" });
  const hours = useWatch({ control: form.control, name: "hours" });
  const selectedType = leaveTypes.find((type) => type.id === leaveTypeId);
  const parsedStart = parseCalendarDate(startDate);
  const parsedEnd = parseCalendarDate(endDate);
  const hourValue = hours ? Number(hours) : undefined;
  const preview =
    parsedStart && parsedEnd && parsedEnd.getTime() >= parsedStart.getTime()
      ? computeLeaveDateCalculation({
          startDate: parsedStart,
          endDate: parsedEnd,
          workingWeek,
          holidays,
          unit: selectedType?.unit ?? "DAY",
          halfDay: selectedType?.unit === "DAY" ? Boolean(halfDay) : false,
          hours:
            selectedType?.unit === "HOUR" && hourValue !== undefined
              ? hourValue
              : undefined,
        })
      : null;
  const previewDays = preview?.daysRequested ?? 0;
  const balanceByYear = new Map(
    balances
      .filter((balance) => balance.leaveTypeId === leaveTypeId)
      .map((balance) => [balance.periodYear, balance]),
  );
  const latestLeaveDateByYear = new Map<number, Date>();
  for (const leaveDate of preview?.leaveDates ?? []) {
    const year = leaveDate.getUTCFullYear();
    const previous = latestLeaveDateByYear.get(year);
    if (!previous || leaveDate.getTime() > previous.getTime()) {
      latestLeaveDateByYear.set(year, leaveDate);
    }
  }
  const currentYear = Number(today.slice(0, 4));
  let previewMissingBalance = false;
  let previewInsufficientAvailable: number | null = null;
  let previewAvailableAfter: number | null = 0;
  if (preview && preview.perYear.length > 0) {
    for (const yearEntry of preview.perYear) {
      const yearBalance = balanceByYear.get(yearEntry.periodYear);
      const available =
        yearBalance?.available ??
        (selectedType
          ? projectedLeaveAvailable({
              periodYear: yearEntry.periodYear,
              currentYear,
              annualQuota: selectedType.annualQuota,
              accrualMethod: selectedType.accrualMethod,
              latestLeaveDateInYear:
                latestLeaveDateByYear.get(yearEntry.periodYear) ?? null,
            })
          : null);
      if (available === null) {
        previewMissingBalance = true;
        break;
      }
      if (yearEntry.days > available) {
        previewInsufficientAvailable = available;
        break;
      }
      previewAvailableAfter = roundLeaveAmount(
        (previewAvailableAfter ?? 0) + available - yearEntry.days,
      );
    }
  } else {
    previewMissingBalance = true;
  }
  const attachmentRequired =
    selectedType !== undefined &&
    (selectedType.attachmentRequiredOverDays !== null
      ? previewDays > selectedType.attachmentRequiredOverDays
      : selectedType.requiresAttachment);
  const balanceEnforced = selectedType?.annualQuota !== null;
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );
  const action = useAction(submitLeaveAction, {
    onSuccess: () => {
      toast.success(t("submitted"));
      setAttachmentFile(null);
      router.push("/me/leave" as Route);
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  async function onSubmit(values: LeaveRequestFormValues) {
    setFormError(null);
    const unit = selectedType?.unit ?? "DAY";
    if (unit === "HOUR") {
      const numeric = Number(values.hours ?? "");
      if (!Number.isFinite(numeric) || numeric <= 0) {
        form.setError("hours", { message: "validation.required" });
        return;
      }
    }
    let attachmentDocumentId: string | undefined;
    if (attachmentFile) {
      setUploading(true);
      try {
        const clientKey = generateClientRequestId("leave-attachment");
        const uploadForm = new FormData();
        uploadForm.set("file", attachmentFile);
        uploadForm.set("fileName", attachmentFile.name);
        uploadForm.set("mimeType", attachmentFile.type || "");
        uploadForm.set("client_request_id", clientKey);
        const response = await fetch("/api/v1/leave/attachments", {
          method: "POST",
          headers: { "Idempotency-Key": clientKey },
          body: uploadForm,
        });
        const payload = (await response.json().catch(() => null)) as {
          data?: { documentId?: string };
          error?: { code?: string };
        } | null;
        if (!response.ok || !payload?.data?.documentId) {
          setFormError(
            (tAll as unknown as Translate)(
              resolveAttendanceActionError(payload?.error?.code ?? null),
            ),
          );
          return;
        }
        attachmentDocumentId = payload.data.documentId;
      } catch {
        setFormError(
          (tAll as unknown as Translate)(resolveAttendanceActionError(null)),
        );
        return;
      } finally {
        setUploading(false);
      }
    }
    action.execute({
      leaveTypeId: values.leaveTypeId,
      startDate: values.startDate,
      endDate: values.endDate,
      reason: values.reason,
      halfDay: unit === "DAY" ? Boolean(values.halfDay) : undefined,
      hours: unit === "HOUR" && values.hours ? Number(values.hours) : undefined,
      attachmentDocumentId,
      clientRequestId: generateClientRequestId("leave"),
    });
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormAlert message={formError} />
          <FieldGroup className="grid gap-4 md:grid-cols-2">
            <Field
              data-invalid={!!form.formState.errors.leaveTypeId}
              className="md:col-span-2"
            >
              <FieldLabel htmlFor="leave-type">{t("leaveType")}</FieldLabel>
              <Select
                value={leaveTypeId}
                onValueChange={(value) => {
                  const nextType = leaveTypes.find((type) => type.id === value);
                  form.setValue("leaveTypeId", value, {
                    shouldValidate: true,
                  });
                  if (nextType?.unit === "HOUR") {
                    form.setValue("halfDay", false);
                  } else {
                    form.setValue("hours", "");
                  }
                }}
              >
                <SelectTrigger id="leave-type" className="h-11 w-full md:h-9">
                  <SelectValue placeholder={t("leaveTypePlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {leaveTypes.map((type) => (
                    <SelectItem key={type.id} value={type.id}>
                      {type.name} ({type.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>
                {fieldError(form.formState.errors.leaveTypeId?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.startDate}>
              <FieldLabel htmlFor="leave-start-date">
                {t("startDate")}
              </FieldLabel>
              <Input
                id="leave-start-date"
                type="date"
                className="h-11 md:h-9"
                aria-invalid={!!form.formState.errors.startDate}
                {...form.register("startDate")}
              />
              <FieldError>
                {fieldError(form.formState.errors.startDate?.message)}
              </FieldError>
            </Field>
            <Field data-invalid={!!form.formState.errors.endDate}>
              <FieldLabel htmlFor="leave-end-date">{t("endDate")}</FieldLabel>
              <Input
                id="leave-end-date"
                type="date"
                className="h-11 md:h-9"
                aria-invalid={!!form.formState.errors.endDate}
                {...form.register("endDate")}
              />
              <FieldError>
                {fieldError(form.formState.errors.endDate?.message)}
              </FieldError>
            </Field>
            {selectedType?.unit === "HOUR" ? (
              <Field data-invalid={!!form.formState.errors.hours}>
                <FieldLabel htmlFor="leave-hours">{t("hours")}</FieldLabel>
                <Input
                  id="leave-hours"
                  type="number"
                  min="0.25"
                  max="24"
                  step="0.25"
                  className="h-11 md:h-9"
                  aria-invalid={!!form.formState.errors.hours}
                  {...form.register("hours")}
                />
                <FieldError>
                  {fieldError(form.formState.errors.hours?.message)}
                </FieldError>
              </Field>
            ) : (
              <Field orientation="horizontal">
                <FieldLabel htmlFor="leave-half-day">{t("halfDay")}</FieldLabel>
                <Checkbox
                  id="leave-half-day"
                  checked={Boolean(halfDay)}
                  onCheckedChange={(checked) =>
                    form.setValue("halfDay", checked === true, {
                      shouldValidate: true,
                    })
                  }
                />
              </Field>
            )}
            <Field
              data-invalid={!!form.formState.errors.reason}
              className="md:col-span-2"
            >
              <FieldLabel htmlFor="leave-reason">{t("reason")}</FieldLabel>
              <Textarea
                id="leave-reason"
                placeholder={t("reasonPlaceholder")}
                aria-invalid={!!form.formState.errors.reason}
                {...form.register("reason")}
              />
              <FieldError>
                {fieldError(form.formState.errors.reason?.message)}
              </FieldError>
            </Field>
            <Field className="md:col-span-2">
              <FieldLabel htmlFor="leave-attachment">
                {t("attachment")}
              </FieldLabel>
              <FileUploadField
                id="leave-attachment"
                accept=".pdf,image/png,image/jpeg,.docx,.xlsx,.txt"
                file={attachmentFile}
                onFileChange={setAttachmentFile}
                onClear={() => setAttachmentFile(null)}
              />
              <p className="text-xs text-muted-foreground">
                {attachmentRequired
                  ? t("attachmentRequiredHint")
                  : t("attachmentHint")}
              </p>
            </Field>
          </FieldGroup>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
            <p className="font-medium">{t("previewTitle")}</p>
            {preview && preview.daysRequested > 0 ? (
              <>
                <p>{t("previewDays", { days: previewDays })}</p>
                {balanceEnforced ? (
                  previewMissingBalance ? (
                    <p className="text-muted-foreground">
                      {t("previewNoBalance")}
                    </p>
                  ) : previewInsufficientAvailable !== null ? (
                    <p className="text-destructive">
                      {t("previewInsufficient", {
                        available: previewInsufficientAvailable,
                      })}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      {t("previewAvailable", {
                        available: previewAvailableAfter ?? 0,
                      })}
                    </p>
                  )
                ) : null}
                {selectedType?.requiresAttachment ? (
                  <p className="text-muted-foreground">{t("attachmentNote")}</p>
                ) : null}
              </>
            ) : (
              <p className="text-muted-foreground">{t("previewNoDates")}</p>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="submit"
              className="h-11 w-full sm:h-9 sm:w-auto"
              disabled={action.isPending || uploading}
            >
              {action.isPending || uploading ? (
                <Spinner />
              ) : (
                <CalendarPlus01Icon />
              )}
              {action.isPending || uploading ? t("submitting") : t("submit")}
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-11 w-full sm:h-9 sm:w-auto"
            >
              <Link href={"/me/leave" as Route}>{t("back")}</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
