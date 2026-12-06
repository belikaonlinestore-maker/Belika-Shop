import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-11 shrink-0 items-center gap-1 rounded-[2px] bg-charcoal px-2 text-[11px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-accent-strong sm:h-9 sm:gap-1.5 sm:px-3.5 sm:text-xs"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-[2px] border border-[#E5E7EB] bg-white px-2 text-[11px] font-semibold text-charcoal whitespace-nowrap hover:border-accent-strong sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-accent-strong" />
          <span className="sm:hidden">iOS App</span>
          <span className="hidden sm:inline">Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4 backdrop-blur-[1px]"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                <h3 className="text-sm font-bold text-charcoal">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close guide"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#52525B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs text-[#52525B]">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-bold text-accent-strong">
                    1
                  </span>
                  <span>
                    Tap the <strong>Share</strong> button in Safari browser toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-[10px] font-bold text-accent-strong">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[40px] w-full rounded-xl bg-charcoal text-xs font-semibold text-white hover:bg-accent-strong"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
