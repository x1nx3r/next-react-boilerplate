"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  LocationArrowIcon,
  LocationCrosshairsIcon,
  MapMarkerIcon,
  MinusIcon,
  PlusIcon,
  SearchLgIcon,
} from "@x1nx3r/altics-react-icons";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  DEFAULT_SITE_MAP_VIEW,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  osmMapBounds,
  osmMapLink,
  osmMapMarkerPercent,
  osmRadiusWidthPercent,
  osmTileLayout,
  panOsmMapView,
  pickLatLngFromMapClick,
  toValidMapPoint,
  type MapView,
} from "@/lib/attendance/osm-map";

type PlaceSearchResult = {
  id: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
};

type SearchState =
  "idle" | "searching" | "results" | "empty" | "error" | "rateLimited";

export function SiteLocationPicker({
  latitude,
  longitude,
  radiusM,
  onPick,
  onAddressPick,
  shouldSuggestAddress = false,
}: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  radiusM?: number | null;
  onPick: (latitude: number, longitude: number) => void;
  onAddressPick?: (address: string) => void;
  shouldSuggestAddress?: boolean;
}) {
  const t = useTranslations("attendance.siteMap");
  const locale = useLocale();
  const marker = toValidMapPoint(latitude, longitude);
  const [view, setView] = useState<MapView>(() =>
    marker
      ? { lat: marker.lat, lon: marker.lon, zoom: DEFAULT_SITE_MAP_VIEW.zoom }
      : DEFAULT_SITE_MAP_VIEW,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchState, setSearchState] = useState<SearchState>("idle");
  const [results, setResults] = useState<PlaceSearchResult[]>([]);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const searchSeq = useRef(0);
  const reverseSeq = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const tiles = useMemo(() => osmTileLayout(view), [view]);
  const markerPercent = marker ? osmMapMarkerPercent(view, marker) : null;
  const radiusPercent =
    marker && typeof radiusM === "number"
      ? osmRadiusWidthPercent(view, marker, radiusM)
      : null;
  const openMapUrl = osmMapLink(view, marker);
  const trimmedQuery = searchQuery.trim();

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

  async function suggestAddress(lat: number, lon: number) {
    if (!shouldSuggestAddress || !onAddressPick) return;
    const seq = reverseSeq.current + 1;
    reverseSeq.current = seq;
    try {
      const params = new URLSearchParams({
        lat: lat.toFixed(7),
        lon: lon.toFixed(7),
        locale,
      });
      const response = await fetch(
        `/api/v1/attendance/geocode?${params.toString()}`,
      );
      if (!response.ok) return;
      const payload = (await response.json().catch(() => null)) as {
        data?: { address?: string } | null;
      } | null;
      const address = payload?.data?.address?.trim();
      if (address && seq === reverseSeq.current) {
        onAddressPick(address);
      }
    } catch {
      // Reverse geocoding is a best-effort address suggestion.
    }
  }

  function applyPickedPoint(lat: number, lon: number) {
    onPick(lat, lon);
    void suggestAddress(lat, lon);
  }

  function pickAt(xFraction: number, yFraction: number) {
    const picked = pickLatLngFromMapClick(view, xFraction, yFraction);
    applyPickedPoint(
      Number(picked.lat.toFixed(6)),
      Number(picked.lon.toFixed(6)),
    );
  }

  async function runSearch() {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setResults([]);
      setSearchState("empty");
      return;
    }
    const seq = searchSeq.current + 1;
    searchSeq.current = seq;
    setSearchState("searching");
    setResults([]);
    try {
      const bounds = osmMapBounds(view);
      const params = new URLSearchParams({
        q: query,
        locale,
        viewbox: `${bounds.west},${bounds.north},${bounds.east},${bounds.south}`,
      });
      const response = await fetch(
        `/api/v1/attendance/geocode?${params.toString()}`,
      );
      if (seq !== searchSeq.current) return;
      if (response.status === 429) {
        setSearchState("rateLimited");
        return;
      }
      if (!response.ok) {
        setSearchState("error");
        return;
      }
      const payload = (await response.json().catch(() => null)) as {
        data?: PlaceSearchResult[];
      } | null;
      if (seq !== searchSeq.current) return;
      const list = Array.isArray(payload?.data) ? payload.data : [];
      setResults(list);
      setSearchState(list.length > 0 ? "results" : "empty");
    } catch {
      if (seq === searchSeq.current) setSearchState("error");
    }
  }

  function selectResult(result: PlaceSearchResult) {
    onPick(result.latitude, result.longitude);
    const bounds = osmMapBounds(view);
    const inside =
      result.longitude >= bounds.west &&
      result.longitude <= bounds.east &&
      result.latitude >= bounds.south &&
      result.latitude <= bounds.north;
    if (!inside || view.zoom < 16) {
      setView({
        lat: result.latitude,
        lon: result.longitude,
        zoom: Math.max(view.zoom, 16),
      });
    }
    onAddressPick?.(result.address);
    setResults([]);
    setSearchState("idle");
    setSearchQuery(result.label);
  }

  function useMyLocation() {
    setLocationError(null);
    if (
      typeof navigator === "undefined" ||
      typeof navigator.geolocation === "undefined"
    ) {
      setLocationError(t("locationUnavailable"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = Number(position.coords.latitude.toFixed(6));
        const lon = Number(position.coords.longitude.toFixed(6));
        setView((current) => ({
          ...current,
          lat,
          lon,
          zoom: Math.max(current.zoom, 16),
        }));
        applyPickedPoint(lat, lon);
      },
      () => {
        setLocating(false);
        setLocationError(t("locationError"));
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    if (
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 4
    ) {
      drag.moved = true;
    }
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    if (!drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    setView((current) =>
      panOsmMapView(current, dx / rect.width, dy / rect.height),
    );
  }

  function finishPointer(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const wasMoved = drag.moved;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture may already be released.
    }
    if (wasMoved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    pickAt(x, y);
  }

  const radius =
    typeof radiusM === "number" && Number.isFinite(radiusM) && radiusM > 0
      ? Math.round(radiusM)
      : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <SearchLgIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              if (searchState !== "idle") setSearchState("idle");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                void runSearch();
              }
            }}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            autoComplete="off"
            className="pl-9"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => void runSearch()}
          disabled={searchState === "searching" || trimmedQuery.length < 2}
        >
          {searchState === "searching" ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <SearchLgIcon data-icon="inline-start" />
          )}
          {t("search")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={useMyLocation}
          disabled={locating}
        >
          {locating ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <LocationArrowIcon data-icon="inline-start" />
          )}
          {t("useMyLocation")}
        </Button>
      </div>
      {searchState === "empty" ? (
        <p className="text-xs text-muted-foreground" role="status">
          {t("searchEmpty")}
        </p>
      ) : null}
      {searchState === "error" ? (
        <p className="text-xs text-destructive" role="alert">
          {t("searchError")}
        </p>
      ) : null}
      {searchState === "rateLimited" ? (
        <p className="text-xs text-destructive" role="alert">
          {t("searchRateLimited")}
        </p>
      ) : null}
      {locationError ? (
        <p className="text-xs text-destructive" role="alert">
          {locationError}
        </p>
      ) : null}
      {results.length > 0 ? (
        <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-popover text-sm">
          {results.map((result) => (
            <li key={result.id}>
              <button
                type="button"
                onClick={() => selectResult(result)}
                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
              >
                <span className="font-medium">{result.label}</span>
                {result.address !== result.label ? (
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {result.address}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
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
        <div
          role="button"
          tabIndex={0}
          aria-label={t("pickLabel")}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              pickAt(0.5, 0.5);
            }
          }}
          className="absolute inset-0 z-30 cursor-crosshair touch-none outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:cursor-grabbing"
        >
          <span className="sr-only">{t("pickHint")}</span>
        </div>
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
