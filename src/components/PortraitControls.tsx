import React from 'react';
import { getPortraitLightLabels } from '../lib/i18n';
import { Language, PortraitLightMode } from '../types/camera';

interface PortraitControlsProps {
  language: Language;
  lightMode: PortraitLightMode;
  aperture: number;
  accentHex: string;
  accentText: string;
  onChangeLight: (mode: PortraitLightMode) => void;
  onChangeAperture: (val: number) => void;
}

const LIGHT_MODES: PortraitLightMode[] = [
  'natural',
  'studio',
  'contour',
  'stage',
  'mono',
];

export const PortraitControls: React.FC<PortraitControlsProps> = ({
  language,
  lightMode,
  aperture,
  accentHex,
  accentText,
  onChangeLight,
  onChangeAperture,
}) => {
  return (
    <div className="flex w-full flex-col items-center gap-2 px-3">
      <div className="liquid-glass flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 no-scrollbar">
        {LIGHT_MODES.map((m) => {
          const active = m === lightMode;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onChangeLight(m)}
              className="liquid-pill-btn whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold"
              style={
                active
                  ? { backgroundColor: accentHex, color: accentText }
                  : { color: '#d4d4d8' }
              }
            >
              {getPortraitLightLabels(language)[m]}
            </button>
          );
        })}
      </div>

      <div className="liquid-glass-subtle flex w-full max-w-xs items-center gap-3 rounded-full px-4 py-1.5">
        <span className="font-mono-num text-[11px] font-semibold text-zinc-200 whitespace-nowrap">
          f/{aperture.toFixed(1)}
        </span>
        <input
          type="range"
          min={1.4}
          max={16}
          step={0.1}
          value={aperture}
          onChange={(e) => onChangeAperture(parseFloat(e.target.value))}
          className="void-slider w-full"
          aria-label="Aperture"
        />
      </div>
    </div>
  );
};
