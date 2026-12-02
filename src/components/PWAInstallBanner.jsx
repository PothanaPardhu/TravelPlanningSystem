import { useEffect, useState } from 'react';
import { Download, WifiOff, Share2, X } from 'lucide-react';
import { useI18n } from '../context/I18nContext.jsx';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
    if (standalone) setIsInstalled(true);

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return result.outcome === 'accepted';
  };

  const isIos =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.MSStream;

  return { canInstall: Boolean(deferredPrompt), isInstalled, isIos, promptInstall };
}

export function PWAInstallButton({ compact = false }) {
  const { canInstall, isInstalled, isIos, promptInstall } = usePWAInstall();
  const { t } = useI18n();
  const [showIosHint, setShowIosHint] = useState(false);

  if (isInstalled) return null;
  if (!canInstall && !isIos) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstall) promptInstall();
          else setShowIosHint(true);
        }}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{t('installApp')}</span>
      </button>

      {showIosHint && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Install TravelGenie on iOS</h3>
              <button type="button" onClick={() => setShowIosHint(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2">
              <Share2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              Tap Safari&apos;s <strong>Share</strong> icon, then choose <strong>Add to Home Screen</strong> to use saved itineraries, phrases, and SOS numbers offline.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const { t } = useI18n();

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 z-30">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{t('offlineBanner')}</span>
    </div>
  );
}
