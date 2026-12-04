import { Download, Share, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-100 shadow-lg transition hover:bg-emerald-500/35 cursor-pointer whitespace-nowrap shrink-0"
        title="অফলাইনে খেলতে অ্যাপ ইনস্টল করুন"
      >
        <Download className="h-3.5 w-3.5 text-emerald-300" />
        অ্যাপ ইনস্টল
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-100 shadow-lg hover:bg-emerald-500/35 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-emerald-300" />
          হোম স্ক্রিনে যোগ
        </button>
        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/80 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-cyan-400/35 bg-[#0a1228] p-5 text-left shadow-2xl">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <h3 className="font-display text-base font-bold text-white">
                  iPhone / iPad-এ ইনস্টল করুন
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  aria-label="বন্ধ করুন"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-200">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-cyan-300">১.</span>
                  <span>
                    Safari ব্রাউজারের নিচে <strong className="inline-flex items-center gap-0.5 text-white"><Share className="h-3 w-3" /> Share</strong> বাটনে ট্যাপ করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-cyan-300">২.</span>
                  <span>
                    নিচে স্ক্রল করে <strong className="text-white">Add to Home Screen</strong> সিলেক্ট করুন।
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-cyan-300">৩.</span>
                  <span>এরপর ইন্টারনেট ছাড়াই একক খেলা খেলতে পারবেন!</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-[#1a1103] hover:bg-amber-300 cursor-pointer"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator({ pendingSyncCount }: { pendingSyncCount: number }) {
  const isOnline = useOnlineStatus();

  if (isOnline && pendingSyncCount === 0) return null;

  return (
    <div className="pointer-events-none fixed left-3 top-[66px] z-40 flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-[#241604]/95 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow-lg sm:left-4 sm:top-auto sm:bottom-4">
      <WifiOff className="h-3.5 w-3.5 text-amber-300 shrink-0" />
      <span>
        {!isOnline
          ? 'অফলাইন মোড চালু · একক খেলা ও লোকাল স্কোর সেভ সচল'
          : 'অনলাইন হয়েছে · স্কোর সিঙ্ক হচ্ছে...'}
      </span>
    </div>
  );
}
