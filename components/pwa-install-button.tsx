'use client';

import { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '@/hooks/use-pwa-install';

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'sidebar' | 'inline';
}

export function PWAInstallButton({ compact = false, variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const baseClass =
    variant === 'inline'
      ? 'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#CFD5DC] bg-white px-3 py-2 text-xs font-semibold text-[#172B4D] hover:bg-[#F1F2F4] transition-colors whitespace-nowrap cursor-pointer min-h-[40px]'
      : `flex w-full items-center ${
          compact ? 'justify-center' : 'justify-start gap-2'
        } rounded-md px-2.5 py-2 text-xs font-semibold text-[#0C66E4] bg-[#E9F2FF] hover:bg-[#CCE0FF] transition-colors whitespace-nowrap cursor-pointer min-h-[40px]`;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install Bugasura Board app"
        className={baseClass}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact ? <span>Install app</span> : null}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowIOSGuide(true)}
        title="Install on iPhone or iPad"
        className={baseClass}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {!compact ? <span>Install on iOS</span> : null}
      </button>

      {showIOSGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#091E42]/50 p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border border-[#E2E5E9] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 id="ios-install-title" className="text-base font-bold text-[#172B4D]">
                Install Bugasura Board
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="flex h-10 w-10 items-center justify-center rounded-md text-[#626F86] hover:bg-[#F1F2F4] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-3 space-y-2.5 text-sm text-[#44546F] list-decimal list-inside">
              <li>
                Tap the{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-[#172B4D]">
                  <Share className="h-3.5 w-3.5 text-[#0C66E4]" aria-hidden="true" />
                  Share
                </span>{' '}
                button in Safari.
              </li>
              <li>
                Scroll down and tap{' '}
                <strong className="font-semibold text-[#172B4D]">Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong className="font-semibold text-[#172B4D]">Add</strong> to launch
                Bugasura Board full-screen.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-md bg-[#0C66E4] py-2.5 text-sm font-semibold text-white hover:bg-[#0055CC] cursor-pointer min-h-[44px]"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-[#F5CD47] bg-[#FFF7D6] px-4 py-1.5 text-xs font-medium text-[#533F04]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>You are offline — showing cached workspace data.</span>
    </div>
  );
}
