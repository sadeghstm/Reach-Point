import type {DistanceUnit, LatLng} from '../types';

const EARTH_RADIUS_METERS = 6371000;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Computes exact great-circle distance in meters using the Haversine formula.
 */
export function calculateDistanceMeters(from: LatLng, to: LatLng): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Computes forward azimuth bearing in degrees [0, 360).
 */
export function calculateBearingDegrees(from: LatLng, to: LatLng): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function bearingToCardinal(degrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(degrees / 45) % 8;
  return dirs[index];
}

export function formatDistance(meters: number, unit: DistanceUnit): string {
  const safeMeters = Math.max(0, meters);
  if (unit === 'imperial') {
    const feet = safeMeters * 3.28084;
    if (feet < 1000) {
      return `${Math.round(feet)} ft`;
    }
    const miles = safeMeters / 1609.344;
    return miles < 10 ? `${miles.toFixed(2)} mi` : `${miles.toFixed(1)} mi`;
  }

  if (safeMeters < 1000) {
    return `${Math.round(safeMeters)} m`;
  }
  const km = safeMeters / 1000;
  return km < 10 ? `${km.toFixed(2)} km` : `${km.toFixed(1)} km`;
}

export function formatRadius(radiusMeters: number, unit: DistanceUnit): string {
  if (unit === 'imperial') {
    const feet = radiusMeters * 3.28084;
    if (feet < 1320) {
      return `${Math.round(feet)} ft`;
    }
    const miles = radiusMeters / 1609.344;
    return `${miles.toFixed(2)} mi`;
  }
  if (radiusMeters >= 1000) {
    const km = radiusMeters / 1000;
    return Number.isInteger(km) ? `${km} km` : `${km.toFixed(1)} km`;
  }
  return `${Math.round(radiusMeters)} m`;
}

export function formatCoordinates(lat: number, lng: number, precision = 5): string {
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}

export function isValidLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}

/**
 * Parses coordinate pairs pasted like "37.7749, -122.4194" or "37.7749 -122.4194".
 */
export function parseCoordinatePair(input: string): LatLng | null {
  const trimmed = input.trim();
  const match = trimmed.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!isValidLatitude(lat) || !isValidLongitude(lng)) return null;
  return {lat, lng};
}

/**
 * Moves a coordinate point by a given distance (meters) and bearing (degrees).
 */
export function offsetPosition(origin: LatLng, distanceMeters: number, bearingDeg: number): LatLng {
  const angularDist = distanceMeters / EARTH_RADIUS_METERS;
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDist) +
      Math.cos(lat1) * Math.sin(angularDist) * Math.cos(bearing)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDist) * Math.cos(lat1),
      Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: toDegrees(lat2),
    lng: ((toDegrees(lng2) + 540) % 360) - 180,
  };
}

/**
 * Interpolates smoothly between two coordinates for GPS approach simulation.
 */
export function interpolatePosition(from: LatLng, to: LatLng, progress: number): LatLng {
  const t = Math.min(1, Math.max(0, progress));
  return {
    lat: from.lat + (to.lat - from.lat) * t,
    lng: from.lng + (to.lng - from.lng) * t,
  };
}
