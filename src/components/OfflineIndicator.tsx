import React from 'react';
import { Language } from '../data/belikaCatalog';
import { useOnlineStatus } from '../utils/usePWAInstall';

export const OfflineIndicator: React.FC<{ language?: Language }> = ({ language = 'en' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 left-4 z-50 flex items-center gap-2 rounded-[2px] bg-[#B45309] px-3.5 py-2 text-xs font-semibold text-white shadow-xl md:bottom-4">
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      <span>
        {language === 'am'
          ? 'ከመስመር ውጭ — የተቀመጠው የመደብር መረጃ በሥራ ላይ ነው።'
          : 'Offline Mode — Cached boutique data is active.'}
      </span>
    </div>
  );
};
