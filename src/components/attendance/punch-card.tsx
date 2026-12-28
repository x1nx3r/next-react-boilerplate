"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlarmClockCheckIcon,
  AlertCircleIcon,
  CameraPlusIcon,
  ChevronDownIcon,
  LocationCrosshairsIcon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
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
  canReadLeave?: boolean;
}) {
  const router = useRouter();
  const locale = useLocale();
  const isMobile = useIsMobile();
  const t = useTranslations("me.attendance");
  const tAll = useTranslations();
  const [workMode, setWorkMode] = useState<"WFO" | "WFH">("WFO");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoInputKey, setPhotoInputKey] = useState(0);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [pending, setPending] = useState<"CLOCK_IN" | "CLOCK_OUT" | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [errorState, setErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const contextKey = `${today}:${day?.computedAt ?? ""}:${openCheckIn}`;
  const [openState, setOpenState] = useState<{
    key: string;
    value: boolean;
  } | null>(null);
  const error = errorState?.key === contextKey ? errorState.message : null;
  const setError = (message: string | null) =>
    setErrorState(message ? { key: contextKey, message } : null);
  const hasOpenCheckIn =
    openState?.key === contextKey ? openState.value : openCheckIn;
  const primaryEvent: "CLOCK_IN" | "CLOCK_OUT" = hasOpenCheckIn
    ? "CLOCK_OUT"
    : "CLOCK_IN";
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
      setSheetOpen(false);
      router.refresh();
    } catch {
      setError(translateError(null));
    } finally {
      setPending(null);
    }
  }

  function renderPunchFields(idPrefix: string) {
    return (
      <FieldGroup className="gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-attendance-work-mode`}>
              {t("workMode")}
            </FieldLabel>
            <Select
              value={workMode}
              onValueChange={(value) =>
                setWorkMode(value === "WFH" ? "WFH" : "WFO")
              }
            >
              <SelectTrigger
                id={`${idPrefix}-attendance-work-mode`}
                className="h-11 w-full md:h-9"
              >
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
              <FieldLabel htmlFor={`${idPrefix}-attendance-photo`}>
                {t("photo")}
              </FieldLabel>
              <Input
                key={photoInputKey}
                id={`${idPrefix}-attendance-photo`}
                type="file"
                accept="image/jpeg,image/png"
                capture="user"
                className="h-11 md:h-9"
                onChange={(event) =>
                  setPhotoFile(event.target.files?.[0] ?? null)
                }
              />
              <p className="text-xs text-muted-foreground">{t("photoHint")}</p>
            </Field>
          ) : null}
          {workMode === "WFO" ? (
            <>
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground sm:col-span-2">
                <LocationCrosshairsIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                />
                <p>{t("locationAutoHint")}</p>
              </div>
              <div className="sm:col-span-2">
                <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 w-full justify-between px-2 sm:h-9"
                    >
                      <span className="flex items-center gap-2">
                        <AlertCircleIcon
                          aria-hidden="true"
                          className="size-4"
                        />
                        {t("advancedLocation")}
                      </span>
                      <ChevronDownIcon
                        aria-hidden="true"
                        className={cn(
                          "size-4 motion-safe:transition-transform",
                          advancedOpen && "rotate-180",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="grid gap-4 pt-3 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor={`${idPrefix}-attendance-latitude`}>
                          {t("latitude")}
                        </FieldLabel>
                        <Input
                          id={`${idPrefix}-attendance-latitude`}
                          inputMode="decimal"
                          className="h-11 md:h-9"
                          value={latitude}
                          onChange={(event) => setLatitude(event.target.value)}
                        />
                      </Field>
                      <Field>
                        <FieldLabel
                          htmlFor={`${idPrefix}-attendance-longitude`}
                        >
                          {t("longitude")}
                        </FieldLabel>
                        <Input
                          id={`${idPrefix}-attendance-longitude`}
                          inputMode="decimal"
                          className="h-11 md:h-9"
                          value={longitude}
                          onChange={(event) => setLongitude(event.target.value)}
                        />
                      </Field>
                      <p className="text-xs text-muted-foreground sm:col-span-2">
                        {t("coordinatesHint")}
                      </p>
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            </>
          ) : null}
        </div>
      </FieldGroup>
    );
  }

  const primaryLabel =
    primaryEvent === "CLOCK_IN" ? t("checkInButton") : t("checkOutButton");
  const pendingLabel =
    primaryEvent === "CLOCK_IN" ? t("checkingIn") : t("checkingOut");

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
      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 text-sm sm:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("clockIn")}</dt>
            <dd className="font-medium tabular-nums">
              {formatInstant(day?.clockInAt ?? fallbackClockInAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("clockOut")}</dt>
            <dd className="font-medium tabular-nums">
              {formatInstant(day?.clockOutAt ?? fallbackClockOutAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("worked")}</dt>
            <dd className="font-medium tabular-nums">
              {t("minutes", { count: day?.workedMinutes ?? 0 })}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-muted-foreground">{t("late")}</dt>
            <dd className="font-medium tabular-nums">
              {t("minutes", { count: day?.lateMinutes ?? 0 })}
            </dd>
          </div>
        </dl>

        {!isMobile ? (
          <>
            {error ? <FormAlert message={error} /> : null}
            {renderPunchFields("desktop")}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={pending !== null || hasOpenCheckIn}
                onClick={() => submitPunch("CLOCK_IN")}
              >
                {pending === "CLOCK_IN" ? <Spinner /> : <AlarmClockCheckIcon />}
                {pending === "CLOCK_IN" ? t("checkingIn") : t("checkInButton")}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={pending !== null || !hasOpenCheckIn}
                onClick={() => submitPunch("CLOCK_OUT")}
              >
                {pending === "CLOCK_OUT" ? <Spinner /> : <CameraPlusIcon />}
                {pending === "CLOCK_OUT"
                  ? t("checkingOut")
                  : t("checkOutButton")}
              </Button>
            </div>
          </>
        ) : (
          <Button
            type="button"
            className="h-12 w-full text-base"
            disabled={pending !== null}
            onClick={() => setSheetOpen(true)}
          >
            {primaryEvent === "CLOCK_IN" ? (
              <AlarmClockCheckIcon aria-hidden="true" />
            ) : (
              <CameraPlusIcon aria-hidden="true" />
            )}
            {primaryLabel}
          </Button>
        )}
      </CardContent>

      {isMobile ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[90dvh] gap-0 overflow-hidden p-0 pb-[env(safe-area-inset-bottom)]"
          >
            <SheetHeader className="shrink-0 border-b border-border pr-12">
              <SheetTitle>{primaryLabel}</SheetTitle>
              <SheetDescription>{t("punchSheetDescription")}</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="flex flex-col gap-4">
                {error ? <FormAlert message={error} /> : null}
                {renderPunchFields("punch")}
              </div>
            </div>
            <SheetFooter className="shrink-0 border-t border-border bg-background p-4">
              <Button
                type="button"
                className="h-12 w-full text-base"
                disabled={pending !== null}
                onClick={() => submitPunch(primaryEvent)}
              >
                {pending === primaryEvent ? (
                  <Spinner />
                ) : primaryEvent === "CLOCK_IN" ? (
                  <AlarmClockCheckIcon />
                ) : (
                  <CameraPlusIcon />
                )}
                {pending === primaryEvent ? pendingLabel : primaryLabel}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : null}
    </Card>
  );
}
