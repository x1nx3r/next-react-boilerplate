"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { ChangeEvent } from "react";
import {
  Camera01Icon,
  CameraOffIcon,
  RefreshCw01Icon,
  Upload01Icon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type CameraState = "starting" | "live" | "unavailable";
type CameraError = "denied" | "unavailable" | "capture" | null;

export function PunchCamera({
  idPrefix,
  photo,
  photoRequired,
  disabled = false,
  inSheet = false,
  onPhotoChange,
}: {
  idPrefix: string;
  photo: File | null;
  photoRequired: boolean;
  disabled?: boolean;
  inSheet?: boolean;
  onPhotoChange: (file: File | null) => void;
}) {
  const t = useTranslations("me.attendance.camera");
  const tAttendance = useTranslations("me.attendance");
  const [state, setState] = useState<CameraState>("starting");
  const [error, setError] = useState<CameraError>(null);
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrl = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo],
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (photo) return;
    const videoElement = videoRef.current;
    if (
      !inSheet &&
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(max-width: 767px)").matches
    ) {
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;

    const mediaDevices =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") {
      void Promise.resolve().then(() => {
        if (cancelled) return;
        setState("unavailable");
        setError("unavailable");
      });
    } else {
      void mediaDevices
        .getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 720 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        .then((mediaStream) => {
          if (cancelled) {
            mediaStream.getTracks().forEach((track) => track.stop());
            return;
          }
          stream = mediaStream;
          if (videoElement) {
            videoElement.srcObject = mediaStream;
            void videoElement.play().catch(() => undefined);
          }
          setState("live");
          setError(null);
        })
        .catch((reason: unknown) => {
          if (cancelled) return;
          const name =
            reason && typeof reason === "object"
              ? (reason as { name?: unknown }).name
              : "";
          setState("unavailable");
          setError(
            name === "NotAllowedError" ||
              name === "SecurityError" ||
              name === "PermissionDeniedError"
              ? "denied"
              : "unavailable",
          );
        });
    }

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoElement) videoElement.srcObject = null;
    };
  }, [attempt, inSheet, photo]);

  async function takePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const scale = Math.min(
      1,
      720 / Math.max(video.videoWidth, video.videoHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      setError("capture");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.9);
    });
    if (!blob) {
      setError("capture");
      return;
    }
    setError(null);
    onPhotoChange(
      new File([blob], "attendance-photo.jpg", { type: "image/jpeg" }),
    );
  }

  function retake() {
    setState("starting");
    setError(null);
    setAttempt((value) => value + 1);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onPhotoChange(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    setError(null);
    onPhotoChange(file);
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-border bg-muted">
        {photo && previewUrl ? (
          <Image
            src={previewUrl}
            alt={t("previewAlt")}
            fill
            unoptimized
            className="object-cover"
          />
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={cn(
                "size-full scale-x-[-1] object-cover",
                state === "live" ? "opacity-100" : "opacity-0",
              )}
            />
            {state === "starting" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground">
                <Spinner />
                <span>{t("starting")}</span>
              </div>
            ) : null}
            {state === "unavailable" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs leading-relaxed text-muted-foreground">
                <CameraOffIcon aria-hidden="true" className="size-7" />
                <span className="font-medium text-foreground">
                  {error === "denied" ? t("denied") : t("unavailable")}
                </span>
                <span>{t("hint")}</span>
              </div>
            ) : null}
            {state === "live" ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
              >
                <div className="absolute inset-5 rounded-full border-2 border-dashed border-primary/50" />
              </div>
            ) : null}
          </>
        )}
        {photo ? (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-[10px] font-medium text-foreground shadow-xs">
            <span className="size-1.5 rounded-full bg-success" />
            {t("photoReady")}
          </span>
        ) : state === "live" ? (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-[10px] font-medium text-foreground shadow-xs">
            <span className="size-1.5 rounded-full bg-success motion-safe:animate-pulse" />
            {t("live")}
          </span>
        ) : null}
      </div>
      {photo ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full"
          disabled={disabled}
          onClick={retake}
        >
          <RefreshCw01Icon />
          {t("retake")}
        </Button>
      ) : state === "live" ? (
        <>
          <Button
            type="button"
            size="sm"
            className="h-10 w-full"
            disabled={disabled}
            onClick={() => void takePhoto()}
          >
            <Camera01Icon />
            {t("takePhoto")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 w-full"
            disabled={disabled}
            onClick={openFilePicker}
          >
            <Upload01Icon />
            {t("uploadPhoto")}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full"
          disabled={disabled}
          onClick={openFilePicker}
        >
          <Upload01Icon />
          {t("uploadPhoto")}
        </Button>
      )}
      {!photo && photoRequired ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {tAttendance("photoHint")}
        </p>
      ) : null}
      {error === "capture" ? (
        <p className="text-xs text-destructive">{t("captureError")}</p>
      ) : null}
      <input
        ref={fileInputRef}
        id={`${idPrefix}-attendance-photo`}
        name="photo"
        type="file"
        accept="image/jpeg,image/png"
        capture="user"
        className="sr-only"
        aria-label={tAttendance("photo")}
        onChange={handleFileChange}
      />
    </div>
  );
}
