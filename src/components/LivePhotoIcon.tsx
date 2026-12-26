/**
 * Unmistakable concentric Live Photo icon (inspired by pro mobile cameras):
 * dashed outer ring + solid inner ring + bright center dot, with diagonal slash when OFF.
 */
export function LivePhotoIcon({
  active,
  size = 18,
  color = 'currentColor',
}: {
  active: boolean;
  size?: number;
  color?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={active ? 'animate-pulse' : ''}
    >
      {/* Dashed outer motion ring */}
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke={color}
        strokeWidth="1.65"
        strokeDasharray="2.3 2.35"
        strokeLinecap="round"
        opacity={active ? 1 : 0.7}
      />
      {/* Solid inner aperture ring */}
      <circle
        cx="12"
        cy="12"
        r="5.6"
        stroke={color}
        strokeWidth="1.65"
        opacity={active ? 1 : 0.78}
      />
      {/* Solid center dot */}
      <circle cx="12" cy="12" r="2.35" fill={color} />
      {/* Subtle diagonal slash when OFF */}
      {!active && (
        <line
          x1="4.2"
          y1="19.8"
          x2="19.8"
          y2="4.2"
          stroke={color}
          strokeWidth="1.85"
          strokeLinecap="round"
          opacity="0.92"
        />
      )}
    </svg>
  );
}
