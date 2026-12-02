/** Eye drawing with the lower-lid target, taken as is from the dashboard design. */
export default function EyeGuide() {
  return (
    <svg className="w-full h-full" fill="none" viewBox="0 0 260 130" aria-hidden="true">
    <path d="M 20 65 Q 130 10 240 65 Q 130 120 20 65 Z" fill="#FFFFFF" stroke="#dac0c4" strokeWidth="1.5" />
    <circle cx="130" cy="65" fill="#554245" r="28" />
    <circle cx="130" cy="65" fill="#221a1d" r="14" />
    <circle cx="124" cy="59" fill="#FFFFFF" opacity="0.8" r="4" />
    <path d="M 45 78 Q 130 122 215 78 Q 180 110 130 112 Q 80 110 45 78 Z" fill="#ffb1c1" opacity="0.95" />
    <path d="M 60 88 Q 130 120 200 88 Q 170 106 130 108 Q 90 106 60 88 Z" fill="#e77791" />
    <path d="M 95 98 Q 110 104 125 101" opacity="0.6" stroke="#630e2b" strokeLinecap="round" strokeWidth="1" />
    <path d="M 135 101 Q 148 104 165 97" opacity="0.6" stroke="#630e2b" strokeLinecap="round" strokeWidth="1" />
    <rect fill="rgba(31, 122, 77, 0.08)" height="34" rx="17" stroke="#1F7A4D" strokeDasharray="4 4" strokeWidth="2" width="156" x="52" y="80" />
    <path d="M 45 72 L 45 64 L 53 64" stroke="#1F7A4D" strokeLinecap="round" strokeWidth="2" />
    <path d="M 215 72 L 215 64 L 207 64" stroke="#1F7A4D" strokeLinecap="round" strokeWidth="2" />
    <path d="M 45 110 L 45 118 L 53 118" stroke="#1F7A4D" strokeLinecap="round" strokeWidth="2" />
    <path d="M 215 110 L 215 118 L 207 118" stroke="#1F7A4D" strokeLinecap="round" strokeWidth="2" />
    </svg>
  );
}
