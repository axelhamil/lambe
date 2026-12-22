import { GLYPH_PATH } from "../brand/glyph-path";
import { cn } from "../ui/cn";

export interface LambeGlyphProps {
  className?: string;
}

export function LambeGlyph({ className }: LambeGlyphProps) {
  return (
    <svg
      className={cn("text-brand", className)}
      viewBox="2.5 16 28.5 29"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={GLYPH_PATH} />
    </svg>
  );
}
