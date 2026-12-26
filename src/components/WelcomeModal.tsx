import React from 'react';
import { getTexts } from '../lib/i18n';
import { Language } from '../types/camera';

interface WelcomeModalProps {
  open: boolean;
  language: Language;
  accentHex: string;
  accentText: string;
  onClose: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  open,
  language,
  accentHex,
  accentText,
  onClose,
}) => {
  if (!open) return null;
  const t = getTexts(language);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voidcam-welcome-title"
    >
      <div className="liquid-glass w-full max-w-sm rounded-3xl p-7 text-center shadow-2xl shadow-black/60">
        <div className="mx-auto mb-5 h-20 w-20 overflow-hidden rounded-[22px] ring-1 ring-white/15 shadow-xl shadow-black/50">
          <img
            src="/app-icon.png"
            alt="Voidcam icon"
            className="h-full w-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>

        <h1
          id="voidcam-welcome-title"
          className="text-2xl font-bold tracking-tight text-white"
        >
          {t.welcomeTitle}
        </h1>
        <p className="mt-1 font-mono-num text-xs text-zinc-400">
          {t.welcomeVersion}
        </p>

        <p className="mt-4 text-sm leading-relaxed text-zinc-300">
          {t.welcomeBody}
        </p>

        <div className="mt-5 border-t border-white/10 pt-4 text-xs text-zinc-400">
          <span>{t.developerLabel}: </span>
          <span className="font-semibold text-zinc-100">{t.developerName}</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[48px] w-full rounded-2xl px-6 py-3 text-sm font-semibold tracking-tight transition-transform active:scale-[0.98]"
          style={{ backgroundColor: accentHex, color: accentText }}
        >
          {t.understand}
        </button>
      </div>
    </div>
  );
};
