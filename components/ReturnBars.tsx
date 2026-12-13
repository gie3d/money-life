/**
 * Two small bars from a zero line, for an investment's whole result in two parts: the top one the profit or loss on
 * what is still held, the bottom one the profit taken by selling. Green to the right for a gain, red to the left for
 * a loss, both on one scale, so it shows at a glance which part is bigger and whether they cancel out.
 */
export default function ReturnBars({ held, sold, title }: { held: number; sold: number; title: string }) {
  const W = 56;
  const mid = W / 2;
  const scale = Math.max(Math.abs(held), Math.abs(sold)) || 1;
  const bar = (v: number, y: number) => {
    // At least a sliver, so a small part still shows which way it went.
    const len = Math.max(1.5, (Math.abs(v) / scale) * (mid - 2));
    return <rect x={v < 0 ? mid - len : mid} y={y} width={len} height={7} rx={1.5}
      className={v > 0 ? "fill-go-text" : v < 0 ? "fill-miss-text" : "fill-line"} />;
  };
  return (
    <svg width={W} height={28} viewBox={`0 0 ${W} 28`} role="img" aria-label={title} className="shrink-0">
      <title>{title}</title>
      {bar(held, 5)}
      {bar(sold, 16)}
      <line x1={mid} x2={mid} y1={2} y2={26} strokeWidth={1} className="stroke-ink-3" />
    </svg>
  );
}
