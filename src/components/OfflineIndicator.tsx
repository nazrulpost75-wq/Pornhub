import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 inline-flex items-center gap-2.5 rounded-md border border-amber-400/45 bg-[#1C1608]/95 backdrop-blur-md px-3.5 py-2.5 font-mono text-xs text-amber-200 shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
      <span>Offline mode — showing cached app shell and assets.</span>
    </div>
  );
}
