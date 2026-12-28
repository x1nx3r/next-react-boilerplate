"use client";
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  AlarmClockCheckIcon,
  AlertCircleIcon,
  CalendarIcon,
  Camera01Icon,
  CameraOffIcon,
  CameraPlusIcon,
  ChevronDownIcon,
  LocationCrosshairsIcon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
import {
  PunchCamera,
  type PunchCameraHandle,
  type PunchCameraState,
} from "./punch-camera";
import { resolveAttendanceActionError } from "./schemas";
import { generateClientRequestId } from "./helpers";
import type { AttendanceDayView } from "./types";

type GeoPosition = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
};

type WorkMode = "WFO" | "WFH";

const WORK_MODE_KEY = "hris.attendance.workMode";
let memoryWorkMode: WorkMode | null = null;

function subscribeWorkMode(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("attendance-work-mode", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("attendance-work-mode", callback);
  };
}

function readStoredWorkMode(): WorkMode {
  if (memoryWorkMode) return memoryWorkMode;
  if (typeof window === "undefined") return "WFO";
  try {
    return window.localStorage.getItem(WORK_MODE_KEY) === "WFH" ? "WFH" : "WFO";
  } catch {
    return "WFO";
  }
}

function getServerWorkMode(): WorkMode {
  return "WFO";
}

