import { cn } from "@/lib/utils";

// The TANMIA 360 mark: a red square holding an open 360° ring with an
// arrowhead. Pure SVG, so it stays sharp at any size and in both themes.
export function BrandIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-8 shrink-0", className)} aria-hidden>
      <rect width="48" height="48" className="fill-brand" />
      <path
        d="M24 9a15 15 0 1 1-13.6 8.7"
        fill="none"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="square"
      />
      <path d="M7.4 13.6 12.6 15.3 9.4 19.6Z" fill="white" />
      <text
        x="24"
        y="28.2"
        textAnchor="middle"
        direction="ltr"
        fill="white"
        fontSize="11"
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        360
      </text>
    </svg>
  );
}
