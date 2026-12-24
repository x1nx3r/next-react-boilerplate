export const WORK_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function isValidLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}

export function isValidTimezone(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

type GeofenceFields = {
  latitude?: number | null;
  longitude?: number | null;
  radiusM?: number;
};

/**
 * Validates a site geofence. Coordinates are optional, but when present they
 * must form a complete valid pair; radius must be a positive integer.
 */
export function geofenceValidationErrors(
  input: GeofenceFields,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const hasLatitude = input.latitude !== undefined && input.latitude !== null;
  const hasLongitude =
    input.longitude !== undefined && input.longitude !== null;
  if (hasLatitude !== hasLongitude) {
    errors.latitude = "must_provide_both_coordinates";
    errors.longitude = "must_provide_both_coordinates";
  }
  if (
    hasLatitude &&
    typeof input.latitude === "number" &&
    !isValidLatitude(input.latitude)
  ) {
    errors.latitude = "must_be_between_-90_and_90";
  }
  if (
    hasLongitude &&
    typeof input.longitude === "number" &&
    !isValidLongitude(input.longitude)
  ) {
    errors.longitude = "must_be_between_-180_and_180";
  }
  if (input.radiusM !== undefined) {
    if (!Number.isInteger(input.radiusM) || input.radiusM <= 0) {
      errors.radiusM = "must_be_positive_integer";
    }
  }
  return errors;
}

/**
 * Validates shift minute bounds. A non-overnight shift must end after it
 * starts; a shift flagged `crossesMidnight` must end before it starts.
 */
export function shiftWindowErrors(
  startMinute: number,
  endMinute: number,
  crossesMidnight: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!Number.isInteger(startMinute) || startMinute < 0 || startMinute > 1439) {
    errors.startMinute = "must_be_between_0_and_1439";
  }
  if (!Number.isInteger(endMinute) || endMinute < 0 || endMinute > 1439) {
    errors.endMinute = "must_be_between_0_and_1439";
  }
  if (Object.keys(errors).length > 0) return errors;
  if (crossesMidnight) {
    if (endMinute >= startMinute) {
      errors.crossesMidnight = "must_end_before_start";
    }
  } else if (endMinute <= startMinute) {
    errors.endMinute = "must_be_after_start";
  }
  return errors;
}

/** Inclusive overlap test for effective date periods; null end is open. */
export function periodsOverlap(
  aFrom: Date,
  aTo: Date | null,
  bFrom: Date,
  bTo: Date | null,
): boolean {
  const aStart = aFrom.getTime();
  const aEnd = aTo ? aTo.getTime() : Number.POSITIVE_INFINITY;
  const bStart = bFrom.getTime();
  const bEnd = bTo ? bTo.getTime() : Number.POSITIVE_INFINITY;
  return aStart <= bEnd && bStart <= aEnd;
}

/** Parses HH:MM (24h) into minutes from midnight, returning null if invalid. */
export function timeToMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime(minutes: number): string {
  const safe = Number.isFinite(minutes)
    ? Math.min(1439, Math.max(0, Math.trunc(minutes)))
    : 0;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres between two WGS84 coordinates. */
export function distanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export type GeofenceCheck =
  | { ok: true; distanceM: number; allowedM: number }
  | {
      ok: false;
      code: "OUTSIDE_GEOFENCE";
      distanceM: number;
      allowedM: number;
    };

/** Applies the radiusM + accuracyM geofence rule from the attendance spec. */
export function checkGeofence(input: {
  latitude: number;
  longitude: number;
  siteLatitude: number;
  siteLongitude: number;
  radiusM: number;
  accuracyM?: number | null;
}): GeofenceCheck {
  const accuracy = Math.max(0, input.accuracyM ?? 0);
  const allowedM = input.radiusM + accuracy;
  const distance = distanceMeters(
    input.latitude,
    input.longitude,
    input.siteLatitude,
    input.siteLongitude,
  );
  if (distance <= allowedM) {
    return { ok: true, distanceM: distance, allowedM };
  }
  return {
    ok: false,
    code: "OUTSIDE_GEOFENCE",
    distanceM: distance,
    allowedM,
  };
}
