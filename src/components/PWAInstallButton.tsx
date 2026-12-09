import {Download, Share, Smartphone, X} from 'lucide-react';
import React, {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({variant = 'header'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Installed on this device
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Running in standalone app mode
              </p>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  if (variant === 'header') {
    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 active:scale-[0.98] transition whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Install</span>
          </button>
          {showGuide && <InstallGuideModal isIOS onClose={() => setShowGuide(false)} />}
        </>
      );
    }

    return null;
  }

  // Settings Card variant (always provides either one-tap Android install or quick home-screen instructions)
  return (
    <>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Install ReachPoint on your phone
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Add ReachPoint to your Android home screen for full-screen standalone launch, offline maps cache, and faster trip arming.
            </p>
          </div>
        </div>
        <div className="mt-3">
          {isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 active:scale-[0.99] transition"
            >
              <Download className="h-4 w-4" />
              <span>Install App</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition"
            >
              <Smartphone className="h-4 w-4" />
              <span>{isIOS ? 'How to Install on iPhone' : 'How to Add to Android Home Screen'}</span>
            </button>
          )}
        </div>
      </div>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

const InstallGuideModal: React.FC<{isIOS: boolean; onClose: () => void}> = ({isIOS, onClose}) => (
  <div
    className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="install-guide-title"
  >
    <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <h3
          id="install-guide-title"
          className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
        >
          {isIOS ? 'Install on iPhone or iPad' : 'Install on Android'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close installation guide"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {isIOS ? (
        <ol className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              1.
            </span>
            <span>
              Tap the <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white"><Share className="h-3.5 w-3.5" /> Share</strong> button in Safari.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              2.
            </span>
            <span>
              Scroll down and tap <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              3.
            </span>
            <span>Launch ReachPoint from your home screen for standalone mode.</span>
          </li>
        </ol>
      ) : (
        <ol className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              1.
            </span>
            <span>Open ReachPoint directly in Chrome on your Android phone.</span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              2.
            </span>
            <span>
              Tap the browser menu (<strong className="text-slate-900 dark:text-white">⋮</strong>) and choose <strong className="text-slate-900 dark:text-white">Install app</strong> or <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
              3.
            </span>
            <span>Grant Location and Notification permissions when arming your first trip.</span>
          </li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="mt-6 flex h-12 w-full items-center justify-center rounded-xl bg-slate-900 dark:bg-slate-100 text-sm font-semibold text-white dark:text-slate-950 hover:opacity-90 transition"
      >
        Got it
      </button>
    </div>
  </div>
);
