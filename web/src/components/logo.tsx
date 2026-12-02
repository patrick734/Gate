import { SITE } from "@/config/site";

/** The Gate mark: an arch (cyan) with a check through it (fuchsia). Drawn on a 64 grid. */
export const ARCH = "M14 56V28a18 18 0 0 1 36 0v28";
export const CHECK = "M22 41l7 7 13-14";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(34,211,238,0.45))" } : undefined}>
      <path d={ARCH} stroke="#22D3EE" strokeWidth="6" strokeLinecap="round" />
      <path d={CHECK} stroke="#E879F9" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The brand name as a logo, in cyan. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
