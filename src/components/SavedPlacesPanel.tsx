import {Bell, Check, MapPin, Pencil, Trash2, X} from 'lucide-react';
import React, {useState} from 'react';
import type {DistanceUnit, GpsReading, SavedPlace} from '../types';
import {
  calculateDistanceMeters,
  formatCoordinates,
  formatDistance,
  formatRadius,
} from '../utils/geo';

interface SavedPlacesPanelProps {
  savedPlaces: SavedPlace[];
  activeTargetId: string | null;
  isArmed: boolean;
  userGps: GpsReading | null;
  distanceUnit: DistanceUnit;
  onOneTapArm: (place: SavedPlace) => void;
  onSelectPlace: (place: SavedPlace) => void;
  onUpdatePlace: (id: string, updates: {name: string; radiusMeters: number}) => void;
  onDeletePlace: (id: string) => void;
  onSwitchToMap: () => void;
}

export const SavedPlacesPanel: React.FC<SavedPlacesPanelProps> = ({
  savedPlaces,
  activeTargetId,
  isArmed,
  userGps,
  distanceUnit,
  onOneTapArm,
  onSelectPlace,
  onUpdatePlace,
  onDeletePlace,
  onSwitchToMap,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRadius, setEditRadius] = useState(250);

  const startEditing = (place: SavedPlace) => {
    setEditingId(place.id);
    setEditName(place.name);
    setEditRadius(place.radiusMeters);
  };

  const commitEdit = (id: string) => {
    const cleaned = editName.trim();
    if (!cleaned) return;
    onUpdatePlace(id, {name: cleaned, radiusMeters: editRadius});
    setEditingId(null);
  };

  if (savedPlaces.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
          <MapPin className="h-5 w-5" />
        </div>
        <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-slate-100">
          No saved destinations yet
        </h3>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Pick a station, address, or coordinate on the map and tap Save for instant one-tap arrival alerts.
        </p>
        <button
          type="button"
          onClick={onSwitchToMap}
          className="mt-4 inline-flex h-11 items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 transition"
        >
          Pick on Map
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Saved places
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {savedPlaces.length} {savedPlaces.length === 1 ? 'place' : 'places'}
        </span>
      </div>

      <ul className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 overflow-hidden">
        {savedPlaces.map((place) => {
          const isEditing = editingId === place.id;
          const isCurrentlyArmed = isArmed && activeTargetId === place.id;
          const dist = userGps
            ? calculateDistanceMeters(
                {lat: userGps.lat, lng: userGps.lng},
                {lat: place.lat, lng: place.lng}
              )
            : null;

          if (isEditing) {
            return (
              <li key={place.id} className="p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  aria-label="Edit destination name"
                  className="h-11 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Arrival radius</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatRadius(editRadius, distanceUnit)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={5000}
                    step={50}
                    value={editRadius}
                    onChange={(e) => setEditRadius(Number(e.target.value))}
                    className="radius-slider w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitEdit(place.id)}
                    className="flex h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </li>
            );
          }

          return (
            <li key={place.id} className="p-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectPlace(place)}
                  className="min-w-0 flex-1 text-left py-1"
                >
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {place.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{formatRadius(place.radiusMeters, distanceUnit)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {dist !== null
                        ? `${formatDistance(dist, distanceUnit)} away`
                        : formatCoordinates(place.lat, place.lng, 4)}
                    </span>
                  </p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditing(place)}
                    aria-label={`Edit ${place.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlace(place.id)}
                    aria-label={`Delete ${place.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOneTapArm(place)}
                    className={`flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                      isCurrentlyArmed
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.98]'
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{isCurrentlyArmed ? 'Armed' : 'Arm'}</span>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
