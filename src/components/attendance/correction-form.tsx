"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, Trash02Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useLocale, useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { createCorrectionAction } from "@/lib/attendance/me-actions";
import type {
  AttendanceDayView,
  AttendanceEventView,
} from "@/lib/attendance/serialize";
import {
  buildCorrectionDayContext,
  buildCorrectionProposedTime,
  formatTimeInTimeZone,
  normalizeCorrectionPhotoMime,
  validateCorrectionPhotoClient,
  type CorrectionCategory,
  type CorrectionPhotoClientError,
} from "./correction-form-helpers";
import {
  generateClientRequestId,
  translateAttendanceFieldError,
} from "./helpers";
import {
  correctionFormSchema,
  resolveAttendanceActionError,
  type CorrectionFormValues,
} from "./schemas";

type Translate = (key: string) => string;

type DayLoadState = {
  loading: boolean;
  loadedDate: string | null;
  day: AttendanceDayView | null;
  events: AttendanceEventView[];
  error: boolean;
};

const INITIAL_DAY_STATE: DayLoadState = {
  loading: false,
  loadedDate: null,
  day: null,
  events: [],
  error: false,
};

const DEFAULT_VALUES: CorrectionFormValues = {
  workDate: "",
  correctionType: "MISSING",
  missingType: "MISSING_IN",
  targetPunch: "CLOCK_IN",
  time: "",
  reason: "",
};

