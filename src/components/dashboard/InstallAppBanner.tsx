import React, { useEffect, useState } from 'react';
import { Smartphone, Share, X, Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'noel_bultel_install_banner_dismissed_v1';

export const InstallAppBanner: React.FC = () => {
  const [dismissed, setDismissed] = useState(true);
  const [isIos, setIsIos] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (isStandalone || localStorage.getItem(DISMISS_KEY) === '1') {
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDetected = /iphone|ipad|ipod/.test(ua);
    const mobileDetected = iosDetected || /android/.test(ua);
    setIsIos(iosDetected);

    if (mobileDetected) {
      setDismissed(false);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  if (dismissed) return null;

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      handleDismiss();
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="md:hidden card-surface p-3.5 bg-gold-soft/70 border-gold/40 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-pine text-alabaster flex items-center justify-center shrink-0 mt-0.5">
        <Smartphone className="w-4 h-4" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-pine">Ajouter sur l’écran d’accueil</p>
        {deferredPrompt ? (
          <div className="mt-1.5 flex items-center gap-2">
            <p className="text-[11px] text-charcoal/80 leading-snug flex-1">
              Ouvrez vos listes comme une vraie application en un clic.
            </p>
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pine text-white text-xs font-medium shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Installer</span>
            </button>
          </div>
        ) : isIos ? (
          <p className="text-[11px] text-charcoal/80 mt-0.5 leading-relaxed">
            Appuyez sur{' '}
            <span className="inline-flex items-center gap-0.5 font-semibold text-pine">
              <Share className="w-3 h-3 inline" /> Partager
            </span>{' '}
            puis <strong>« Sur l’écran d’accueil »</strong>.
          </p>
        ) : (
          <p className="text-[11px] text-charcoal/80 mt-0.5 leading-relaxed">
            Ouvrez le menu du navigateur puis choisissez <strong>« Ajouter à l’écran d’accueil »</strong>.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Masquer cette astuce"
        className="p-1 rounded-lg text-slateMuted hover:text-charcoal"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
