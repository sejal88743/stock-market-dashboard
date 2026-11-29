import {Download, Share2, X} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const {canInstall, isIOS, promptInstall} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstall) {
            void promptInstall();
          } else {
            setShowIOSGuide(true);
          }
        }}
        className="flex items-center justify-center gap-1 bg-amber-300 text-black p-0 px-1.5 min-h-[22px] text-[11px] font-bold uppercase tracking-tight active:bg-amber-200 border border-black"
      >
        <Download className="w-3 h-3 shrink-0" />
        <span>INSTALL</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-[7px]">
          <div className="w-full max-w-md bg-white text-black border-2 border-black">
            <div className="flex items-center justify-between bg-amber-300 text-black min-h-[30px] border-b border-black">
              <span className="text-[11px] font-bold uppercase px-1">INSTALL PWA ON IPHONE / IPAD</span>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-w-[30px] min-h-[30px] flex items-center justify-center bg-rose-300 text-black border-l border-black p-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-[7px] space-y-1.5 text-[11px] font-bold bg-white text-black">
              <div className="flex items-center gap-1.5 bg-sky-200 text-black p-1 border border-black">
                <Share2 className="w-3.5 h-3.5 shrink-0" />
                <span>1. TAP SHARE BUTTON IN SAFARI BOTTOM BAR.</span>
              </div>
              <div className="bg-violet-200 text-black p-1 border border-black">
                <span>2. SCROLL &amp; TAP &quot;ADD TO HOME SCREEN&quot;.</span>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[30px] bg-emerald-300 text-black font-bold text-[11px] uppercase border border-black p-0"
              >
                OK GOT IT
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
