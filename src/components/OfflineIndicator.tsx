import React from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="liquid-glass fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-amber-200 shadow-lg pointer-events-none">
      Mode Offline — kamera tetap berjalan
    </div>
  );
};
