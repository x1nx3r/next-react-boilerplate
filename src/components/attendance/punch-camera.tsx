"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ChangeEvent } from "react";
import Image from "next/image";
import {
  CameraOffIcon,
  RefreshCw01Icon,
  Upload01Icon,
} from "@x1nx3r/altics-react-icons";
import { cn } from "cn";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type PunchCameraState = "starting" | "live" | "unavailable";
export type PunchCameraHandle = {
  capture: () => Promise<File | null>;
};

type CameraError = "denied" | "unavailable" | "capture" | null;

export const PunchCamera = forwardRef<
  PunchCameraHandle,
  {
    idPrefix: string;
    photo: File | null;
    photoRequired: boolean;
    disabled?: boolean;
    aspectClassName?: string;
    onPhotoChange: (file: File | null) => void;
    onStateChange?: (state: PunchCameraState) => void;
  }
>(function PunchCamera(
  {
    idPrefix,
    photo,
    photoRequired,
    disabled = false,
    aspectClassName = "aspect-square",
    onPhotoChange,
    onStateChange,
  },
  ref,
) {
  const t = useTranslations("me.attendance.camera");
  const tAttendance = useTranslations("me.attendance");
  const [state, setStateInternal] = useState<PunchCameraState>("starting");
  const [error, setError] = useState<CameraError>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrl = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo],
  );

  const updateState = useCallback(
    (next: PunchCameraState) => {
      setStateInternal(next);
      onStateChange?.(next);
    },
    [onStateChange],
  );

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) video.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    const mediaDevices =
      typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== "function") {
      await Promise.resolve();
      updateState("unavailable");
      setError("unavailable");
      return;
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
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
      updateState("live");
      setError(null);
    } catch (reason: unknown) {
      if (requestId !== requestIdRef.current) return;
      const name =
        reason && typeof reason === "object"
          ? (reason as { name?: unknown }).name
          : "";
      updateState("unavailable");
      setError(
        name === "NotAllowedError" ||
          name === "SecurityError" ||
          name === "PermissionDeniedError"
          ? "denied"
          : "unavailable",
      );
    }
  }, [stopStream, updateState]);

  useEffect(() => {
    void startCamera();
    return () => {
      requestIdRef.current += 1;
      stopStream();
    };
  }, [startCamera, stopStream]);

  const capturePhoto = useCallback(async (): Promise<File | null> => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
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
      return null;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.9);
    });
    if (!blob) {
      setError("capture");
      return null;
    }
    setError(null);
    stopStream();
    return new File([blob], "attendance-photo.jpg", { type: "image/jpeg" });
  }, [stopStream]);

  useImperativeHandle(ref, () => ({ capture: capturePhoto }), [capturePhoto]);

  function retake() {
    setError(null);
    updateState("starting");
    if (fileInputRef.current) fileInputRef.current.value = "";
    onPhotoChange(null);
    void startCamera();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    stopStream();
    setError(null);
    onPhotoChange(file);
  }

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function tryAgain() {
    setError(null);
    updateState("starting");
    void startCamera();
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        className={cn(
          aspectClassName,
          "relative w-full overflow-hidden rounded-nested-2xl border border-border bg-muted",
        )}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={cn(
            "size-full scale-x-[-1] object-cover",
            state === "live" && !photo ? "opacity-100" : "hidden",
          )}
        />
        {photo && previewUrl ? (
          <Image
            src={previewUrl}
            alt={t("previewAlt")}
            fill
            unoptimized
            className="object-cover"
          />
        ) : null}
        {!photo && state === "starting" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted-foreground">
            <Spinner />
            <span>{t("starting")}</span>
          </div>
        ) : null}
        {!photo && state === "unavailable" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-xs leading-relaxed text-muted-foreground">
            <CameraOffIcon aria-hidden="true" className="size-7" />
            <span className="font-medium text-foreground">
              {error === "denied" ? t("denied") : t("unavailable")}
            </span>
            <span>{t("hint")}</span>
          </div>
        ) : null}
        {!photo && state === "live" ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <div className="absolute inset-5 rounded-full border-2 border-dashed border-primary/50" />
          </div>
        ) : null}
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
            onClick={tryAgain}
          >
            <RefreshCw01Icon />
            {t("tryAgain")}
          </Button>
        </>
      ) : null}
      {!photo && photoRequired && state !== "live" ? (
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
});