function writeWorkMode(mode: WorkMode) {
  memoryWorkMode = mode;
  try {
    window.localStorage.setItem(WORK_MODE_KEY, mode);
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
  window.dispatchEvent(new Event("attendance-work-mode"));
}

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
  photoRequired,
  wfhEnabled,
  canReadHistory = false,
}: {
  today: string;
  timezone: string;
  day: AttendanceDayView | null;
  openCheckIn: boolean;
  fallbackClockInAt: string | null;
  fallbackClockOutAt: string | null;
  photoRequired: boolean;
  wfhEnabled: boolean;
  canReadHistory?: boolean;
  canReadLeave?: boolean;
}) {
  const router = useRouter();
  const locale = useLocale();
  const isMobile = useIsMobile();
  const t = useTranslations("me.attendance");
  const tCommon = useTranslations("common");
  const tAll = useTranslations();
  const storedWorkMode = useSyncExternalStore(
    subscribeWorkMode,
    readStoredWorkMode,
    getServerWorkMode,
  );
  const workMode: WorkMode =
    storedWorkMode === "WFH" && wfhEnabled ? "WFH" : "WFO";
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [pending, setPending] = useState<"CLOCK_IN" | "CLOCK_OUT" | null>(null);
  const [stageOpen, setStageOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [cameraState, setCameraState] = useState<PunchCameraState>("starting");
  const cameraRef = useRef<PunchCameraHandle>(null);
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
  const primaryLabel =
    primaryEvent === "CLOCK_IN" ? t("checkInButton") : t("checkOutButton");
  const pendingLabel =
    primaryEvent === "CLOCK_IN" ? t("checkingIn") : t("checkingOut");
  const captureLabel =
    primaryEvent === "CLOCK_IN"
      ? t("takePhotoAndCheckIn")
      : t("takePhotoAndCheckOut");
  const translateError = (code: string | null | undefined): string =>
    (tAll as unknown as (key: string) => string)(
      resolveAttendanceActionError(code),
    );
  const localeTag = locale === "id" ? "id-ID" : "en-US";
  const dateLabel = new Intl.DateTimeFormat(localeTag, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${today}T00:00:00.000Z`));
  const timeFormatter = new Intl.DateTimeFormat(localeTag, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  });
  const formatInstant = (value: string | null): string => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return timeFormatter.format(parsed);
  };

  async function submitPunch(
    eventType: "CLOCK_IN" | "CLOCK_OUT",
    photoOverride?: File | null,
  ) {
    const photo = photoOverride ?? photoFile;
    setError(null);
    if (eventType === "CLOCK_OUT" && !hasOpenCheckIn) {
      setError(translateError("NO_OPEN_CHECK_IN"));
      return;
    }
    if (photoRequired && !photo) {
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
          setAdvancedOpen(true);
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
          setAdvancedOpen(true);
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
      if (photo) form.set("photo", photo);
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
      setStageOpen(false);
      setSheetOpen(false);
      setAdvancedOpen(false);
      setCameraState("starting");
      router.refresh();
    } catch {
      setError(translateError(null));
    } finally {
      setPending(null);
    }
  }

  function closeStage() {
    if (pending !== null) return;
    setStageOpen(false);
    setSheetOpen(false);
    setPhotoFile(null);
    setError(null);
    setCameraState("starting");
  }

  function handleRestingAction() {
    setError(null);
    if (!photoRequired) {
      void submitPunch(primaryEvent);
      return;
    }
    setPhotoFile(null);
    setCameraState("starting");
    if (isMobile) {
      setSheetOpen(true);
    } else {
      setStageOpen(true);
    }
  }

  function handleFallbackPhoto(file: File | null) {
    setPhotoFile(file);
    if (file) {
      void submitPunch(primaryEvent, file);
    }
  }

  async function captureAndSubmit() {
    const file = await cameraRef.current?.capture();
    if (!file) return;
    setPhotoFile(file);
    await submitPunch(primaryEvent, file);
  }

  function renderWorkModeToggle() {
    return (
      <div
        role="group"
        aria-label={t("workMode")}
        className="grid grid-cols-2 gap-1 rounded-nested-2xl border border-border/70 bg-muted/40 p-1 max-md:p-0.5"
      >
        <button
          type="button"
          aria-pressed={workMode === "WFO"}
          disabled={pending !== null}
          onClick={() => writeWorkMode("WFO")}
          className={cn(
            "inline-flex h-11 items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 md:h-9",
            workMode === "WFO"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("workModeWfo")}
        </button>
        <button
          type="button"
          aria-pressed={workMode === "WFH"}
          disabled={!wfhEnabled || pending !== null}
          onClick={() => writeWorkMode("WFH")}
          className={cn(
            "inline-flex h-11 items-center justify-center rounded-lg px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 md:h-9",
            workMode === "WFH"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t("workModeWfh")}
        </button>
      </div>
    );
  }

  function renderAdvancedLocation(idPrefix: string) {
    return (
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-auto min-h-10 w-full justify-between gap-2 px-2 py-2 text-left text-xs whitespace-normal md:min-h-9 md:text-sm"
          >
            <span className="flex min-w-0 items-center gap-2">
              <AlertCircleIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0 break-words">
                {t("advancedLocation")}
              </span>
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 motion-safe:transition-transform",
                advancedOpen && "rotate-180",
              )}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="grid gap-3 pt-2 sm:grid-cols-2">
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
              <FieldLabel htmlFor={`${idPrefix}-attendance-longitude`}>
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
            <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
              {t("coordinatesHint")}
            </p>
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  }

  function renderActionButton() {
    const isPending = pending !== null;
    let label = primaryLabel;
    let disabled = isPending;
    let icon =
      primaryEvent === "CLOCK_IN" ? (
        <AlarmClockCheckIcon aria-hidden="true" />
      ) : (
        <CameraPlusIcon aria-hidden="true" />
      );
    if (isPending) {
      label = pendingLabel;
      icon = <Spinner />;
    } else if (photoFile) {
      label = primaryLabel;
    } else if (photoRequired) {
      if (cameraState === "live") {
        label = captureLabel;
        icon = <Camera01Icon aria-hidden="true" />;
      } else if (cameraState === "starting") {
        label = t("camera.starting");
        icon = <Spinner />;
        disabled = true;
      } else {
        label = t("camera.unavailable");
        icon = <CameraOffIcon aria-hidden="true" />;
        disabled = true;
      }
    }
    return (
      <Button
        type="button"
        className="h-11 w-full text-sm md:h-10"
        disabled={disabled || isPending}
        onClick={() => {
          if (photoFile || !photoRequired) {
            void submitPunch(primaryEvent, photoFile ?? undefined);
          } else {
            void captureAndSubmit();
          }
        }}
      >
        {icon}
        {label}
      </Button>
    );
  }

  function renderStage(idPrefix: string, inSheet: boolean) {
    return (
      <div
        className={cn(
          "grid gap-3",
          inSheet
            ? "grid-cols-1"
            : "md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:gap-5",
        )}
      >
        <PunchCamera
          ref={cameraRef}
          idPrefix={idPrefix}
          photo={photoFile}
          photoRequired={photoRequired}
          disabled={pending !== null}
          aspectClassName={inSheet ? "aspect-[4/3]" : "aspect-square"}
          onPhotoChange={handleFallbackPhoto}
          onStateChange={setCameraState}
        />
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          {error ? <FormAlert message={error} /> : null}
          <FieldGroup className="gap-3 md:gap-4">
            <Field>
              <FieldLabel>{t("workMode")}</FieldLabel>
              {renderWorkModeToggle()}
            </Field>
            {workMode === "WFO" ? (
              <>
                <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-2.5 text-xs leading-relaxed text-muted-foreground md:p-3">
                  <LocationCrosshairsIcon
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary"
                  />
                  <p>{t("locationAutoHint")}</p>
                </div>
                {renderAdvancedLocation(idPrefix)}
              </>
            ) : null}
          </FieldGroup>
          {!inSheet ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 sm:flex-1">{renderActionButton()}</div>
              <Button
                type="button"
                variant="ghost"
                className="h-11 w-full sm:w-auto"
                disabled={pending !== null}
                onClick={closeStage}
              >
                {tCommon("cancel")}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const restingButton = (
    <Button
      type="button"
      className="h-12 w-full rounded-nested-2xl text-sm font-medium max-md:h-14 max-md:text-[15px] max-md:font-semibold sm:w-auto sm:min-w-44 sm:rounded-nested-xl md:h-10"
      disabled={pending !== null}
      onClick={handleRestingAction}
    >
      {pending !== null ? (
        <Spinner />
      ) : primaryEvent === "CLOCK_IN" ? (
        <AlarmClockCheckIcon aria-hidden="true" />
      ) : (
        <CameraPlusIcon aria-hidden="true" />
      )}
      {pending !== null ? pendingLabel : primaryLabel}
    </Button>
  );

  return (
    <Card className="overflow-hidden rounded-2xl border-border/70 shadow-sm">
      <CardHeader className="gap-2 max-md:gap-0 max-md:px-4 max-md:pt-4 max-md:pb-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground max-md:hidden">
              {t("todayTitle")}
            </p>
            <p className="text-sm font-semibold text-foreground md:hidden">
              {t("todayTitle")}
            </p>
            <CardTitle className="font-heading text-2xl leading-tight font-medium tracking-tight text-foreground max-md:hidden sm:text-[1.75rem]">
              {dateLabel}
            </CardTitle>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 md:hidden">
            {canReadHistory ? (
              <Button
                asChild
                variant="ghost"
                size="icon-sm"
                className="size-11 rounded-full text-muted-foreground"
              >
                <Link
                  href={"/me/attendance/history" as Route}
                  aria-label={t("historyTitle")}
                  title={t("historyTitle")}
                >
                  <CalendarIcon aria-hidden="true" />
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              className="size-11 rounded-full text-muted-foreground"
            >
              <Link
                href={"/me/attendance/corrections" as Route}
                aria-label={t("openCorrections")}
                title={t("openCorrections")}
              >
                <AlertCircleIcon aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 max-md:gap-3 max-md:px-4 max-md:pt-3 max-md:pb-4">
        <dl className="grid grid-cols-4 gap-2">
          <div className="rounded-nested-2xl border border-border/60 bg-muted/30 px-3 py-2.5 max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0">
            <dt className="text-[11px] font-medium text-muted-foreground max-md:text-[10px] max-md:leading-tight">
              {t("clockIn")}
            </dt>
            <dd className="mt-1 text-base font-medium tabular-nums max-md:mt-0.5 max-md:text-[15px] max-md:leading-tight max-md:font-semibold md:text-lg">
              {formatInstant(day?.clockInAt ?? fallbackClockInAt)}
            </dd>
          </div>
          <div className="rounded-nested-2xl border border-border/60 bg-muted/30 px-3 py-2.5 max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0">
            <dt className="text-[11px] font-medium text-muted-foreground max-md:text-[10px] max-md:leading-tight">
              {t("clockOut")}
            </dt>
            <dd className="mt-1 text-base font-medium tabular-nums max-md:mt-0.5 max-md:text-[15px] max-md:leading-tight max-md:font-semibold md:text-lg">
              {formatInstant(day?.clockOutAt ?? fallbackClockOutAt)}
            </dd>
          </div>
          <div className="rounded-nested-2xl border border-border/60 bg-muted/30 px-3 py-2.5 max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0">
            <dt className="text-[11px] font-medium text-muted-foreground max-md:text-[10px] max-md:leading-tight">
              {t("worked")}
            </dt>
            <dd className="mt-1 text-base font-medium tabular-nums max-md:mt-0.5 max-md:text-[15px] max-md:leading-tight max-md:font-semibold md:text-lg">
              {t("minutes", { count: day?.workedMinutes ?? 0 })}
            </dd>
          </div>
          <div className="rounded-nested-2xl border border-border/60 bg-muted/30 px-3 py-2.5 max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0">
            <dt className="text-[11px] font-medium text-muted-foreground max-md:text-[10px] max-md:leading-tight">
              {t("late")}
            </dt>
            <dd className="mt-1 text-base font-medium tabular-nums max-md:mt-0.5 max-md:text-[15px] max-md:leading-tight max-md:font-semibold md:text-lg">
              {t("minutes", { count: day?.lateMinutes ?? 0 })}
            </dd>
          </div>
        </dl>

        {!isMobile && stageOpen ? (
          renderStage("desktop", false)
        ) : (
          <>
            {error ? <FormAlert message={error} /> : null}
            <div className="flex flex-col gap-3 max-md:gap-2.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex w-full flex-col gap-1.5 sm:max-w-xs">
                <span className="hidden text-xs font-medium text-muted-foreground sm:block">
                  {t("workMode")}
                </span>
                {renderWorkModeToggle()}
              </div>
              {restingButton}
            </div>
            {error && workMode === "WFO" && !photoRequired ? (
              <div className="rounded-nested-xl border border-border p-2">
                {renderAdvancedLocation("resting")}
              </div>
            ) : null}
          </>
        )}
      </CardContent>

      {isMobile ? (
        <Sheet
          open={sheetOpen}
          onOpenChange={(next) => {
            if (next) setSheetOpen(true);
            else closeStage();
          }}
        >
          <SheetContent
            side="bottom"
            className="max-h-[90dvh] gap-0 overflow-hidden p-0 pb-[env(safe-area-inset-bottom)]"
          >
            <SheetHeader className="shrink-0 border-b border-border pr-12">
              <SheetTitle>{primaryLabel}</SheetTitle>
              <SheetDescription>{t("punchSheetDescription")}</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {renderStage("punch", true)}
            </div>
            <SheetFooter className="shrink-0 border-t border-border bg-background p-4">
              {renderActionButton()}
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : null}
    </Card>
  );
}
