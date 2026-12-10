import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/** One sample: time in ms, value in [0, 1] (null = no data). */
export interface LinePoint {
  readonly t: number;
  readonly v: number | null;
}

export interface ChartMarker {
  readonly t: number;
  readonly label: string;
  /** Solid dot by default; hollow ring for a secondary kind of event. */
  readonly hollow?: boolean;
}

interface LineChartProps {
  points: readonly LinePoint[];
  markers: readonly ChartMarker[];
  /** Samples after this instant are drawn dashed (a projection, not history). */
  nowT: number;
  formatTick: (t: number) => string;
  formatValue: (v: number) => string;
  formatTime: (t: number) => string;
  /** Accessible name for the chart. */
  label: string;
  /** Id of the element holding the chart's text equivalent. */
  describedBy?: string;
  height?: number;
}

const MARGIN = { top: 20, right: 16, bottom: 30, left: 44 };
const Y_TICKS = [0, 0.5, 1];
const X_TICKS = 5;

function pathFor(points: readonly LinePoint[], x: (t: number) => number, y: (v: number) => number) {
  let d = '';
  let pen = false;
  for (const p of points) {
    if (p.v === null) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** Index of the sample nearest `t` (points are sorted by t). */
function nearest(points: readonly LinePoint[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((points[mid]?.t ?? 0) < t) lo = mid + 1;
    else hi = mid;
  }
  const before = points[lo - 1];
  const at = points[lo];
  if (before && at && t - before.t < at.t - t) return lo - 1;
  return lo;
}

/** First sample at or after `t` — the value just after an event (its snap). */
function atOrAfter(points: readonly LinePoint[], t: number): LinePoint | undefined {
  return points.find((p) => p.t >= t);
}

/**
 * A single-series line chart, hand-drawn in SVG. Recessive axes, one accent line, ringed event
 * markers, a dashed projection, and a crosshair readout that works by pointer and by keyboard.
 */
export function LineChart({
  points,
  markers,
  nowT,
  formatTick,
  formatValue,
  formatTime,
  label,
  describedBy,
  height = 300,
}: LineChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  const clipId = useId();

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || last.t <= first.t) return null;

  const innerW = width - MARGIN.left - MARGIN.right;
  const innerH = height - MARGIN.top - MARGIN.bottom;
  const x = (t: number) => MARGIN.left + ((t - first.t) / (last.t - first.t)) * innerW;
  const y = (v: number) => MARGIN.top + (1 - v) * innerH;

  const past = points.filter((p) => p.t <= nowT);
  const boundary = past.at(-1);
  const future = points.filter((p) => p.t > nowT);
  const projected = boundary ? [boundary, ...future] : future;

  const pastLine = pathFor(past, x, y);
  const pastArea =
    boundary && past[0]
      ? `${pastLine}L${x(boundary.t).toFixed(1)},${y(0).toFixed(1)}L${x(past[0].t).toFixed(1)},${y(0).toFixed(1)}Z`
      : '';

  const ticks = Array.from(
    { length: X_TICKS },
    (_, i) => first.t + ((last.t - first.t) * i) / (X_TICKS - 1),
  );
  const nowX = x(Math.min(Math.max(nowT, first.t), last.t));
  const activePoint = active === null ? undefined : points[active];
  const markerDots = markers
    .map((m) => ({ m, p: atOrAfter(points, m.t) }))
    .filter((d): d is { m: ChartMarker; p: LinePoint & { v: number } } => d.p?.v != null);
  const dense = markerDots.length > 150;

  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const t = first.t + ((event.clientX - rect.left) / rect.width) * (last.t - first.t);
    setActive(nearest(points, t));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = Math.max(1, Math.round(points.length / 60));
    const current = active ?? nearest(points, nowT);
    const moves: Record<string, number> = {
      ArrowLeft: current - step,
      ArrowRight: current + step,
      Home: 0,
      End: points.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(points.length - 1, Math.max(0, next)));
  };

  // Beside the crosshair, inside the plot: right of it on the left half, left of it on the right.
  const activeX = activePoint ? x(activePoint.t) : 0;
  const flip = activeX > width / 2;

  return (
    <div
      ref={box}
      className="relative"
      tabIndex={0}
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read values.`}
      aria-describedby={describedBy}
      onKeyDown={onKeyDown}
      onFocus={() => {
        setActive((a) => a ?? nearest(points, nowT));
      }}
      onBlur={() => {
        setActive(null);
      }}
    >
      <svg width={width} height={height} className="block max-w-full" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <rect x={MARGIN.left} y={0} width={innerW} height={height} />
          </clipPath>
        </defs>

        {/* Recessive axes: three hairlines and their labels. */}
        {Y_TICKS.map((v) => (
          <g key={v}>
            <line
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(v)}
              y2={y(v)}
              className="stroke-hairline"
              strokeWidth={1}
            />
            <text
              x={MARGIN.left - 8}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
              className="fill-ink-muted text-[11px]"
            >
              {formatValue(v)}
            </text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <text
            key={t}
            x={x(t)}
            y={height - 8}
            textAnchor={i === 0 ? 'start' : i === X_TICKS - 1 ? 'end' : 'middle'}
            className="fill-ink-muted text-[11px]"
          >
            {formatTick(t)}
          </text>
        ))}

        {/* Now: where history ends and the projection begins. */}
        {nowT < last.t ? (
          <g>
            <line
              x1={nowX}
              x2={nowX}
              y1={MARGIN.top - 6}
              y2={y(0)}
              className="stroke-ink-muted"
              strokeWidth={1}
            />
            <text
              x={nowX}
              y={MARGIN.top - 10}
              textAnchor="middle"
              className="fill-ink-muted text-[11px]"
            >
              now
            </text>
          </g>
        ) : null}

        <g clipPath={`url(#${clipId})`}>
          <path d={pastArea} className="fill-accent" opacity={0.07} />
          <path
            d={pastLine}
            pathLength={1}
            strokeDasharray="1"
            fill="none"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="animate-draw stroke-accent"
          />
          <path
            d={pathFor(projected, x, y)}
            fill="none"
            strokeWidth={2}
            strokeDasharray="5 5"
            strokeLinecap="round"
            className="stroke-accent"
            opacity={0.55}
          />
          {markerDots.map(({ m, p }) =>
            m.hollow ? (
              <circle
                key={`${String(m.t)}-${m.label}`}
                cx={x(p.t)}
                cy={y(p.v)}
                r={4}
                strokeWidth={1.5}
                className="fill-paper stroke-accent"
              />
            ) : (
              <circle
                key={`${String(m.t)}-${m.label}`}
                cx={x(p.t)}
                cy={y(p.v)}
                r={dense ? 2.5 : 4}
                strokeWidth={dense ? 0 : 2}
                className="fill-accent stroke-paper"
              />
            ),
          )}
        </g>

        {activePoint && activePoint.v !== null ? (
          <g pointerEvents="none">
            <line
              x1={x(activePoint.t)}
              x2={x(activePoint.t)}
              y1={MARGIN.top}
              y2={y(0)}
              className="stroke-ink-muted"
              strokeWidth={1}
            />
            <circle
              cx={x(activePoint.t)}
              cy={y(activePoint.v)}
              r={5}
              strokeWidth={2}
              className="fill-accent stroke-paper"
            />
          </g>
        ) : null}

        {/* The hit target is the whole plot, not the 2px line. */}
        <rect
          x={MARGIN.left}
          y={MARGIN.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          onPointerMove={onPointerMove}
          onPointerLeave={() => {
            setActive(null);
          }}
        />
      </svg>

      <div
        aria-live="polite"
        className={`pointer-events-none absolute ${flip ? '-translate-x-full' : ''}`}
        style={{ left: flip ? activeX - 10 : activeX + 10, top: MARGIN.top + 6 }}
      >
        {activePoint && activePoint.v !== null ? (
          <div className="rounded-md border border-hairline bg-paper px-3 py-1.5 shadow-sm">
            <span className="block text-sm font-semibold text-ink">
              {formatValue(activePoint.v)}
            </span>
            <span className="block text-xs whitespace-nowrap text-ink-muted">
              {formatTime(activePoint.t)}
              {activePoint.t > nowT ? ' · projected' : ''}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
