"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import {
  AlarmClockCheckIcon,
  AlertCircleIcon,
  CameraPlusIcon,
} from "@x1nx3r/altics-react-icons";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { resolveAttendanceActionError } from "./schemas";
import { generateClientRequestId } from "./helpers";
import type { AttendanceDayView } from "./types";

type GeoPosition = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
};

function getCurrentPosition(): Promise<GeoPosition> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.reject(new Error("geolocation_unavailable"));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM:
            Number.isFinite(position.coords.accuracy) &&
            position.coords.accuracy >= 0
              ? Math.round(position.coords.accuracy)
              : null,
        });
      },
      () => reject(new Error("geolocation_denied")),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  });
}

export function PunchCard({
  today,
  timezone,
  day,
  openCheckIn,
  fallbackClockInAt,
  fallbackClockOutAt,
  hasTodayEvents,
  photoRequired,
  wfhEnabled,
  canReadLeave,
}: {
  today: string;
  timezone: string;
  day: AttendanceDayView | null;
  openCheckIn: boolean;
  fallbackClockInAt: string | null;
  fallbackClockOutAt: string | null;
  hasTodayEvents: boolean;
  photoRequired: boolean;
  wfhEnabled: boolean;
  canReadLeave: boolean;
}) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("me.attendance");
  const tAll = useTranslations();
  const [workMode, setWorkMode] = useState<"WFO" | "WFH">("WFO");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [pending, setPending] = useState<"CLOCK_IN" | "CLOCK_OUT" | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contextKey = `${today}:${day?.computedAt ?? ""}:${openCheckIn}`;
  const [errorState, setErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [openState, setOpenState] = useState<{
    key: string;
    value: boolean;
  } | null>(null);
  const error = errorState?.key === contextKey ? errorState.message : null;
  const setError = (message: string | null) =>
    setErrorState(message ? { key: contextKey, message } : null);
  const hasOpenCheckIn =
    openState?.key === contextKey ? openState.value : openCheckIn;
  const translateError = (code: string | null | undefined): string =>
    (tAll as unknown as (key: string) => string)(
      resolveAttendanceActionError(code),
    );
  const timeFormatter = new Intl.DateTimeFormat(
    locale === "id" ? "id-ID" : "en-US",
    { hour: "2-digit", minute: "2-digit", timeZone: timezone },
  );
  const formatInstant = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return timeFormatter.format(parsed);
  };

  async function submitPunch(eventType: "CLOCK_IN" | "CLOCK_OUT") {
    setError(null);
    if (eventType === "CLOCK_OUT" && !hasOpenCheckIn) {
      setError(translateError("NO_OPEN_CHECK_IN"));
      return;
    }
    if (photoRequired && !photoFile) {
      setError(t("photoRequired"));
      return;
    }
    let position: GeoPosition | null = null;
    if (workMode === "WFO") {
      const manualLat = latitude.trim();
      const manualLng = longitude.trim();
      if (manualLat.length > 0 || manualLng.length > 0) {
        const parsedLat = Number(manualLat);
        const parsedLng = Number(manualLng);
        if (
          !Number.isFinite(parsedLat) ||
          !Number.isFinite(parsedLng) ||
          parsedLat < -90 ||
          parsedLat > 90 ||
          parsedLng < -180 ||
          parsedLng > 180
        ) {
          setError(t("coordinatesError"));
          return;
        }
        position = {
          latitude: parsedLat,
          longitude: parsedLng,
          accuracyM: null,
        };
      } else {
        try {
          position = await getCurrentPosition();
        } catch {
          setError(t("locationError"));
          return;
        }
      }
    }
    setPending(eventType);
    try {
      const clientRequestId = generateClientRequestId("punch");
      const form = new FormData();
      form.set("workMode", workMode);
      form.set("client_request_id", clientRequestId);
      if (position) {
        form.set("latitude", String(position.latitude));
        form.set("longitude", String(position.longitude));
        if (position.accuracyM !== null) {
          form.set("accuracyM", String(position.accuracyM));
        }
      }
      if (photoFile) form.set("photo", photoFile);
      const endpoint =
        eventType === "CLOCK_IN"
          ? "/api/v1/attendance/check-in"
          : "/api/v1/attendance/check-out";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Idempotency-Key": clientRequestId },
        body: form,
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      if (!response.ok) {
        setError(translateError(payload?.error?.code ?? null));
        return;
      }
      toast.success(
        eventType === "CLOCK_IN" ? t("checkedIn") : t("checkedOut"),
      );
      setOpenState({ key: contextKey, value: eventType === "CLOCK_IN" });
      setPhotoFile(null);
      setPhotoInputKey((value) => value + 1);
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.refresh();
    } catch {
      setError(translateError(null));
    } finally {
      setPending(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle>{t("todayTitle")}</CardTitle>
            <CardDescription>
              {today} · {timezone}
            </CardDescription>
          </div>
          {day ? (
            <Badge variant="secondary">{t(`statuses.${day.dayStatus}`)}</Badge>
          ) : hasTodayEvents ? (
            <Badge variant="secondary">{t("statuses.PENDING")}</Badge>
          ) : (
            <Badge variant="outline">{t("notPunched")}</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("clockIn")}</dt>
            <dd className="font-medium">
              {formatInstant(day?.clockInAt ?? fallbackClockInAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("clockOut")}</dt>
            <dd className="font-medium">
              {formatInstant(day?.clockOutAt ?? fallbackClockOutAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("worked")}</dt>
            <dd className="font-medium">
              {t("minutes", { count: day?.workedMinutes ?? 0 })}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("late")}</dt>
            <dd className="font-medium">
              {t("minutes", { count: day?.lateMinutes ?? 0 })}
            </dd>
          </div>
        </dl>
        {error ? <FormAlert message={error} /> : null}
        <FieldGroup className="gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="attendance-work-mode">
                {t("workMode")}
              </FieldLabel>
              <Select
                value={workMode}
                onValueChange={(value) =>
                  setWorkMode(value === "WFH" ? "WFH" : "WFO")
                }
              >
                <SelectTrigger id="attendance-work-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WFO">{t("workModeWfo")}</SelectItem>
                  <SelectItem value="WFH" disabled={!wfhEnabled}>
                    {t("workModeWfh")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {photoRequired ? (
              <Field>
                <FieldLabel htmlFor="attendance-photo">{t("photo")}</FieldLabel>
                <Input
                  key={photoInputKey}
                  ref={fileInputRef}
                  id="attendance-photo"
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="user"
                  onChange={(event) =>
                    setPhotoFile(event.target.files?.[0] ?? null)
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {t("photoHint")}
                </p>
              </Field>
            ) : null}
            {workMode === "WFO" ? (
              <>
                <Field>
                  <FieldLabel htmlFor="attendance-latitude">
                    {t("latitude")}
                  </FieldLabel>
                  <Input
                    id="attendance-latitude"
                    inputMode="decimal"
                    value={latitude}
                    onChange={(event) => setLatitude(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="attendance-longitude">
                    {t("longitude")}
                  </FieldLabel>
                  <Input
                    id="attendance-longitude"
                    inputMode="decimal"
                    value={longitude}
                    onChange={(event) => setLongitude(event.target.value)}
                  />
                </Field>
                <p className="text-xs text-muted-foreground sm:col-span-2">
                  {t("coordinatesHint")}
                </p>
              </>
            ) : null}
          </div>
        </FieldGroup>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="w-full sm:w-auto"
            disabled={pending !== null || hasOpenCheckIn}
            onClick={() => submitPunch("CLOCK_IN")}
          >
            {pending === "CLOCK_IN" ? <Spinner /> : <AlarmClockCheckIcon />}
            {pending === "CLOCK_IN" ? t("checkingIn") : t("checkInButton")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            disabled={pending !== null || !hasOpenCheckIn}
            onClick={() => submitPunch("CLOCK_OUT")}
          >
            {pending === "CLOCK_OUT" ? <Spinner /> : <CameraPlusIcon />}
            {pending === "CLOCK_OUT" ? t("checkingOut") : t("checkOutButton")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button asChild variant="outline" size="sm">
            <Link href={"/me/attendance/corrections" as Route}>
              <AlertCircleIcon />
              {t("openCorrections")}
            </Link>
          </Button>
          {canReadLeave ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={"/me/leave" as Route}>{t("openLeave")}</Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
