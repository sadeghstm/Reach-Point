import {
  Bell,
  Moon,
  Sun,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, {useState} from 'react';
import {
  getNotificationPermissionState,
  isWakeLockSupported,
  playPreviewAlert,
  requestNotificationPermission,
} from '../services/alertEngine';
import type {AlertSettings, DistanceUnit, SoundTone, ThemeMode} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsPanelProps {
  settings: AlertSettings;
  onChangeSettings: (updates: Partial<AlertSettings>) => void;
}

const SOUND_TONES: {id: SoundTone; label: string}[] = [
  {id: 'chime', label: 'Chime'},
  {id: 'bell', label: 'Station Bell'},
  {id: 'beacon', label: 'Beacon'},
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({settings, onChangeSettings}) => {
  const [notifPermission, setNotifPermission] = useState(getNotificationPermissionState);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const handleRequestNotif = async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      onChangeSettings({notificationEnabled: true});
    }
  };

  const handleTestAlert = async () => {
    setTestFeedback('Playing preview alert…');
    const {notified} = await playPreviewAlert(settings);
    setNotifPermission(getNotificationPermissionState());
    if (settings.notificationEnabled && !notified) {
      setTestFeedback('Sound & vibration tested (grant browser notifications to preview system banner).');
    } else {
      setTestFeedback('Arrival alert preview fired.');
    }
    window.setTimeout(() => setTestFeedback(null), 3200);
  };

  return (
    <div className="space-y-5">
      {/* Alert Channels */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 divide-y divide-slate-100 dark:divide-slate-800">
        {/* Local Notifications */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Local notification
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {notifPermission === 'granted'
                ? 'Permission granted on this device'
                : notifPermission === 'denied'
                  ? 'Blocked in browser site settings'
                  : notifPermission === 'unsupported'
                    ? 'Not supported in this browser'
                    : 'Show system alert on arrival'}
            </p>
          </div>
          {notifPermission === 'default' ? (
            <button
              type="button"
              onClick={() => void handleRequestNotif()}
              className="h-11 rounded-xl bg-slate-900 dark:bg-slate-100 px-3.5 text-xs font-semibold text-white dark:text-slate-950 whitespace-nowrap shrink-0"
            >
              Allow
            </button>
          ) : (
            <ToggleSwitch
              checked={settings.notificationEnabled}
              onChange={(checked) => onChangeSettings({notificationEnabled: checked})}
              label="Toggle local notification"
            />
          )}
        </div>

        {/* Alarm Sound */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400 shrink-0" />
              )}
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Alarm sound
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Repeats until you dismiss arrival
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={settings.soundEnabled}
              onChange={(checked) => onChangeSettings({soundEnabled: checked})}
              label="Toggle alarm sound"
            />
          </div>

          {settings.soundEnabled && (
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {SOUND_TONES.map((tone) => {
                const active = settings.soundTone === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => onChangeSettings({soundTone: tone.id})}
                    className={`h-11 rounded-xl text-xs font-medium transition whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tone.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Vibration */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Vibrate className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Vibration pulse
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tactile cadence on Android phones
              </p>
            </div>
          </div>
          <ToggleSwitch
            checked={settings.vibrationEnabled}
            onChange={(checked) => onChangeSettings({vibrationEnabled: checked})}
            label="Toggle vibration"
          />
        </div>

        {/* Keep Screen Awake */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Keep screen awake while armed
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isWakeLockSupported()
                ? 'Prevents Android from pausing browser GPS'
                : 'Wake Lock not supported in this browser'}
            </p>
          </div>
          <ToggleSwitch
            checked={settings.keepScreenAwake}
            onChange={(checked) => onChangeSettings({keepScreenAwake: checked})}
            label="Toggle keep screen awake"
          />
        </div>
      </div>

      {/* Test Alert Action */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => void handleTestAlert()}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.99] transition"
        >
          <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>Test Arrival Alert</span>
        </button>
        {testFeedback && (
          <p className="text-center text-xs text-emerald-700 dark:text-emerald-400">
            {testFeedback}
          </p>
        )}
      </div>

      {/* Appearance & Units */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Theme
          </span>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                {id: 'light', label: 'Light', icon: Sun},
                {id: 'dark', label: 'Dark', icon: Moon},
              ] as {id: ThemeMode; label: string; icon: typeof Sun}[]
            ).map(({id, label, icon: Icon}) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSettings({theme: id})}
                className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                  settings.theme === id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Distance units
          </span>
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                {id: 'metric', label: 'Metric (m/km)'},
                {id: 'imperial', label: 'Imperial (ft/mi)'},
              ] as {id: DistanceUnit; label: string}[]
            ).map(({id, label}) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSettings({distanceUnit: id})}
                className={`flex h-9 items-center rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                  settings.distanceUnit === id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Android PWA Install Card */}
      <PWAInstallButton variant="card" />
    </div>
  );
};

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({checked, onChange, label}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className="flex h-11 w-14 items-center justify-end shrink-0"
  >
    <span
      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
        checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);
