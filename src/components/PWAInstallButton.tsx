import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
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
        className="inline-flex items-center gap-2 rounded-md border border-[#00E5FF]/45 bg-[#00E5FF]/10 hover:bg-[#00E5FF]/20 hover:border-[#00E5FF] px-4 py-2 font-mono text-xs font-medium text-[#7DD3FC] hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-md border border-[#00E5FF]/40 bg-[#0B1220] hover:border-[#00E5FF] px-4 py-2 font-mono text-xs font-medium text-[#7DD3FC] hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          Install App
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060E]/85 backdrop-blur-sm p-4 fv-animate-fade"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="fv-glass-elevated rounded-lg max-w-sm w-full overflow-hidden fv-animate-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fv-terminal-bar px-4 py-2.5 flex items-center justify-between gap-3 font-mono text-xs text-[#94A3B8]">
                <span className="text-[#7DD3FC]">~/install/ios</span>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="w-7 h-7 rounded-md border border-[#94A3B8]/25 flex items-center justify-center text-[#F8FAFC] hover:border-[#00E5FF]/60 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <h3 className="font-mono text-base font-semibold text-[#F8FAFC]">
                  Install on iPhone / iPad
                </h3>
                <ol className="space-y-2.5 text-sm text-[#CBD5E1] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-[#00E5FF]">1.</span>
                    <span>
                      Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#7DD3FC]" /> <strong>Share</strong> button in Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-[#00E5FF]">2.</span>
                    <span>
                      Scroll down and select <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="fv-btn-primary w-full rounded-md py-2.5 text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
