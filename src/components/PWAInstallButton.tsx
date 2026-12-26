import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'pill' | 'card';
  accentHex?: string;
  accentText?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'pill',
  accentHex = '#f59e0b',
  accentText = '#09090b',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (variant === 'pill') {
    if (isInstalled || (!isInstallable && !isIOS)) {
      return null;
    }

    return (
      <>
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowGuide(true);
            }
          }}
          className="liquid-pill-btn flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold whitespace-nowrap shadow-md"
          style={{ backgroundColor: accentHex, color: accentText }}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install App</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-md">
            <div className="liquid-glass w-full max-w-xs rounded-3xl p-5 text-left text-zinc-100 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/app-icon.png"
                    alt="Voidcam"
                    className="h-10 w-10 rounded-xl object-cover ring-1 ring-white/15"
                  />
                  <div>
                    <div className="text-sm font-bold text-white">Pasang Voidcam</div>
                    <div className="text-[11px] text-zinc-400">iPhone / iPad Safari</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-zinc-200"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-200">
                <li className="flex items-start gap-2">
                  <Share className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    Pilih <strong>Tambahkan ke Layar Utama</strong>, lalu tekan <strong>Tambah</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 min-h-[42px] w-full rounded-2xl text-xs font-semibold"
                style={{ backgroundColor: accentHex, color: accentText }}
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  // Card variant inside Info / Settings drawer
  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-3.5">
      <div className="flex items-center gap-3">
        <img
          src="/app-icon.png"
          alt="Voidcam app icon"
          className="h-12 w-12 shrink-0 rounded-2xl object-cover ring-1 ring-white/15 shadow-md"
        />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white">Pasang Sebagai Aplikasi</div>
          <div className="mt-0.5 text-[11px] leading-snug text-zinc-300">
            {isInstalled
              ? 'Voidcam sudah terpasang di layar utama perangkat ini.'
              : 'Pasang ikon lensa ini ke layar utama HP dan gunakan seperti aplikasi mandiri (bisa offline).'}
          </div>
        </div>
      </div>

      {isInstalled ? (
        <div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-2 text-[11px] font-semibold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Sudah Terpasang</span>
        </div>
      ) : isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="liquid-pill-btn mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold"
          style={{ backgroundColor: accentHex, color: accentText }}
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install Voidcam Sekarang</span>
        </button>
      ) : isIOS ? (
        <p className="mt-3 rounded-xl bg-white/[0.06] px-3 py-2 text-[11px] leading-relaxed text-zinc-200">
          Di Safari: ketuk tombol <strong>Bagikan</strong> lalu pilih{' '}
          <strong>Tambahkan ke Layar Utama</strong>.
        </p>
      ) : (
        <p className="mt-3 rounded-xl bg-white/[0.06] px-3 py-2 text-[11px] leading-relaxed text-zinc-200">
          Buka tautan aplikasi di Chrome Android, ketuk menu <strong>⋮</strong> lalu pilih{' '}
          <strong>Install aplikasi</strong> / <strong>Tambahkan ke layar utama</strong>.
        </p>
      )}
    </div>
  );
};
