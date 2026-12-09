import type {LatLng, PlaceSearchResult} from '../types';
import {formatCoordinates, parseCoordinatePair} from '../utils/geo';

interface NominatimItem {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
}

/**
 * Searches places via OpenStreetMap Nominatim and also recognizes direct
 * "lat, lng" coordinate pairs typed straight into the search box.
 */
export async function searchPlaces(
  query: string,
  near?: LatLng | null,
  signal?: AbortSignal
): Promise<PlaceSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const parsedCoord = parseCoordinatePair(trimmed);
  if (parsedCoord) {
    return [
      {
        id: `coord-${parsedCoord.lat}-${parsedCoord.lng}`,
        name: `Coordinates (${formatCoordinates(parsedCoord.lat, parsedCoord.lng, 4)})`,
        displayName: `Exact GPS point · ${formatCoordinates(parsedCoord.lat, parsedCoord.lng, 5)}`,
        lat: parsedCoord.lat,
        lng: parsedCoord.lng,
        isCoordinateMatch: true,
      },
    ];
  }

  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    format: 'jsonv2',
    q: trimmed,
    limit: '6',
    addressdetails: '1',
  });

  if (near) {
    const delta = 0.45;
    params.set(
      'viewbox',
      `${near.lng - delta},${near.lat + delta},${near.lng + delta},${near.lat - delta}`
    );
  }

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error('Place search is temporarily unavailable.');
  }

  const data = (await res.json()) as NominatimItem[];
  return data.map((item) => {
    const firstSegment = item.display_name.split(',')[0]?.trim() || 'Selected Place';
    return {
      id: String(item.place_id),
      name: item.name?.trim() || firstSegment,
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    };
  });
}

/**
 * Optional reverse lookup to give a friendly label when tapping on the map.
 * Silently returns null if offline or rate-limited.
 */
export async function reverseLookupPlace(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<{name: string; address: string} | null> {
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      lat: String(lat),
      lon: String(lng),
      zoom: '17',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {name?: string; display_name?: string};
    if (!data.display_name) return null;
    const parts = data.display_name.split(',').map((p) => p.trim());
    const name = data.name?.trim() || parts.slice(0, 2).join(', ') || 'Pinned Location';
    return {
      name,
      address: data.display_name,
    };
  } catch {
    return null;
  }
}
