import { cn } from "@/components/shared/lib/utils";

type CornerPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

interface CrystalCornerProps {
  position: CornerPosition;
  size?: "sm" | "md";
}

const SIZE_CLASSES = {
  sm: "w-10 h-10 md:w-12 md:h-12",
  md: "w-12 h-12 md:w-14 md:h-14",
} as const;

export default function CrystalCorner({ position, size = "md" }: CrystalCornerProps) {
  const transforms: Record<CornerPosition, string> = {
    "top-left": "top-0 left-0",
    "top-right": "top-0 right-0 -scale-x-100",
    "bottom-left": "bottom-0 left-0 -scale-y-100",
    "bottom-right": "bottom-0 right-0 -scale-x-100 -scale-y-100",
  };

  return (
    <svg
      className={cn("absolute z-[5] pointer-events-none", SIZE_CLASSES[size], transforms[position])}
      viewBox="0 0 60 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`filigree-gold-${position}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F0D890" />
          <stop offset="50%" stopColor="#C9A84C" />
          <stop offset="100%" stopColor="#8B7530" />
        </linearGradient>
        <filter id={`filigree-glow-${position}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g
        stroke={`url(#filigree-gold-${position})`}
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        filter={`url(#filigree-glow-${position})`}
        opacity="0.85"
      >
        <path d="M4,4 L4,22" />
        <path d="M4,4 L22,4" />
        <path d="M4,18 C4,12 8,8 14,6 Q20,4 24,6 Q20,8 16,10 Q12,12 10,16 Q8,20 6,22" />
        <path d="M8,14 Q10,10 14,8 Q16,8 14,10 Q12,12 10,14" strokeWidth="0.8" opacity="0.6" />
        <path d="M18,8 L20,6 L22,8 L20,10 Z" strokeWidth="0.7" fill="#C9A84C" fillOpacity="0.3" />
        <circle cx="6" cy="6" r="1" fill="#F0D890" fillOpacity="0.5" stroke="none" />
        <circle cx="26" cy="4" r="0.7" fill="#C9A84C" fillOpacity="0.4" stroke="none" />
        <circle cx="4" cy="26" r="0.7" fill="#C9A84C" fillOpacity="0.4" stroke="none" />
      </g>
    </svg>
  );
}
