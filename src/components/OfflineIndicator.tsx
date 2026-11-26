import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang } from '../i18n';

interface OfflineIndicatorProps {
  appTheme: ThemeType;
  lang: Lang;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ appTheme, lang }) => {
  const isOnline = useOnlineStatus();
  const t = THEME_TOKENS[appTheme];
  const isAr = lang === 'ar';

  if (isOnline) return null;

  return (
    <div
      role="status"
      dir={isAr ? 'rtl' : 'ltr'}
      className={`fixed bottom-4 start-4 z-50 flex items-center gap-2 px-3.5 py-2 border text-xs font-medium shadow-lg ${t.btnRadius} ${
        t.isTerminal
          ? 'bg-black border-green-500 text-green-400'
          : 'bg-amber-600 border-amber-400/40 text-white'
      }`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {isAr
          ? 'وضع عدم الاتصال — يتم عرض البيانات المحفوظة محلياً.'
          : 'Offline Mode — Cached local data is available.'}
      </span>
    </div>
  );
};
