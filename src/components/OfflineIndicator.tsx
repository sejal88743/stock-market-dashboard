import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div className="bg-amber-300 text-black px-2 py-1 text-center text-[11px] font-bold uppercase flex items-center justify-center gap-1 border-b border-black">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>OFFLINE MODE ACTIVE — ALL DATA SAVED LOCALLY</span>
    </div>
  );
}
