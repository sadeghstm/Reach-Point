import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Compass,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrivalOverlay} from './components/ArrivalOverlay';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {ReachMap} from './components/ReachMap';
import {SavedPlacesPanel} from './components/SavedPlacesPanel';
import {SettingsPanel} from './components/SettingsPanel';
import {TripPanel} from './components/TripPanel';
import {useLocalStorage} from './hooks/useLocalStorage';
import {
  acquireWakeLock,
  releaseWakeLock,
  requestNotificationPermission,
  sendArrivalNotification,
  startAlarmLoop,
  startVibrationLoop,
  stopAllAlerts,
  unlockAudioContext,
} from './services/alertEngine';
import {reverseLookupPlace} from './services/placeSearch';
import type {
  ActiveTab,
  AlertSettings,
  DestinationTarget,
  GpsReading,
  LatLng,
  PlaceSearchResult,
  SavedPlace,
  TripStatus,
} from './types';
import {
  calculateDistanceMeters,
  formatDistance,
  formatRadius,
  interpolatePosition,
  offsetPosition,
} from './utils/geo';

const DEFAULT_SETTINGS: AlertSettings = {
  notificationEnabled: true,
  soundEnabled: true,
  soundTone: 'chime',
  vibrationEnabled: true,
  keepScreenAwake: true,
  distanceUnit: 'metric',
  theme: 'dark',
};

