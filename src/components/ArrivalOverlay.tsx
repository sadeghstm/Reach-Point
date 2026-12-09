import {BellRing, CheckCircle2, VolumeX} from 'lucide-react';
import React from 'react';
import type {DestinationTarget, DistanceUnit} from '../types';
import {formatCoordinates, formatRadius} from '../utils/geo';

interface ArrivalOverlayProps {
  target: DestinationTarget;
  arrivedAt: number;
  distanceUnit: DistanceUnit;
  isMuted: boolean;
  onToggleMute: () => void;
  onDismiss: () => void;
}

export const ArrivalOverlay: React.FC<ArrivalOverlayProps> = ({
  target,
  arrivedAt,
  distanceUnit,
  isMuted,
  onToggleMute,
  onDismiss,
}) => {
  const arrivalTime = new Date(arrivedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="arrival-heading"
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-5"
    >
      <div className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-white dark:bg-slate-900 p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
          {isMuted ? <CheckCircle2 className="h-8 w-8" /> : <BellRing className="h-8 w-8" />}
        </div>

        <p className="mt-5 text-xs font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
          Destination reached · {arrivalTime}
        </p>

        <h2
          id="arrival-heading"
          className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white text-balance"
        >
          You arrived at {target.name}
        </h2>

        <p className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {formatCoordinates(target.lat, target.lng, 5)} · {formatRadius(target.radiusMeters, distanceUnit)} zone
        </p>

        <div className="mt-7 space-y-3">
          <button
            type="button"
            onClick={onDismiss}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-emerald-600 px-6 text-base font-bold text-white shadow-md hover:bg-emerald-700 active:scale-[0.98] transition"
          >
            Dismiss Alarm
          </button>

          {!isMuted && (
            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <VolumeX className="h-4 w-4" />
              <span>Silence Sound & Vibration</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