function isDateInputValue(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function CorrectionForm({
  employeeId,
  timezone,
  today,
  photoMaxMb = 10,
}: {
  employeeId: string;
  timezone: string;
  today: string;
  photoMaxMb?: number;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("me.attendance.corrections");
  const tAttendance = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const maxPhotoBytes = Math.max(1, photoMaxMb) * 1024 * 1024;
  const [formError, setFormError] = useState<string | null>(null);
  const [dayState, setDayState] = useState<DayLoadState>(INITIAL_DAY_STATE);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] =
    useState<CorrectionPhotoClientError>(null);
  const [uploadedPhoto, setUploadedPhoto] = useState<{
    file: File;
    documentId: string;
  } | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const photoPreviewUrl = useMemo(
    () => (photoFile ? URL.createObjectURL(photoFile) : null),
    [photoFile],
  );
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);
  const form = useForm<CorrectionFormValues>({
    resolver: zodResolver(correctionFormSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const workDate = useWatch({ control: form.control, name: "workDate" }) ?? "";
  const correctionType =
    useWatch({ control: form.control, name: "correctionType" }) ?? "MISSING";
  const missingType =
    useWatch({ control: form.control, name: "missingType" }) ?? "MISSING_IN";
  const targetPunch =
    useWatch({ control: form.control, name: "targetPunch" }) ?? "CLOCK_IN";
  const dateValid = isDateInputValue(workDate);
  const dayReady =
    dateValid &&
    dayState.loadedDate === workDate &&
    !dayState.loading &&
    !dayState.error;
  const context = useMemo(
    () => buildCorrectionDayContext(dayState.day, dayState.events),
    [dayState.day, dayState.events],
  );

  useEffect(() => {
    if (!dateValid) return;
    let cancelled = false;
    void (async () => {
      try {
        const [dayResponse, eventsResponse] = await Promise.all([
          fetch(
            `/api/v1/attendance/days/${encodeURIComponent(employeeId)}/${encodeURIComponent(workDate)}`,
            { cache: "no-store" },
          ),
          fetch(
            `/api/v1/attendance/events?employeeId=${encodeURIComponent(employeeId)}&from=${encodeURIComponent(workDate)}&to=${encodeURIComponent(workDate)}&limit=200`,
            { cache: "no-store" },
          ),
        ]);
        const dayPayload = (await dayResponse.json().catch(() => null)) as {
          data?: AttendanceDayView | null;
        } | null;
        const eventsPayload = (await eventsResponse
          .json()
          .catch(() => null)) as { data?: AttendanceEventView[] } | null;
        if (cancelled) return;
        const day = dayResponse.ok ? (dayPayload?.data ?? null) : null;
        const events =
          eventsResponse.ok && Array.isArray(eventsPayload?.data)
            ? eventsPayload.data
            : [];
        const loaded = buildCorrectionDayContext(day, events);
        setDayState({
          loading: false,
          loadedDate: workDate,
          day,
          events,
          error: false,
        });
        if (loaded.hasBothPunches) {
          form.setValue("correctionType", "WRONG_TIME");
          form.setValue(
            "targetPunch",
            loaded.hasClockIn ? "CLOCK_IN" : "CLOCK_OUT",
          );
        } else {
          form.setValue("correctionType", "MISSING");
          form.setValue(
            "missingType",
            loaded.hasClockIn ? "MISSING_OUT" : "MISSING_IN",
          );
        }
        form.clearErrors(["correctionType", "missingType", "targetPunch"]);
      } catch {
        if (cancelled) return;
        setDayState({
          loading: false,
          loadedDate: workDate,
          day: null,
          events: [],
          error: true,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dateValid, employeeId, form, workDate]);

  const translateError = (code: string | null | undefined): string =>
    (tAll as unknown as Translate)(resolveAttendanceActionError(code));
  const action = useAction(createCorrectionAction, {
    onSuccess: () => {
      toast.success(t("submitted"));
      form.reset(DEFAULT_VALUES);
      setDayState(INITIAL_DAY_STATE);
      setPhotoFile(null);
      setUploadedPhoto(null);
      setPhotoError(null);
      setPhotoInputKey((value) => value + 1);
      setFormError(null);
      router.refresh();
    },
    onError: ({ error }) => {
      const key = resolveAttendanceActionError(error.serverError);
      if (key === "attendance.errors.CORRECTION_PHOTO_REQUIRED") {
        setPhotoError("required");
        return;
      }
      if (key === "attendance.errors.CORRECTION_PHOTO_TOO_LARGE") {
        setPhotoError("too_large");
        return;
      }
      if (key === "attendance.errors.CORRECTION_PHOTO_INVALID") {
        setPhotoError("invalid");
        return;
      }
      setFormError((tAll as unknown as Translate)(key));
    },
  });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tAttendance as unknown as Translate,
    );

  const canChooseMissing = !context.hasBothPunches;
  const canChooseWrong = context.hasClockIn || context.hasClockOut;
  const statusLabel = dayState.day
    ? (tAttendance as unknown as Translate)(
        `daysPage.statuses.${dayState.day.dayStatus}`,
      )
    : null;
  const timeLabel =
    correctionType === "MISSING"
      ? t("missingTimeLabel")
      : t("correctedTimeLabel");

  function handleTypeChange(value: string) {
    const next = value as CorrectionCategory;
    form.setValue("correctionType", next, { shouldValidate: true });
    if (next === "WRONG_TIME") {
      form.setValue(
        "targetPunch",
        context.hasClockIn ? "CLOCK_IN" : "CLOCK_OUT",
        {
          shouldValidate: true,
        },
      );
    } else {
      form.setValue(
        "missingType",
        context.hasClockIn ? "MISSING_OUT" : "MISSING_IN",
        {
          shouldValidate: true,
        },
      );
    }
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setPhotoFile(null);
      setUploadedPhoto(null);
      setPhotoError(null);
      return;
    }
    const validation = validateCorrectionPhotoClient(file, maxPhotoBytes);
    if (validation) {
      setPhotoFile(null);
      setUploadedPhoto(null);
      setPhotoError(validation);
      setPhotoInputKey((value) => value + 1);
      return;
    }
    setPhotoFile(file);
    setUploadedPhoto(null);
    setPhotoError(null);
  }

  function clearPhoto() {
    setPhotoFile(null);
    setUploadedPhoto(null);
    setPhotoError(null);
    setPhotoInputKey((value) => value + 1);
  }

  async function onSubmit(values: CorrectionFormValues) {
    setFormError(null);
    if (!dayReady) {
      setFormError(t("daySummary.prompt"));
      return;
    }
    if (!photoFile) {
      setPhotoError("required");
      return;
    }
    const photoValidation = validateCorrectionPhotoClient(
      photoFile,
      maxPhotoBytes,
    );
    if (photoValidation) {
      setPhotoError(photoValidation);
      return;
    }
    setPhotoError(null);

    let payload:
      | {
          correctionType: "WRONG_TIME";
          proposedTime: string;
          correctsEventId: string;
        }
      | {
          correctionType: "MISSING_IN" | "MISSING_OUT";
          proposedTime: string;
        };
    if (values.correctionType === "WRONG_TIME") {
      const correctsEventId =
        values.targetPunch === "CLOCK_IN"
          ? context.clockInEvent?.id
          : context.clockOutEvent?.id;
      if (!correctsEventId) {
        setFormError(t("wrongNeedsPunch"));
        return;
      }
      const proposedTime = buildCorrectionProposedTime({
        workDate: values.workDate,
        time: values.time,
        timezone,
        punch: values.targetPunch,
        clockInAt: context.clockInAt,
      });
      if (!proposedTime) {
        form.setError("time", { message: "validation.invalid" });
        return;
      }
      payload = {
        correctionType: "WRONG_TIME",
        proposedTime,
        correctsEventId,
      };
    } else {
      const punch =
        values.missingType === "MISSING_IN" ? "CLOCK_IN" : "CLOCK_OUT";
      const proposedTime = buildCorrectionProposedTime({
        workDate: values.workDate,
        time: values.time,
        timezone,
        punch,
        clockInAt: context.clockInAt,
      });
      if (!proposedTime) {
        form.setError("time", { message: "validation.invalid" });
        return;
      }
      payload = {
        correctionType: values.missingType,
        proposedTime,
      };
    }

    let attachmentDocumentId: string;
    if (uploadedPhoto && uploadedPhoto.file === photoFile) {
      attachmentDocumentId = uploadedPhoto.documentId;
    } else {
      setUploadingPhoto(true);
      try {
        const uploadKey = generateClientRequestId("correction-photo");
        const uploadForm = new FormData();
        uploadForm.set("file", photoFile);
        uploadForm.set("fileName", photoFile.name);
        uploadForm.set(
          "mimeType",
          normalizeCorrectionPhotoMime(photoFile.type, photoFile.name) ?? "",
        );
        uploadForm.set("client_request_id", uploadKey);
        const response = await fetch(
          "/api/v1/attendance/corrections/attachments",
          {
            method: "POST",
            headers: { "Idempotency-Key": uploadKey },
            body: uploadForm,
          },
        );
        const body = (await response.json().catch(() => null)) as {
          data?: { documentId?: string };
          error?: { code?: string };
        } | null;
        if (!response.ok || !body?.data?.documentId) {
          const code = body?.error?.code ?? null;
          if (code === "CORRECTION_PHOTO_REQUIRED") {
            setPhotoError("required");
          } else if (code === "CORRECTION_PHOTO_TOO_LARGE") {
            setPhotoError("too_large");
          } else if (code === "CORRECTION_PHOTO_INVALID") {
            setPhotoError("invalid");
          } else {
            setFormError(translateError(code));
          }
          return;
        }
        attachmentDocumentId = body.data.documentId;
        setUploadedPhoto({ file: photoFile, documentId: attachmentDocumentId });
      } catch {
        setFormError(translateError(null));
        return;
      } finally {
        setUploadingPhoto(false);
      }
    }

    action.execute({
      workDate: values.workDate,
      correctionType: payload.correctionType,
      proposedTime: payload.proposedTime,
      reason: values.reason,
      attachmentDocumentId,
      ...("correctsEventId" in payload
        ? { correctsEventId: payload.correctsEventId }
        : {}),
      clientRequestId: generateClientRequestId("correction"),
    });
  }

  const isPending = action.isPending;
  const isBusy = isPending || uploadingPhoto;
  const photoErrorMessage =
    photoError === "required"
      ? t("photoRequired")
      : photoError === "too_large"
        ? t("photoTooLarge", { max: Math.max(1, photoMaxMb) })
        : photoError === "invalid"
          ? t("photoInvalid")
          : undefined;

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
                max={today}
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
                value={dayReady ? correctionType : ""}
                onValueChange={handleTypeChange}
                disabled={!dayReady}
              >
                <SelectTrigger
                  id="correction-type"
                  className="h-11 w-full md:h-9"
                  aria-invalid={!!form.formState.errors.correctionType}
                >
                  <SelectValue placeholder={t("selectDateFirst")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MISSING" disabled={!canChooseMissing}>
                    {t("typeOptions.MISSING")}
                  </SelectItem>
                  <SelectItem value="WRONG_TIME" disabled={!canChooseWrong}>
                    {t("typeOptions.WRONG_TIME")}
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldError>
                {fieldError(form.formState.errors.correctionType?.message)}
              </FieldError>
            </Field>

            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 text-sm md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{t("daySummary.title")}</span>
                {statusLabel ? (
                  <Badge variant="secondary">{statusLabel}</Badge>
                ) : null}
              </div>
              {!dateValid ? (
                <p className="text-muted-foreground">
                  {t("daySummary.prompt")}
                </p>
              ) : dayState.loading || dayState.loadedDate !== workDate ? (
                <p className="text-muted-foreground">
                  {t("daySummary.loading")}
                </p>
              ) : dayState.error ? (
                <p className="text-destructive">{t("daySummary.loadError")}</p>
              ) : !context.hasClockIn && !context.hasClockOut ? (
                <p className="text-muted-foreground">
                  {t("daySummary.noRecord")}
                </p>
              ) : (
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-border bg-background p-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("daySummary.checkIn")}
                    </dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {context.hasClockIn
                        ? formatTimeInTimeZone(
                            context.clockInAt,
                            timezone,
                            localeTag,
                          )
                        : t("daySummary.missing")}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-background p-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("daySummary.checkOut")}
                    </dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {context.hasClockOut
                        ? formatTimeInTimeZone(
                            context.clockOutAt,
                            timezone,
                            localeTag,
                          )
                        : t("daySummary.missing")}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            {dayReady && correctionType === "MISSING" ? (
              <Field data-invalid={!!form.formState.errors.missingType}>
                <FieldLabel htmlFor="correction-missing-type">
                  {t("missingTypeLabel")}
                </FieldLabel>
                <Select
                  value={missingType}
                  onValueChange={(value) =>
                    form.setValue(
                      "missingType",
                      value as CorrectionFormValues["missingType"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="correction-missing-type"
                    className="h-11 w-full md:h-9"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem
                      value="MISSING_IN"
                      disabled={context.hasClockIn}
                    >
                      {t("types.MISSING_IN")}
                    </SelectItem>
                    <SelectItem
                      value="MISSING_OUT"
                      disabled={context.hasClockOut}
                    >
                      {t("types.MISSING_OUT")}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.missingType?.message)}
                </FieldError>
              </Field>
            ) : null}

            {dayReady && correctionType === "WRONG_TIME" ? (
              <Field data-invalid={!!form.formState.errors.targetPunch}>
                <FieldLabel htmlFor="correction-target-punch">
                  {t("targetPunchLabel")}
                </FieldLabel>
                <Select
                  value={targetPunch}
                  onValueChange={(value) =>
                    form.setValue(
                      "targetPunch",
                      value as CorrectionFormValues["targetPunch"],
                      { shouldValidate: true },
                    )
                  }
                >
                  <SelectTrigger
                    id="correction-target-punch"
                    className="h-11 w-full md:h-9"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CLOCK_IN" disabled={!context.hasClockIn}>
                      {t("punchCheckIn")}
                    </SelectItem>
                    <SelectItem
                      value="CLOCK_OUT"
                      disabled={!context.hasClockOut}
                    >
                      {t("punchCheckOut")}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldError>
                  {fieldError(form.formState.errors.targetPunch?.message)}
                </FieldError>
              </Field>
            ) : null}

            <Field data-invalid={!!form.formState.errors.time}>
              <FieldLabel htmlFor="correction-time">{timeLabel}</FieldLabel>
              <Input
                id="correction-time"
                type="time"
                className="h-11 md:h-9"
                disabled={!dayReady}
                aria-invalid={!!form.formState.errors.time}
                {...form.register("time")}
              />
              <FieldDescription>{t("timeUsesWorkDate")}</FieldDescription>
              <FieldError>
                {fieldError(form.formState.errors.time?.message)}
              </FieldError>
            </Field>

            <Field data-invalid={photoError !== null} className="md:col-span-2">
              <FieldLabel htmlFor="correction-photo">{t("photo")}</FieldLabel>
              <Input
                key={photoInputKey}
                id="correction-photo"
                type="file"
                accept="image/jpeg,image/png"
                className="h-11 md:h-9"
                required
                aria-required="true"
                aria-invalid={photoError !== null}
                disabled={isBusy}
                onChange={handlePhotoChange}
              />
              {photoPreviewUrl && photoFile ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 p-2">
                  <Image
                    src={photoPreviewUrl}
                    alt={t("photoPreviewAlt")}
                    width={64}
                    height={64}
                    unoptimized
                    className="size-16 shrink-0 rounded-md object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {photoFile.name}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 shrink-0"
                    disabled={isBusy}
                    onClick={clearPhoto}
                  >
                    <Trash02Icon />
                    {t("removePhoto")}
                  </Button>
                </div>
              ) : null}
              <FieldDescription>
                {t("photoHint", { max: Math.max(1, photoMaxMb) })}
              </FieldDescription>
              <FieldError>{photoErrorMessage}</FieldError>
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
              disabled={isBusy || !dayReady}
            >
              {isBusy ? <Spinner /> : <Edit01Icon />}
              {uploadingPhoto
                ? t("uploadingPhoto")
                : isPending
                  ? t("submitting")
                  : t("submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