function makeId(): string {
  return `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [settings, setSettings] = useLocalStorage<AlertSettings>(
    'reachpoint_settings_v1',
    DEFAULT_SETTINGS
  );
  const [savedPlaces, setSavedPlaces] = useLocalStorage<SavedPlace[]>(
    'reachpoint_saved_places_v1',
    []
  );
  const [target, setTarget] = useLocalStorage<DestinationTarget | null>(
    'reachpoint_active_target_v1',
    null
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('trip');
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [tripStatus, setTripStatus] = useState<TripStatus>('idle');
  const [arrivedAt, setArrivedAt] = useState<number | null>(null);
  const [alertMuted, setAlertMuted] = useState(false);

  const [userGps, setUserGps] = useState<GpsReading | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const simIntervalRef = useRef<number | null>(null);
  const reverseLookupAbortRef = useRef<AbortController | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Apply Tailwind dark class + dynamic theme-color meta tag
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0B1120' : '#F8FAFC');
    }
  }, [settings.theme]);

  const updateSettings = useCallback(
    (updates: Partial<AlertSettings>) => {
      setSettings((prev) => ({...prev, ...updates}));
    },
    [setSettings]
  );

  const stopSimulation = useCallback(() => {
    if (simIntervalRef.current !== null) {
      window.clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    setIsSimulating(false);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  // Request a single GPS fix cleanly
  const requestLocateMe = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not available in this browser.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setGpsError(null);
        setUserGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          timestamp: pos.timestamp,
          isSimulated: false,
        });
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission denied. Enable GPS access in browser settings, or use Simulate while armed.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('GPS signal unavailable right now. Move outdoors or retry.');
        } else {
          setGpsError('Timed out waiting for GPS lock. Tap retry or use Simulate.');
        }
      },
      {enableHighAccuracy: true, timeout: 12000, maximumAge: 5000}
    );
  }, []);

  // Trigger arrival alarm sequence
  const triggerArrival = useCallback(
    (reachedTarget: DestinationTarget) => {
      stopSimulation();
      setTripStatus('arrived');
      setArrivedAt(Date.now());
      setAlertMuted(false);

      const currentSettings = settingsRef.current;
      if (currentSettings.soundEnabled) {
        startAlarmLoop(currentSettings.soundTone);
      }
      if (currentSettings.vibrationEnabled) {
        startVibrationLoop();
      }
      if (currentSettings.notificationEnabled) {
        void sendArrivalNotification(
          `Arrived: ${reachedTarget.name}`,
          `You have entered your ${formatRadius(reachedTarget.radiusMeters, currentSettings.distanceUnit)} arrival zone.`
        );
      }
    },
    [stopSimulation]
  );

  // Compute live distance between user GPS and destination target
  const distanceMeters = useMemo(() => {
    if (!userGps || !target) return null;
    return calculateDistanceMeters(
      {lat: userGps.lat, lng: userGps.lng},
      {lat: target.lat, lng: target.lng}
    );
  }, [userGps, target]);

  // Geofence crossing evaluation whenever GPS updates while armed
  useEffect(() => {
    if (tripStatus !== 'armed' || !target || distanceMeters === null) return;
    if (distanceMeters <= target.radiusMeters) {
      triggerArrival(target);
    }
  }, [tripStatus, target, distanceMeters, triggerArrival]);

  // Live Geolocation watchPosition while armed (paused when simulating)
  useEffect(() => {
    if (tripStatus !== 'armed' || isSimulating) {
      stopGpsWatch();
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is unavailable on this device. Use the simulator to test alerts.');
      return;
    }

    setGpsError(null);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setUserGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          speed: pos.coords.speed,
          timestamp: pos.timestamp,
          isSimulated: false,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location access was denied. Grant GPS permission or tap Simulate to preview arrival.'
          );
        } else {
          setGpsError('Waiting for live GPS signal…');
        }
      },
      {enableHighAccuracy: true, maximumAge: 2000, timeout: 15000}
    );

    return () => {
      stopGpsWatch();
    };
  }, [tripStatus, isSimulating, stopGpsWatch]);

  // Screen Wake Lock management while armed
  useEffect(() => {
    let active = true;
    const syncWakeLock = async () => {
      if (tripStatus === 'armed' && settings.keepScreenAwake) {
        const acquired = await acquireWakeLock();
        if (active) setWakeLockActive(acquired);
      } else {
        await releaseWakeLock();
        if (active) setWakeLockActive(false);
      }
    };

    void syncWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && tripStatus === 'armed' && settings.keepScreenAwake) {
        void acquireWakeLock().then((ok) => {
          if (active) setWakeLockActive(ok);
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [tripStatus, settings.keepScreenAwake]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopGpsWatch();
      stopSimulation();
      stopAllAlerts();
      void releaseWakeLock();
    };
  }, [stopGpsWatch, stopSimulation]);

  // Select point by tapping/dragging on map
  const handleMapSelectPoint = useCallback(
    (coords: LatLng) => {
      reverseLookupAbortRef.current?.abort();
      const controller = new AbortController();
      reverseLookupAbortRef.current = controller;

      const nextId = target?.id ?? makeId();
      const fallbackName = `Pinned Spot (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`;

      setTarget((prev) => ({
        id: prev?.id ?? nextId,
        name: prev?.name && !prev.name.startsWith('Pinned Spot') ? prev.name : fallbackName,
        lat: coords.lat,
        lng: coords.lng,
        radiusMeters: prev?.radiusMeters ?? 300,
      }));
      setActiveTab('trip');
      setSheetExpanded(true);

      void reverseLookupPlace(coords.lat, coords.lng, controller.signal).then((found) => {
        if (!found || controller.signal.aborted) return;
        setTarget((prev) => {
          if (!prev) return prev;
          const isSamePoint =
            Math.abs(prev.lat - coords.lat) < 0.0001 &&
            Math.abs(prev.lng - coords.lng) < 0.0001;
          if (!isSamePoint) return prev;
          return {
            ...prev,
            name: found.name,
            address: found.address,
          };
        });
      });
    },
    [setTarget, target?.id]
  );

  // Select place from autocomplete search
  const handleSearchSelectPlace = useCallback(
    (result: PlaceSearchResult) => {
      setTarget((prev) => ({
        id: makeId(),
        name: result.name,
        address: result.displayName,
        lat: result.lat,
        lng: result.lng,
        radiusMeters: prev?.radiusMeters ?? 300,
      }));
      setActiveTab('trip');
      setSheetExpanded(true);
    },
    [setTarget]
  );

  // Arm alert (unlocks audio + requests notification permission on direct user tap)
  const armDestination = useCallback(
    async (dest: DestinationTarget) => {
      await unlockAudioContext();
      if (settings.notificationEnabled) {
        void requestNotificationPermission();
      }
      stopAllAlerts();
      stopSimulation();
      setTarget(dest);
      setTripStatus('armed');
      setArrivedAt(null);
      setAlertMuted(false);
      setActiveTab('trip');
      setSheetExpanded(true);
    },
    [settings.notificationEnabled, setTarget, stopSimulation]
  );

  const handleArmCurrent = useCallback(() => {
    if (!target) return;
    void armDestination(target);
  }, [armDestination, target]);

  const handleDisarm = useCallback(() => {
    stopAllAlerts();
    stopSimulation();
    stopGpsWatch();
    void releaseWakeLock();
    setWakeLockActive(false);
    setTripStatus('idle');
    setArrivedAt(null);
    setAlertMuted(false);
  }, [stopGpsWatch, stopSimulation]);

  const handleToggleSimulation = useCallback(() => {
    if (!target) return;
    if (isSimulating) {
      stopSimulation();
      return;
    }

    // Start from current GPS if outside zone, otherwise spawn 2.6x radius southwest
    let startPoint: LatLng;
    if (userGps && !userGps.isSimulated) {
      const d = calculateDistanceMeters(
        {lat: userGps.lat, lng: userGps.lng},
        {lat: target.lat, lng: target.lng}
      );
      if (d > target.radiusMeters * 1.2 && d < 25000) {
        startPoint = {lat: userGps.lat, lng: userGps.lng};
      } else {
        startPoint = offsetPosition(
          {lat: target.lat, lng: target.lng},
          Math.max(target.radiusMeters * 2.6, 550),
          225
        );
      }
    } else {
      startPoint = offsetPosition(
        {lat: target.lat, lng: target.lng},
        Math.max(target.radiusMeters * 2.6, 550),
        225
      );
    }

    setIsSimulating(true);
    setGpsError(null);
    let step = 0;
    const totalSteps = 22;

    const emitStep = (progress: number) => {
      const point = interpolatePosition(startPoint, {lat: target.lat, lng: target.lng}, progress);
      setUserGps({
        lat: point.lat,
        lng: point.lng,
        accuracy: 12,
        speed: 14,
        timestamp: Date.now(),
        isSimulated: true,
      });
    };

    emitStep(0);
    simIntervalRef.current = window.setInterval(() => {
      step += 1;
      const progress = Math.min(1, step / totalSteps);
      emitStep(progress);
      if (progress >= 1) {
        stopSimulation();
      }
    }, 380);
  }, [isSimulating, stopSimulation, target, userGps]);

  const isTargetSaved = useMemo(() => {
    if (!target) return false;
    return savedPlaces.some((p) => p.id === target.id);
  }, [savedPlaces, target]);

  const handleSaveCurrentTarget = useCallback(() => {
    if (!target) return;
    const cleanName = target.name.trim() || 'Saved Destination';
    setSavedPlaces((prev) => {
      const exists = prev.some((p) => p.id === target.id);
      if (exists) {
        return prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                name: cleanName,
                lat: target.lat,
                lng: target.lng,
                radiusMeters: target.radiusMeters,
              }
            : p
        );
      }
      const next: SavedPlace = {
        ...target,
        name: cleanName,
        createdAt: Date.now(),
      };
      return [next, ...prev];
    });
  }, [setSavedPlaces, target]);

  const handleOneTapArmSaved = useCallback(
    (place: SavedPlace) => {
      setSavedPlaces((prev) =>
        prev.map((p) => (p.id === place.id ? {...p, lastUsedAt: Date.now()} : p))
      );
      void armDestination(place);
    },
    [armDestination, setSavedPlaces]
  );

  const handleSelectSavedPlace = useCallback(
    (place: SavedPlace) => {
      if (tripStatus !== 'idle') {
        handleDisarm();
      }
      setTarget(place);
      setActiveTab('trip');
      setSheetExpanded(true);
    },
    [handleDisarm, setTarget, tripStatus]
  );

  const handleUpdateSavedPlace = useCallback(
    (id: string, updates: {name: string; radiusMeters: number}) => {
      setSavedPlaces((prev) =>
        prev.map((p) => (p.id === id ? {...p, ...updates} : p))
      );
      setTarget((prev) => (prev && prev.id === id ? {...prev, ...updates} : prev));
    },
    [setSavedPlaces, setTarget]
  );

  const handleDeleteSavedPlace = useCallback(
    (id: string) => {
      setSavedPlaces((prev) => prev.filter((p) => p.id !== id));
    },
    [setSavedPlaces]
  );

  const handleToggleMuteArrival = useCallback(() => {
    stopAllAlerts();
    setAlertMuted(true);
  }, []);

  const navItems: {id: ActiveTab; label: string; icon: typeof Compass}[] = [
    {id: 'trip', label: 'Trip', icon: Compass},
    {id: 'saved', label: 'Saved', icon: Bookmark},
    {id: 'settings', label: 'Settings', icon: SlidersHorizontal},
  ];

  const renderActivePanel = () => {
    if (activeTab === 'saved') {
      return (
        <SavedPlacesPanel
          savedPlaces={savedPlaces}
          activeTargetId={target?.id ?? null}
          isArmed={tripStatus === 'armed'}
          userGps={userGps}
          distanceUnit={settings.distanceUnit}
          onOneTapArm={handleOneTapArmSaved}
          onSelectPlace={handleSelectSavedPlace}
          onUpdatePlace={handleUpdateSavedPlace}
          onDeletePlace={handleDeleteSavedPlace}
          onSwitchToMap={() => setActiveTab('trip')}
        />
      );
    }

    if (activeTab === 'settings') {
      return <SettingsPanel settings={settings} onChangeSettings={updateSettings} />;
    }

    return (
      <TripPanel
        target={target}
        userGps={userGps}
        tripStatus={tripStatus}
        distanceMeters={distanceMeters}
        distanceUnit={settings.distanceUnit}
        gpsError={gpsError}
        wakeLockActive={wakeLockActive}
        isSimulating={isSimulating}
        isTargetSaved={isTargetSaved}
        onUpdateTargetName={(name) =>
          setTarget((prev) => (prev ? {...prev, name} : prev))
        }
        onUpdateTargetCoords={(coords) =>
          setTarget((prev) => ({
            id: prev?.id ?? makeId(),
            name: prev?.name || `Coordinates (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
            lat: coords.lat,
            lng: coords.lng,
            radiusMeters: prev?.radiusMeters ?? 300,
          }))
        }
        onUpdateRadius={(radiusMeters) =>
          setTarget((prev) => (prev ? {...prev, radiusMeters} : prev))
        }
        onArmAlert={handleArmCurrent}
        onDisarmAlert={handleDisarm}
        onSavePlace={handleSaveCurrentTarget}
        onToggleSimulation={handleToggleSimulation}
        onRequestLocateMe={requestLocateMe}
      />
    );
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Compact Top Bar (<=52px height) */}
      <header className="z-30 flex h-13 shrink-0 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md px-4 lg:px-6">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          ReachPoint
        </span>

        {/* Desktop navigation links */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
          {navItems.map(({id, label}) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {label}
              {id === 'saved' && savedPlaces.length > 0 && (
                <span className="ml-1.5 font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                  {savedPlaces.length}
                </span>
              )}
              {activeTab === id && (
                <span className="absolute -bottom-[15px] left-0 right-0 h-0.5 bg-emerald-600 dark:bg-emerald-400" />
              )}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() =>
              updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})
            }
            aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <OfflineIndicator />

      {/* Main Responsive Workspace: Two-Column Split on Desktop, Full Map + Sheet on Mobile */}
      <main className="relative flex flex-1 min-h-0 flex-col lg:flex-row">
        {/* Desktop Left Rail */}
        <aside className="hidden lg:flex lg:w-[410px] xl:w-[430px] shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <div className="flex-1 overflow-y-auto p-6">{renderActivePanel()}</div>
        </aside>

        {/* Map Canvas (fills desktop right pane, and mobile upper/full backdrop) */}
        <section className="relative flex-1 min-h-[260px] w-full">
          <ReachMap
            theme={settings.theme}
            target={target}
            userGps={userGps}
            tripStatus={tripStatus}
            distanceMeters={distanceMeters}
            distanceUnit={settings.distanceUnit}
            gpsLoading={gpsLoading}
            onMapSelectPoint={handleMapSelectPoint}
            onSearchSelectPlace={handleSearchSelectPlace}
            onRequestLocateMe={requestLocateMe}
          />
        </section>

        {/* Mobile Ergonomic Bottom Sheet (Thumb Zone) */}
        <section
          aria-label="Destination controls"
          className={`lg:hidden z-20 flex flex-col border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 rounded-t-3xl shadow-[0_-8px_30px_rgba(15,23,42,0.12)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.45)] transition-all duration-200 ${
            sheetExpanded ? 'max-h-[48dvh]' : 'max-h-[78px]'
          }`}
        >
          {/* Sheet Header / Expand Handle */}
          <button
            type="button"
            onClick={() => setSheetExpanded((v) => !v)}
            aria-expanded={sheetExpanded}
            className="flex w-full flex-col items-center px-5 pt-2.5 pb-2 text-left"
          >
            <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="mt-2 flex w-full items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeTab === 'trip'
                    ? target
                      ? target.name
                      : 'Tap map to set destination'
                    : activeTab === 'saved'
                      ? `Saved places (${savedPlaces.length})`
                      : 'Alert & app settings'}
                </p>
                {!sheetExpanded && activeTab === 'trip' && target && (
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {tripStatus === 'armed' && distanceMeters !== null
                      ? `${formatDistance(Math.max(0, distanceMeters - target.radiusMeters), settings.distanceUnit)} to zone · Armed`
                      : `${formatRadius(target.radiusMeters, settings.distanceUnit)} arrival radius`}
                  </p>
                )}
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400">
                {sheetExpanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronUp className="h-4 w-4" />
                )}
              </span>
            </div>
          </button>

          {sheetExpanded && (
            <div className="flex-1 overflow-y-auto px-4 pb-4 pt-1">{renderActivePanel()}</div>
          )}
        </section>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (58px, thumb-friendly >=44px targets) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden z-30 shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md pb-safe"
      >
        <div className="grid h-[58px] grid-cols-3">
          {navItems.map(({id, label, icon: Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setSheetExpanded(true);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-Screen Arrival Alert Overlay */}
      {tripStatus === 'arrived' && target && arrivedAt && (
        <ArrivalOverlay
          target={target}
          arrivedAt={arrivedAt}
          distanceUnit={settings.distanceUnit}
          isMuted={alertMuted}
          onToggleMute={handleToggleMuteArrival}
          onDismiss={handleDisarm}
        />
      )}
    </div>
  );
}
