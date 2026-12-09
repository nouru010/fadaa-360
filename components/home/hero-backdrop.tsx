"use client";

import { useEffect, useRef } from "react";

/** Road the cyclist climbs: bottom left up to the top right. */
const ROAD =
  "M-40 560 C120 540 230 500 360 470 C500 438 580 410 680 360 C780 310 880 268 990 240 C1080 218 1150 206 1240 200";
const CLIMB_SECONDS = 70;
/** Where the cyclist rests (fraction of the climb) when motion is off. */
const STILL_AT = 0.55;

/**
 * Quiet hero background: a low-contrast mountain road with a cyclist slowly
 * climbing it. Pure inline SVG with SMIL animation, so there is no file to
 * download, no animation loop in JS and no layout work. Motion stops for
 * prefers-reduced-motion, small screens, weak or data-saving devices, and
 * whenever the hero is off screen or the tab is hidden.
 */
export function HeroBackdrop() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 640px)");
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    const weak = (nav.hardwareConcurrency ?? 8) <= 2 || nav.connection?.saveData === true;
    let onScreen = true;

    const sync = () => {
      const still = reduced.matches || small.matches || weak;
      if (still) {
        svg.setCurrentTime(CLIMB_SECONDS * STILL_AT);
        svg.pauseAnimations();
      } else if (onScreen && !document.hidden) {
        svg.unpauseAnimations();
      } else {
        svg.pauseAnimations();
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    observer.observe(svg);
    reduced.addEventListener("change", sync);
    small.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", sync);
      small.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none">
      <svg
        ref={svgRef}
        className="text-muted-foreground absolute inset-0 size-full"
        viewBox="0 0 1200 600"
        preserveAspectRatio="xMidYMax slice"
        fill="none"
      >
        {/* Drifting clouds */}
        <g fill="currentColor" opacity="0.07">
          <g>
            <ellipse cx="260" cy="110" rx="70" ry="16" />
            <ellipse cx="300" cy="98" rx="44" ry="14" />
            <animateTransform attributeName="transform" type="translate" values="0 0; 90 0; 0 0" dur="120s" repeatCount="indefinite" />
          </g>
          <g>
            <ellipse cx="860" cy="70" rx="56" ry="12" />
            <ellipse cx="890" cy="60" rx="34" ry="11" />
            <animateTransform attributeName="transform" type="translate" values="0 0; -70 0; 0 0" dur="140s" repeatCount="indefinite" />
          </g>
        </g>

        {/* Far ridge */}
        <path
          fill="currentColor"
          opacity="0.06"
          d="M0 400 L110 330 L200 360 L330 250 L450 320 L560 230 L700 330 L820 270 L930 310 L1060 220 L1200 280 V600 H0 Z"
        />
        {/* Near hill: the road runs along its crest */}
        <path fill="currentColor" opacity="0.08" d={`${ROAD} V600 H-40 Z`} />

        {/* Road */}
        <path id="hero-road" d={ROAD} className="stroke-brand" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 10" opacity="0.35" />

        {/* Cyclist */}
        <g className="stroke-brand" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0">
          <animate attributeName="opacity" values="0;0.55;0.55;0" keyTimes="0;0.06;0.94;1" dur={`${CLIMB_SECONDS}s`} repeatCount="indefinite" />
          <animateMotion dur={`${CLIMB_SECONDS}s`} repeatCount="indefinite" rotate="auto">
            <mpath href="#hero-road" />
          </animateMotion>
          <g transform="translate(0 -9)">
            {[-10, 10].map((x) => (
              <g key={x} transform={`translate(${x} 0)`}>
                <circle r="7" />
                <path d="M-7 0 H7 M0 -7 V7" strokeWidth="1" opacity="0.6">
                  <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.4s" repeatCount="indefinite" />
                </path>
              </g>
            ))}
            {/* Frame, seat post and handlebar */}
            <path d="M-10 0 L-2 0 L5 -11 L-5 -11 Z M-2 0 L-5 -11 M5 -11 L10 0 M5 -11 L4 -15 L7 -15" />
            {/* Rider leaning into the climb */}
            <path d="M-5 -12 L1 -23 L5 -15 M1 -23 L-2 -12" />
            <circle cx="3" cy="-27" r="3" />
          </g>
        </g>
      </svg>

      {/* Wash that keeps the text and buttons crisp over the scene */}
      <div className="from-background via-background/85 to-background/40 absolute inset-0 bg-linear-to-l max-md:bg-background/75 max-md:bg-none" />
    </div>
  );
}
