import L from 'leaflet';
import {Crosshair, Layers, Loader2, LocateFixed, MapPin, Search, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {searchPlaces} from '../services/placeSearch';
import type {
  DestinationTarget,
  DistanceUnit,
  GpsReading,
  LatLng,
  PlaceSearchResult,
  ThemeMode,
  TripStatus,
} from '../types';
import {formatCoordinates, formatRadius} from '../utils/geo';

interface ReachMapProps {
  theme: ThemeMode;
  target: DestinationTarget | null;
  userGps: GpsReading | null;
  tripStatus: TripStatus;
  distanceMeters: number | null;
  distanceUnit: DistanceUnit;
  gpsLoading: boolean;
  onMapSelectPoint: (coords: LatLng) => void;
  onSearchSelectPlace: (result: PlaceSearchResult) => void;
  onRequestLocateMe: () => void;
}

interface TileProvider {
  id: 'osm' | 'carto' | 'esri';
  label: string;
  getUrl: (theme: ThemeMode) => string;
  subdomains?: string;
  attribution: string;
  invertInDark: boolean;
  maxZoom: number;
}

const TILE_PROVIDERS: TileProvider[] = [
  {
    id: 'osm',
    label: 'OpenStreetMap',
    getUrl: () => 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    invertInDark: true,
    maxZoom: 19,
  },
  {
    id: 'carto',
    label: 'Carto Map',
    getUrl: (theme) =>
      theme === 'dark'
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    invertInDark: false,
    maxZoom: 19,
  },
  {
    id: 'esri',
    label: 'Esri Streets',
    getUrl: () =>
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    invertInDark: true,
    maxZoom: 18,
  },
];

function createDestinationIcon(status: TripStatus): L.DivIcon {
  const ringColor =
    status === 'arrived'
      ? '#10B981'
      : status === 'armed'
        ? '#059669'
        : '#0F172A';
  const fillColor = status === 'arrived' ? '#10B981' : '#059669';

  return L.divIcon({
    className: 'reachpoint-target-marker',
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    html: `
      <div style="width:36px;height:44px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 10px rgba(15,23,42,0.38));">
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M18 2C9.71573 2 3 8.71573 3 17C3 28.25 18 42 18 42C18 42 33 28.25 33 17C33 8.71573 26.2843 2 18 2Z" fill="${fillColor}" stroke="#FFFFFF" stroke-width="2.5"/>
          <circle cx="18" cy="17" r="6" fill="#FFFFFF"/>
          <circle cx="18" cy="17" r="2.6" fill="${ringColor}"/>
        </svg>
      </div>
    `,
  });
}

function createUserIcon(isSimulated?: boolean): L.DivIcon {
  const color = isSimulated ? '#F59E0B' : '#2563EB';
  return L.divIcon({
    className: 'reachpoint-user-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span style="width:16px;height:16px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.45);display:block;"></span>
      </div>
    `,
  });
}

export const ReachMap: React.FC<ReachMapProps> = ({
  theme,
  target,
  userGps,
  tripStatus,
  distanceMeters,
  distanceUnit,
  gpsLoading,
  onMapSelectPoint,
  onSearchSelectPlace,
  onRequestLocateMe,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const targetMarkerRef = useRef<L.Marker | null>(null);
  const geofenceCircleRef = useRef<L.Circle | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const hasCenteredInitialUserRef = useRef(false);

  const tripStatusRef = useRef(tripStatus);
  const onMapSelectPointRef = useRef(onMapSelectPoint);
  tripStatusRef.current = tripStatus;
  onMapSelectPointRef.current = onMapSelectPoint;

  const [providerIndex, setProviderIndex] = useState(0);
  const [providerToast, setProviderToast] = useState<string | null>(null);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const failedProvidersRef = useRef<Set<number>>(new Set());

  const [lockedNotice, setLockedNotice] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const activeProvider = TILE_PROVIDERS[providerIndex];

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = target
      ? [target.lat, target.lng]
      : userGps
        ? [userGps.lat, userGps.lng]
        : [37.7749, -122.4194];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: target ? 14 : 13,
      zoomControl: false,
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (tripStatusRef.current !== 'idle') {
        setLockedNotice(true);
        window.setTimeout(() => setLockedNotice(false), 2600);
        return;
      }
      onMapSelectPointRef.current({lat: e.latlng.lat, lng: e.latlng.lng});
    });

    mapRef.current = map;

    const rafId = window.requestAnimationFrame(() => map.invalidateSize({animate: false}));
    const timerId = window.setTimeout(() => map.invalidateSize({animate: false}), 250);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({animate: false});
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      targetMarkerRef.current = null;
      geofenceCircleRef.current = null;
      userMarkerRef.current = null;
      accuracyCircleRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  // Mount & automatically fail over tile layer when provider or theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const provider = TILE_PROVIDERS[providerIndex];
    let loadedCount = 0;
    let errorCount = 0;
    let switched = false;

    const options: L.TileLayerOptions = {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
    };
    if (provider.subdomains) {
      options.subdomains = provider.subdomains;
    }

    const layer = L.tileLayer(provider.getUrl(theme), options);

    layer.on('tileload', () => {
      loadedCount += 1;
      setTilesUnavailable(false);
    });

    layer.on('tileerror', () => {
      errorCount += 1;
      if (!switched && loadedCount === 0 && errorCount >= 3) {
        switched = true;
        failedProvidersRef.current.add(providerIndex);
        const nextIndex = TILE_PROVIDERS.findIndex((_, idx) => !failedProvidersRef.current.has(idx));
        if (nextIndex !== -1) {
          setProviderIndex(nextIndex);
        } else {
          setTilesUnavailable(true);
        }
      }
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
    map.invalidateSize({animate: false});
  }, [providerIndex, theme]);

  // Sync destination marker & geofence radius circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!target) {
      targetMarkerRef.current?.remove();
      targetMarkerRef.current = null;
      geofenceCircleRef.current?.remove();
      geofenceCircleRef.current = null;
      return;
    }

    const pos: [number, number] = [target.lat, target.lng];
    const isApproaching =
      tripStatus === 'armed' &&
      distanceMeters !== null &&
      distanceMeters <= target.radiusMeters * 1.6;

    const strokeColor =
      tripStatus === 'arrived'
        ? '#10B981'
        : isApproaching
          ? '#F59E0B'
          : '#059669';

    const fillOpacity =
      tripStatus === 'arrived' ? 0.28 : tripStatus === 'armed' ? 0.18 : 0.12;

    if (!targetMarkerRef.current) {
      const marker = L.marker(pos, {
        icon: createDestinationIcon(tripStatus),
        draggable: tripStatus === 'idle',
      }).addTo(map);

      marker.on('dragend', () => {
        if (tripStatusRef.current !== 'idle') return;
        const ll = marker.getLatLng();
        onMapSelectPointRef.current({lat: ll.lat, lng: ll.lng});
      });

      targetMarkerRef.current = marker;
    } else {
      targetMarkerRef.current.setLatLng(pos);
      targetMarkerRef.current.setIcon(createDestinationIcon(tripStatus));
      if (tripStatus === 'idle') {
        targetMarkerRef.current.dragging?.enable();
      } else {
        targetMarkerRef.current.dragging?.disable();
      }
    }

    if (!geofenceCircleRef.current) {
      geofenceCircleRef.current = L.circle(pos, {
        radius: target.radiusMeters,
        color: strokeColor,
        weight: 2,
        dashArray: tripStatus === 'idle' ? '6 6' : undefined,
        fillColor: strokeColor,
        fillOpacity,
      }).addTo(map);
    } else {
      geofenceCircleRef.current.setLatLng(pos);
      geofenceCircleRef.current.setRadius(target.radiusMeters);
      geofenceCircleRef.current.setStyle({
        color: strokeColor,
        dashArray: tripStatus === 'idle' ? '6 6' : undefined,
        fillColor: strokeColor,
        fillOpacity,
      });
    }
  }, [target, tripStatus, distanceMeters]);

  // Center map smoothly when target ID or coordinates change via search/saved place
  const prevTargetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !target) return;
    const key = `${target.id}:${target.lat.toFixed(5)}:${target.lng.toFixed(5)}`;
    if (prevTargetKeyRef.current !== key) {
      prevTargetKeyRef.current = key;
      const circleBounds = L.latLng(target.lat, target.lng).toBounds(
        Math.max(target.radiusMeters * 2.8, 450)
      );
      if (userGps && tripStatus === 'armed') {
        const combined = circleBounds.extend([userGps.lat, userGps.lng]);
        map.fitBounds(combined, {padding: [56, 56], maxZoom: 16, animate: true});
      } else {
        map.fitBounds(circleBounds, {padding: [52, 52], maxZoom: 16, animate: true});
      }
    }
  }, [target, userGps, tripStatus]);

  // Sync user GPS marker, accuracy circle, and direct dashed line
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userGps) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      accuracyCircleRef.current?.remove();
      accuracyCircleRef.current = null;
      routeLineRef.current?.remove();
      routeLineRef.current = null;
      return;
    }

    const pos: [number, number] = [userGps.lat, userGps.lng];

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(pos, {
        icon: createUserIcon(userGps.isSimulated),
        zIndexOffset: 500,
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng(pos);
      userMarkerRef.current.setIcon(createUserIcon(userGps.isSimulated));
    }

    const accuracyRadius = Math.min(Math.max(userGps.accuracy || 15, 10), 400);
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = L.circle(pos, {
        radius: accuracyRadius,
        color: userGps.isSimulated ? '#F59E0B' : '#3B82F6',
        weight: 1,
        opacity: 0.45,
        fillColor: userGps.isSimulated ? '#F59E0B' : '#3B82F6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(map);
    } else {
      accuracyCircleRef.current.setLatLng(pos);
      accuracyCircleRef.current.setRadius(accuracyRadius);
      accuracyCircleRef.current.setStyle({
        color: userGps.isSimulated ? '#F59E0B' : '#3B82F6',
        fillColor: userGps.isSimulated ? '#F59E0B' : '#3B82F6',
      });
    }

    if (!hasCenteredInitialUserRef.current && !target) {
      hasCenteredInitialUserRef.current = true;
      map.setView(pos, 14, {animate: true});
    }

    if (target) {
      const lineCoords: [number, number][] = [pos, [target.lat, target.lng]];
      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(lineCoords, {
          color: theme === 'dark' ? '#94A3B8' : '#475569',
          weight: 2,
          dashArray: '5 7',
          opacity: 0.65,
          interactive: false,
        }).addTo(map);
      } else {
        routeLineRef.current.setLatLngs(lineCoords);
        routeLineRef.current.setStyle({
          color: theme === 'dark' ? '#94A3B8' : '#475569',
        });
      }
    } else if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }
  }, [userGps, target, theme]);

  // Debounced place search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const results = await searchPlaces(
          trimmed,
          userGps ? {lat: userGps.lat, lng: userGps.lng} : null,
          controller.signal
        );
        setSearchResults(results);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchError('Search offline — tap the map or enter coordinates.');
          setSearchResults([]);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, userGps]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLocateClick = () => {
    onRequestLocateMe();
    if (mapRef.current && userGps) {
      mapRef.current.setView([userGps.lat, userGps.lng], 15, {animate: true});
    }
  };

  const handleFitBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    if (target && userGps) {
      const bounds = L.latLng(target.lat, target.lng)
        .toBounds(Math.max(target.radiusMeters * 2.4, 300))
        .extend([userGps.lat, userGps.lng]);
      map.fitBounds(bounds, {padding: [56, 56], maxZoom: 16, animate: true});
    } else if (target) {
      const bounds = L.latLng(target.lat, target.lng).toBounds(
        Math.max(target.radiusMeters * 2.8, 450)
      );
      map.fitBounds(bounds, {padding: [56, 56], maxZoom: 16, animate: true});
    } else if (userGps) {
      map.setView([userGps.lat, userGps.lng], 15, {animate: true});
    }
  };

  const handleCycleMapLayer = () => {
    failedProvidersRef.current.clear();
    setTilesUnavailable(false);
    const next = (providerIndex + 1) % TILE_PROVIDERS.length;
    setProviderIndex(next);
    setProviderToast(`Map layer: ${TILE_PROVIDERS[next].label}`);
    window.setTimeout(() => setProviderToast(null), 2000);
  };

  const handleSelectSearchResult = (item: PlaceSearchResult) => {
    onSearchSelectPlace(item);
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(false);
  };

  return (
    <div
      className={`relative h-full w-full min-h-[260px] overflow-hidden ${
        activeProvider.invertInDark ? 'reachpoint-invert-tiles' : ''
      }`}
    >
      <div
        ref={mapContainerRef}
        className="absolute inset-0 z-0"
        aria-label="Interactive destination map"
      />

      {/* Floating Search Bar */}
      <div
        ref={searchBoxRef}
        className="absolute top-3 left-3 right-16 lg:right-auto lg:w-[380px] z-[400]"
      >
        <div className="relative flex items-center rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-md">
          <Search className="ml-3.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            disabled={tripStatus !== 'idle'}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false);
              } else if (e.key === 'Enter' && searchResults.length > 0) {
                e.preventDefault();
                handleSelectSearchResult(searchResults[0]);
              }
            }}
            placeholder={
              tripStatus !== 'idle'
                ? 'Disarm alert to change destination'
                : 'Search station, address, or paste lat, lng'
            }
            aria-label="Search destination or enter coordinates"
            className="h-11 w-full bg-transparent px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
          {searchLoading && (
            <Loader2 className="mr-3 h-4 w-4 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400" />
          )}
          {searchQuery && !searchLoading && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
              }}
              aria-label="Clear search"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Search Dropdown */}
        {searchOpen &&
          (searchResults.length > 0 ||
            searchError ||
            (searchQuery.trim().length >= 2 && !searchLoading)) && (
            <div className="mt-1.5 overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
              {searchError ? (
                <div className="px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
                  {searchError}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                  No matching places found. Tap directly on the map or paste coordinates like 37.7749, -122.4194.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {searchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSearchResult(item)}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[48px]"
                      >
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {item.displayName}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
      </div>

      {/* Right Map Action Buttons (>= 44x44px touch targets) */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={handleLocateClick}
          title="Center on my GPS location"
          aria-label="Center on my GPS location"
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition"
        >
          {gpsLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
          ) : (
            <LocateFixed className="h-5 w-5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleCycleMapLayer}
          title={`Switch map tiles (${activeProvider.label})`}
          aria-label={`Switch map tiles, current: ${activeProvider.label}`}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition"
        >
          <Layers className="h-5 w-5" />
        </button>

        {target && (
          <button
            type="button"
            onClick={handleFitBounds}
            title="Fit destination zone in view"
            aria-label="Fit destination zone in view"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 shadow-md hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition"
          >
            <Crosshair className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Status notices */}
      {lockedNotice && (
        <div className="pointer-events-none absolute top-16 left-3 z-[400] rounded-xl bg-slate-900/90 dark:bg-slate-800/95 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          Alert is armed — disarm first to move your destination pin.
        </div>
      )}

      {providerToast && !lockedNotice && (
        <div className="pointer-events-none absolute top-16 left-3 z-[400] rounded-xl bg-slate-900/90 dark:bg-slate-800/95 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          {providerToast}
        </div>
      )}

      {tilesUnavailable && !lockedNotice && (
        <div className="absolute top-16 left-3 right-16 lg:right-auto z-[400] flex items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-50/95 dark:bg-amber-950/90 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-100 shadow-md">
          <span>Map tiles could not load on this network. Coordinate grid and GPS tracking remain active.</span>
          <button
            type="button"
            onClick={handleCycleMapLayer}
            className="font-semibold underline underline-offset-2 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {!target && !lockedNotice && !tilesUnavailable && (
        <div className="pointer-events-none absolute bottom-4 left-3 z-[400] hidden lg:flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 shadow-sm">
          <span>Tap anywhere on the map to set your arrival zone</span>
        </div>
      )}

      {target && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] hidden lg:flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 shadow-sm font-mono tabular-nums">
          <span>{formatCoordinates(target.lat, target.lng, 4)}</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>{formatRadius(target.radiusMeters, distanceUnit)} zone</span>
        </div>
      )}
    </div>
  );
};
