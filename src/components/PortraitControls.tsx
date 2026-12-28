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
  accentHex,
  accentText,
  onChangeLight,
}) => {
  return (
    <div className="flex w-full flex-col items-center gap-1.5 px-3">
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
    </div>
  );
};
