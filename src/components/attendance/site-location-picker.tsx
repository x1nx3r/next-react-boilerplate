"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  LocationCrosshairsIcon,
  MapMarkerIcon,
  MinusIcon,
  PlusIcon,
} from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_SITE_MAP_VIEW,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  osmMapLink,
  osmMapMarkerPercent,
  osmRadiusWidthPercent,
  osmTileLayout,
  pickLatLngFromMapClick,
  toValidMapPoint,
  type MapView,
} from "@/lib/attendance/osm-map";

export function SiteLocationPicker({
  latitude,
  longitude,
  radiusM,
  onPick,
}: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  radiusM?: number | null;
  onPick: (latitude: number, longitude: number) => void;
}) {
  const t = useTranslations("attendance.siteMap");
  const marker = toValidMapPoint(latitude, longitude);
  const [view, setView] = useState<MapView>(() =>
    marker
      ? { lat: marker.lat, lon: marker.lon, zoom: DEFAULT_SITE_MAP_VIEW.zoom }
      : DEFAULT_SITE_MAP_VIEW,
  );
  const tiles = useMemo(() => osmTileLayout(view), [view]);
  const markerPercent = marker ? osmMapMarkerPercent(view, marker) : null;
  const radiusPercent =
    marker && typeof radiusM === "number"
      ? osmRadiusWidthPercent(view, marker, radiusM)
      : null;
  const openMapUrl = osmMapLink(view, marker);

  function zoomBy(delta: number) {
    setView((current) => ({
      ...current,
      zoom: Math.min(
        MAX_MAP_ZOOM,
        Math.max(MIN_MAP_ZOOM, current.zoom + delta),
      ),
    }));
  }

  function recenter() {
    if (!marker) return;
    setView((current) => ({ ...current, lat: marker.lat, lon: marker.lon }));
  }

  function handlePick(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const hasPointer = event.clientX !== 0 || event.clientY !== 0;
    const x = hasPointer ? (event.clientX - rect.left) / rect.width : 0.5;
    const y = hasPointer ? (event.clientY - rect.top) / rect.height : 0.5;
    const picked = pickLatLngFromMapClick(view, x, y);
    onPick(Number(picked.lat.toFixed(6)), Number(picked.lon.toFixed(6)));
  }

  const radius =
    typeof radiusM === "number" && Number.isFinite(radiusM) && radiusM > 0
      ? Math.round(radiusM)
      : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-border bg-muted">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          {tiles.map((tile) => (
            <Image
              key={tile.key}
              src={`https://tile.openstreetmap.org/${tile.z}/${tile.x}/${tile.y}.png`}
              alt=""
              width={256}
              height={256}
              unoptimized
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                left: `${tile.leftPct}%`,
                top: `${tile.topPct}%`,
                width: `${tile.widthPct}%`,
                height: `${tile.heightPct}%`,
              }}
            />
          ))}
        </div>
        {markerPercent && radiusPercent !== null && radiusPercent > 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-10 rounded-full border border-primary/60 bg-primary/10"
            style={{
              left: `${markerPercent.leftPct}%`,
              top: `${markerPercent.topPct}%`,
              width: `${Math.min(200, radiusPercent * 2)}%`,
              aspectRatio: "1",
              transform: "translate(-50%, -50%)",
            }}
          />
        ) : null}
        {markerPercent ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full text-primary drop-shadow"
            style={{
              left: `${markerPercent.leftPct}%`,
              top: `${markerPercent.topPct}%`,
            }}
          >
            <MapMarkerIcon className="size-7" />
          </span>
        ) : null}
        <button
          type="button"
          aria-label={t("pickLabel")}
          onClick={handlePick}
          className="absolute inset-0 z-30 cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
        >
          <span className="sr-only">{t("pickHint")}</span>
        </button>
        <div className="pointer-events-none absolute top-2 right-2 z-40 flex flex-col gap-1">
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className="pointer-events-auto shadow-sm"
            aria-label={t("zoomIn")}
            onClick={() => zoomBy(1)}
          >
            <PlusIcon />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className="pointer-events-auto shadow-sm"
            aria-label={t("zoomOut")}
            onClick={() => zoomBy(-1)}
          >
            <MinusIcon />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="secondary"
            className="pointer-events-auto shadow-sm"
            aria-label={t("recenter")}
            disabled={!marker}
            onClick={recenter}
          >
            <LocationCrosshairsIcon />
          </Button>
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2 z-40 max-w-[calc(100%-1rem)] rounded-md bg-background/90 px-2 py-1 text-[11px] font-medium text-foreground shadow-sm">
          {marker
            ? t("selected", {
                lat: marker.lat.toFixed(6),
                lon: marker.lon.toFixed(6),
              })
            : t("noSelection")}
          {radius !== null ? ` · ${t("radius", { radius })}` : ""}
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1">{t("hint")}</span>
        <a
          href={openMapUrl}
          target="_blank"
          rel="noreferrer"
          className="underline-offset-4 hover:text-foreground hover:underline"
        >
          © OpenStreetMap contributors
        </a>
      </div>
    </div>
  );
}
