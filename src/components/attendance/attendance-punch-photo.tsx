"use client";

import { useState } from "react";
import Image from "next/image";
import { CameraOffIcon, ZoomInIcon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function AttendancePunchPhoto({
  label,
  time,
  photoUrl,
}: {
  label: string;
  time: string;
  photoUrl: string | null;
}) {
  const t = useTranslations("me.attendance.calendar");
  const [open, setOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl;
  const alt = `${label} · ${time}`;

  return (
    <figure className="overflow-hidden rounded-nested-xl border border-border bg-muted/20">
      {showPhoto && photoUrl ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <button
              type="button"
              aria-label={`${t("viewPhoto")} — ${label}`}
              className="group relative block aspect-square w-full overflow-hidden bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <Image
                src={photoUrl}
                alt={alt}
                fill
                unoptimized
                sizes="(max-width: 640px) 50vw, 180px"
                className="object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.03]"
                onError={() => setFailedUrl(photoUrl)}
              />
              <span
                aria-hidden="true"
                className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-[10px] font-medium text-foreground shadow-xs"
              >
                <ZoomInIcon className="size-3" />
                {t("viewPhoto")}
              </span>
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-[min(30rem,calc(100%-2rem))] gap-3 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{label}</DialogTitle>
              <DialogDescription>{time}</DialogDescription>
            </DialogHeader>
            <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-muted">
              <Image
                src={photoUrl}
                alt={alt}
                fill
                unoptimized
                sizes="90vw"
                className="object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : (
        <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 bg-muted/40 p-3 text-center text-muted-foreground">
          <CameraOffIcon aria-hidden="true" className="size-6" />
          <span className="text-xs">{t("noPhoto")}</span>
        </div>
      )}
      <figcaption className="flex items-center justify-between gap-2 border-t border-border px-2.5 py-2 text-xs">
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{time}</span>
      </figcaption>
    </figure>
  );
}
