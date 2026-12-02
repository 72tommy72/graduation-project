/** Illustration of an eye inside a scanning frame, used on the sign-in pages. */
export default function EyeScanArt({ className = 'w-full h-full' }) {
  return (
    <svg viewBox="0 0 400 300" className={className} data-testid="art" aria-hidden="true">
      <rect width="400" height="300" rx="16" fill="#fff5f6" />
      <path d="M60 138c38-54 86-80 140-80s102 26 140 80c-38 54-86 80-140 80S98 192 60 138Z" fill="#fff" stroke="#630e2b" strokeWidth="5" />
      <circle cx="200" cy="136" r="50" fill="#a53556" />
      <circle cx="200" cy="136" r="24" fill="#420017" />
      <circle cx="218" cy="119" r="9" fill="#fff" />
      <path d="M92 168c30 34 66 50 108 50s78-16 108-50c-26 56-62 80-108 80s-82-24-108-80Z" fill="#fd789a" />
      <g fill="none" stroke="#a53556" strokeWidth="6" strokeLinecap="round">
        <path d="M30 70V42a12 12 0 0 1 12-12h28" />
        <path d="M330 30h28a12 12 0 0 1 12 12v28" />
        <path d="M370 230v28a12 12 0 0 1-12 12h-28" />
        <path d="M70 270H42a12 12 0 0 1-12-12v-28" />
      </g>
      <path d="M70 222h260" stroke="#630e2b" strokeWidth="2" strokeDasharray="6 8" />
    </svg>
  );
}
