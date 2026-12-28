"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Image from "next/image";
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

type CameraState = "idle" | "starting" | "live" | "unavailable";
type CameraError = "denied" | "unavailable" | "capture" | null;

export function PunchCamera({
  idPrefix,
  photo,
  photoRequired,
  disabled = false,
  onPhotoChange,
}: {
  idPrefix: string;
  photo: File | null;
  photoRequired: boolean;
  disabled?: boolean;
  onPhotoChange: (file: File | null) => void;
}) {
  const t = useTranslations("me.attendance.camera");
  const tAttendance = useTranslations("me.attendance");
  const [state, setState] = useState<CameraState>("idle");
  const [error, setError] = useState<CameraError>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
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
    return () => {
      requestIdRef.current += 1;
      const stream = streamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      streamRef.current = null;
    };
  }, []);

  function stopStream() {
    requestIdRef.current += 1;
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }

  async function startCamera() {
    setError(null);
    const mediaDevices =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") {
      setState("unavailable");
      setError("unavailable");
      return;
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setState("starting");
    try {
      const mediaStream = await mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (requestId !== requestIdRef.current) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = mediaStream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = mediaStream;
        void video.play().catch(() => undefined);
      }
      setState("live");
    } catch (reason: unknown) {
      if (requestId !== requestIdRef.current) return;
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
    }
  }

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
    stopStream();
    setState("idle");
    onPhotoChange(
      new File([blob], "attendance-photo.jpg", { type: "image/jpeg" }),
    );
  }

  function retake() {
    stopStream();
    setState("idle");
    setError(null);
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
                state === "live" ? "opacity-100" : "hidden",
              )}
            />
            {state === "idle" ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs leading-relaxed text-muted-foreground">
                <CameraOffIcon aria-hidden="true" className="size-7" />
                <span className="font-medium text-foreground">
                  {t("cameraOff")}
                </span>
                <span>{t("cameraOffHint")}</span>
              </div>
            ) : null}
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
      ) : state === "starting" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-10 w-full"
          disabled
        >
          <Spinner />
          {t("starting")}
        </Button>
      ) : state === "unavailable" ? (
        <>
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
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 w-full"
            disabled={disabled}
            onClick={() => void startCamera()}
          >
            <RefreshCw01Icon />
            {t("tryAgain")}
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            size="sm"
            className="h-10 w-full"
            disabled={disabled}
            onClick={() => void startCamera()}
          >
            <Camera01Icon />
            {t("startCamera")}
          </Button>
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
        </>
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
