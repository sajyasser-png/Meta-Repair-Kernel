import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang } from '../i18n';

interface PWAInstallButtonProps {
  appTheme: ThemeType;
  lang: Lang;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ appTheme, lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const t = THEME_TOKENS[appTheme];
  const isAr = lang === 'ar';

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isAr ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'تثبيت على iOS' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-sm border overflow-hidden ${t.windowSurface} ${t.radius}`}
            >
              <div className={`px-4 py-3 border-b flex items-center justify-between ${t.windowHeader}`}>
                <h3 className={`text-sm font-semibold ${t.textPrimary}`}>
                  {isAr ? 'تثبيت التطبيق على iPhone / iPad' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  className={`p-1 ${t.btnRadius} ${t.ghostBtn} cursor-pointer`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-sm leading-relaxed">
                <p className={`flex items-center gap-2 ${t.textSecondary}`}>
                  <Share className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                  <span>
                    {isAr
                      ? '1. اضغط على زر المشاركة (Share) في شريط سفاري السفلي.'
                      : '1. Tap the Share button in the Safari toolbar.'}
                  </span>
                </p>
                <p className={t.textSecondary}>
                  {isAr
                    ? '2. مرّر للأسفل واختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                    : '2. Scroll down and tap "Add to Home Screen".'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className={`mt-2 w-full h-10 text-xs font-semibold transition-all cursor-pointer ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
                >
                  {isAr ? 'حسناً' : 'Got it'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
