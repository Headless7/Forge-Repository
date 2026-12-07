type Blob = { cx: number; cy: number; r: number; rings: number; phase: number; lobes: [number, number, number] };

/** Concentric, slightly drifting outlines, like the contour lines of a topographic map. */
function ringPath(blob: Blob, ring: number): string {
  const t = ring / blob.rings;
  const r = blob.r * Math.pow(t, 0.92);
  const cx = blob.cx + ring * 0.9;
  const cy = blob.cy - ring * 0.6;
  const phase = blob.phase + ring * 0.07;
  const [a, b, c] = blob.lobes;
  const steps = 160;
  let d = "";
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const wobble = 1 + a * Math.sin(2 * theta + phase) + b * Math.sin(3 * theta + phase * 1.7) + c * Math.sin(5 * theta - phase);
    const x = cx + Math.cos(theta) * r * wobble;
    const y = cy + Math.sin(theta) * r * wobble * 0.92;
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${d}Z`;
}

const BLOBS: Blob[] = [
  { cx: 770, cy: 330, r: 330, rings: 17, phase: 0.6, lobes: [0.2, 0.1, 0.05] },
  { cx: 1040, cy: 640, r: 250, rings: 13, phase: 2.4, lobes: [0.16, 0.12, 0.06] },
];

/** Decorative only. Fixed geometry, so server and client render the same markup. */
export function ContourArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1200 1000" aria-hidden focusable="false" className={className}>
      <defs>
        <linearGradient id="contour-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="0.55" stopColor="var(--info)" />
          <stop offset="1" stopColor="var(--stage-published)" />
        </linearGradient>
      </defs>
      {BLOBS.map((blob, bi) => (
        <g key={bi} fill="none" stroke="url(#contour-stroke)" strokeWidth="1.4">
          {Array.from({ length: blob.rings }, (_, i) => i + 1).map((ring) => (
            <path key={ring} d={ringPath(blob, ring)} strokeOpacity={0.14 + (ring / blob.rings) * 0.7} />
          ))}
        </g>
      ))}
    </svg>
  );
}
