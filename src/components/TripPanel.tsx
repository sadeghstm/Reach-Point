import {
  AlertTriangle,
  Bell,
  BellOff,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Navigation,
  Play,
  ShieldAlert,
  Square,
  Sun,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import type {
  DestinationTarget,
  DistanceUnit,
  GpsReading,
  LatLng,
  TripStatus,
} from '../types';
import {
  bearingToCardinal,
  calculateBearingDegrees,
  formatCoordinates,
  formatDistance,
  formatRadius,
  isValidLatitude,
  isValidLongitude,
} from '../utils/geo';

interface TripPanelProps {
  target: DestinationTarget | null;
  userGps: GpsReading | null;
  tripStatus: TripStatus;
  distanceMeters: number | null;
  distanceUnit: DistanceUnit;
  gpsError: string | null;
  wakeLockActive: boolean;
  isSimulating: boolean;
  isTargetSaved: boolean;
  onUpdateTargetName: (name: string) => void;
  onUpdateTargetCoords: (coords: LatLng) => void;
  onUpdateRadius: (radiusMeters: number) => void;
  onArmAlert: () => void;
  onDisarmAlert: () => void;
  onSavePlace: () => void;
  onToggleSimulation: () => void;
  onRequestLocateMe: () => void;
}

const RADIUS_PRESETS = [100, 250, 500, 1000, 2000];

export const TripPanel: React.FC<TripPanelProps> = ({
  target,
  userGps,
  tripStatus,
  distanceMeters,
  distanceUnit,
  gpsError,
  wakeLockActive,
  isSimulating,
  isTargetSaved,
  onUpdateTargetName,
  onUpdateTargetCoords,
  onUpdateRadius,
  onArmAlert,
  onDisarmAlert,
  onSavePlace,
  onToggleSimulation,
  onRequestLocateMe,
}) => {
  const [showCoordEditor, setShowCoordEditor] = useState(false);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [coordError, setCoordError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // Sync coordinate input fields whenever target coords update externally
  useEffect(() => {
    if (target) {
      setLatInput(target.lat.toFixed(6));
      setLngInput(target.lng.toFixed(6));
      setCoordError(null);
    }
  }, [target?.lat, target?.lng]);

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput.trim());
    const lng = Number(lngInput.trim());
    if (!isValidLatitude(lat) || !isValidLongitude(lng)) {
      setCoordError('Enter a valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    setCoordError(null);
    onUpdateTargetCoords({lat, lng});
  };

  const handleSaveClick = () => {
    onSavePlace();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  const distanceToBoundary =
    distanceMeters !== null && target ? Math.max(0, distanceMeters - target.radiusMeters) : null;

  const bearingCardinal =
    userGps && target
      ? bearingToCardinal(
          calculateBearingDegrees({lat: userGps.lat, lng: userGps.lng}, {lat: target.lat, lng: target.lng})
        )
      : null;

  // ARMED STATE VIEW
  if (tripStatus === 'armed' && target) {
    const isApproaching =
      distanceMeters !== null && distanceMeters <= target.radiusMeters * 1.6;

    return (
      <div className="space-y-5">
        {/* Live Distance Focal Block */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <span className="inline-flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5" />
              {isSimulating
                ? 'Simulated GPS approach active'
                : isApproaching
                  ? 'Approaching arrival zone'
                  : 'Monitoring live GPS'}
            </span>
            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Sun className="h-3.5 w-3.5" />
                Screen awake
              </span>
            )}
          </div>

          <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
            {target.name}
          </h2>

          <div className="mt-4 flex items-baseline gap-2.5">
            <span className="font-mono text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              {distanceToBoundary !== null
                ? formatDistance(distanceToBoundary, distanceUnit)
                : 'Locating…'}
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              to zone edge
            </span>
          </div>

          {/* Unboxed metadata line */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>{formatRadius(target.radiusMeters, distanceUnit)} radius</span>
            {distanceMeters !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatDistance(distanceMeters, distanceUnit)} to center</span>
              </>
            )}
            {bearingCardinal && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-sans">
                  <Compass className="h-3 w-3" />
                  {bearingCardinal}
                </span>
              </>
            )}
            {userGps && (
              <>
                <span aria-hidden="true">·</span>
                <span>±{Math.round(userGps.accuracy)} m GPS</span>
              </>
            )}
          </div>
        </div>

        {/* GPS Permission / Signal Warning */}
        {gpsError && !isSimulating && (
          <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-2">
                <p className="font-medium leading-relaxed">{gpsError}</p>
                <button
                  type="button"
                  onClick={onRequestLocateMe}
                  className="font-semibold underline underline-offset-2 hover:opacity-80"
                >
                  Retry GPS signal
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Built-in Approach Simulator for Desktop / Desk Verification */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              GPS Approach Simulator
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isSimulating
                ? 'Moving simulated position toward target zone…'
                : 'Preview geofence entry without moving'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleSimulation}
            className={`flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              isSimulating
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {isSimulating ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Simulate</span>
              </>
            )}
          </button>
        </div>

        {/* Disarm Primary Action */}
        <button
          type="button"
          onClick={onDisarmAlert}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-red-700 active:scale-[0.99] transition"
        >
          <BellOff className="h-4 w-4" />
          <span>Disarm Arrival Alert</span>
        </button>
      </div>
    );
  }

  // IDLE / TARGET SETUP VIEW
  return (
    <div className="space-y-5">
      {/* Empty Target Prompt or Selected Target Header */}
      {!target ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Choose your destination
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Tap anywhere on the map, search an address above, or enter exact latitude and longitude below to set your arrival zone.
          </p>

          <button
            type="button"
            onClick={() => setShowCoordEditor((v) => !v)}
            className="mt-4 flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-4 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <span>Enter coordinates manually</span>
            {showCoordEditor ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      ) : (
        <>
          {/* Destination Label & Metadata */}
          <div className="space-y-2.5">
            <label
              htmlFor="destination-name-input"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              Destination name
            </label>
            <input
              id="destination-name-input"
              type="text"
              value={target.name}
              onChange={(e) => onUpdateTargetName(e.target.value)}
              placeholder="e.g. Central Station, Home, Office"
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span>{formatCoordinates(target.lat, target.lng, 5)}</span>
                {distanceMeters !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDistance(distanceMeters, distanceUnit)} away</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowCoordEditor((v) => !v)}
                className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline py-1"
              >
                {showCoordEditor ? 'Hide coordinates' : 'Edit lat / lng'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Collapsible Manual Coordinate Editor */}
      {showCoordEditor && (
        <form
          onSubmit={handleApplyCoords}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="manual-lat"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Latitude
              </label>
              <input
                id="manual-lat"
                type="text"
                inputMode="decimal"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                placeholder="37.774900"
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="manual-lng"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Longitude
              </label>
              <input
                id="manual-lng"
                type="text"
                inputMode="decimal"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                placeholder="-122.419400"
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 font-mono text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
          {coordError && (
            <p className="text-xs text-red-600 dark:text-red-400">{coordError}</p>
          )}
          <button
            type="submit"
            className="flex h-11 w-full items-center justify-center rounded-xl bg-slate-900 dark:bg-slate-100 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90 transition"
          >
            Set Coordinates on Map
          </button>
        </form>
      )}

      {/* Arrival Radius Controls */}
      {target && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label
              htmlFor="radius-slider"
              className="text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              Arrival zone radius
            </label>
            <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatRadius(target.radiusMeters, distanceUnit)}
            </span>
          </div>

          <input
            id="radius-slider"
            type="range"
            min={50}
            max={5000}
            step={50}
            value={target.radiusMeters}
            onChange={(e) => onUpdateRadius(Number(e.target.value))}
            className="radius-slider w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
          />

          <div className="grid grid-cols-5 gap-1.5">
            {RADIUS_PRESETS.map((preset) => {
              const active = target.radiusMeters === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateRadius(preset)}
                  className={`h-11 rounded-xl text-xs font-medium font-mono tabular-nums transition whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {formatRadius(preset, distanceUnit)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Warning if user is already inside the chosen radius */}
      {target && distanceMeters !== null && distanceMeters <= target.radiusMeters && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300/70 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            You are already inside this arrival zone ({formatDistance(distanceMeters, distanceUnit)} from center). Arming will trigger immediately unless you move the pin or reduce the radius.
          </span>
        </div>
      )}

      {/* GPS status error if any */}
      {gpsError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
          <div className="space-y-1">
            <p>{gpsError}</p>
            <button
              type="button"
              onClick={onRequestLocateMe}
              className="font-medium text-emerald-700 dark:text-emerald-400 underline underline-offset-2"
            >
              Try locating again
            </button>
          </div>
        </div>
      )}

      {/* Primary Action Row */}
      {target && (
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleSaveClick}
            className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition whitespace-nowrap"
          >
            {justSaved ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Bookmark
                  className={`h-4 w-4 ${isTargetSaved ? 'fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400' : ''}`}
                />
                <span>{isTargetSaved ? 'Update' : 'Save'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onArmAlert}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.99] transition whitespace-nowrap"
          >
            <Bell className="h-4 w-4" />
            <span>Arm Arrival Alert</span>
          </button>
        </div>
      )}
    </div>
  );
};
