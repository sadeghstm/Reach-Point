import type {AlertSettings, SoundTone} from '../types';

let sharedAudioCtx: AudioContext | null = null;
let alarmLoopInterval: number | null = null;
let vibrationLoopInterval: number | null = null;
let wakeLockSentinel: WakeLockSentinel | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

/**
 * Call inside a direct user click/tap handler (e.g. Arm Alert or Test Alert)
 * so Android Chrome / iOS Safari allow alarm audio playback later on arrival.
 */
export async function unlockAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Ignore if blocked before gesture
    }
  }
}

function playSingleTonePattern(tone: SoundTone): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;

  const scheduleBeep = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    peakGain = 0.28
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.03);
  };

  if (tone === 'chime') {
    // Crisp ascending triad arrival chime (C5 -> E5 -> G5 -> C6)
    scheduleBeep(523.25, 0.0, 0.26, 'triangle', 0.32);
    scheduleBeep(659.25, 0.16, 0.28, 'triangle', 0.32);
    scheduleBeep(783.99, 0.32, 0.32, 'triangle', 0.34);
    scheduleBeep(1046.5, 0.48, 0.55, 'sine', 0.36);
  } else if (tone === 'bell') {
    // Double transit station bell
    scheduleBeep(880, 0.0, 0.42, 'sine', 0.35);
    scheduleBeep(1760, 0.0, 0.25, 'sine', 0.12);
    scheduleBeep(659.25, 0.45, 0.65, 'sine', 0.35);
    scheduleBeep(1318.5, 0.45, 0.35, 'sine', 0.12);
  } else {
    // High-clarity two-tone commuter wake beacon
    scheduleBeep(987.77, 0.0, 0.16, 'square', 0.16);
    scheduleBeep(987.77, 0.22, 0.16, 'square', 0.16);
    scheduleBeep(1318.51, 0.48, 0.28, 'square', 0.18);
  }
}

export function startAlarmLoop(tone: SoundTone): void {
  stopAlarmLoop();
  playSingleTonePattern(tone);
  alarmLoopInterval = window.setInterval(() => {
    playSingleTonePattern(tone);
  }, 1900);
}

export function stopAlarmLoop(): void {
  if (alarmLoopInterval !== null) {
    window.clearInterval(alarmLoopInterval);
    alarmLoopInterval = null;
  }
}

export function triggerVibrationBurst(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([260, 120, 260, 120, 480]);
    } catch {
      // Vibration blocked or unsupported
    }
  }
}

export function startVibrationLoop(): void {
  stopVibrationLoop();
  triggerVibrationBurst();
  vibrationLoopInterval = window.setInterval(() => {
    triggerVibrationBurst();
  }, 2200);
}

export function stopVibrationLoop(): void {
  if (vibrationLoopInterval !== null) {
    window.clearInterval(vibrationLoopInterval);
    vibrationLoopInterval = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }
}

export function stopAllAlerts(): void {
  stopAlarmLoop();
  stopVibrationLoop();
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Dispatches a local arrival notification via the active Service Worker when
 * installed (required on Android Chrome), falling back to window.Notification.
 */
export async function sendArrivalNotification(title: string, body: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'reachpoint-arrival',
    requireInteraction: true,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fallback to direct Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function playPreviewAlert(settings: AlertSettings): Promise<{notified: boolean}> {
  await unlockAudioContext();
  if (settings.soundEnabled) {
    playSingleTonePattern(settings.soundTone);
  }
  if (settings.vibrationEnabled) {
    triggerVibrationBurst();
  }
  let notified = false;
  if (settings.notificationEnabled) {
    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      notified = await sendArrivalNotification(
        'ReachPoint Test Alert',
        'Local notifications, sound, and vibration are ready for your next trip.'
      );
    }
  }
  return {notified};
}

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export async function acquireWakeLock(): Promise<boolean> {
  if (!isWakeLockSupported()) return false;
  try {
    if (wakeLockSentinel && !wakeLockSentinel.released) {
      return true;
    }
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // Ignore release errors
    }
    wakeLockSentinel = null;
  }
}
