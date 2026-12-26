import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="liquid-glass fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-amber-200 shadow-lg pointer-events-none">
      <span className="h-2 w-2 rounded-full bg-amber-400" />
      <span>Mode Offline — kamera tetap berjalan</span>
    </div>
  );
};
