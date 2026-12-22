import React, { useMemo, useState } from 'react';
import { formatShortDate, linearRegression } from '../lib/analytics';
import type {
  ActualPowerSegmentSeries,
  BikeSummary,
  DailyLoadPoint,
  PowerCohortPoint,
  PowerEffortPoint,
} from '../lib/types';

function EmptyChartBox({ message, height = 260 }: { message: string; height?: number }) {
  return (
    <div
      style={{ height }}
      className="flex items-center justify-center border border-dashed border-[#DDE1E6] bg-[#FAFBFB] text-sm text-[#66707C] px-6 text-center"
    >
      {message}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Fitness, Fatigue & Form Dual-Band Timeline Chart
// ---------------------------------------------------------------------------
export function FitnessTimelineChart({
  series,
  sport,
}: {
  series: DailyLoadPoint[];
  sport: 'combined' | 'cycling' | 'running';
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 920;
  const height = 340;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const upperH = 192;
  const gapH = 26;
  const lowerT = padT + upperH + gapH;
  const lowerH = 74;
  const chartW = width - padL - padR;

  const computed = useMemo(() => {
    if (series.length < 2) return null;
    const ctlArr = series.map((d) =>
      sport === 'cycling' ? d.ctlCycling : sport === 'running' ? d.ctlRunning : d.ctlCombined
    );
    const atlArr = series.map((d) =>
      sport === 'cycling' ? d.atlCycling : sport === 'running' ? d.atlRunning : d.atlCombined
    );
    const tsbArr = series.map((d) =>
      sport === 'cycling' ? d.tsbCycling : sport === 'running' ? d.tsbRunning : d.tsbCombined
    );
    const loadArr = series.map((d) =>
      sport === 'cycling' ? d.cyclingLoad : sport === 'running' ? d.runningLoad : d.totalLoad
    );

    const maxUpper = Math.max(
      20,
      ...ctlArr,
      ...atlArr,
      Math.max(...loadArr) * 0.55
    );
    const niceMaxUpper = Math.ceil(maxUpper / 10) * 10;

    const maxAbsTsb = Math.max(15, ...tsbArr.map((v) => Math.abs(v)));
    const niceTsb = Math.ceil(maxAbsTsb / 10) * 10;

    const xOf = (i: number) => padL + (i / Math.max(1, series.length - 1)) * chartW;
    const yUpper = (v: number) => padT + upperH - (Math.min(niceMaxUpper, Math.max(0, v)) / niceMaxUpper) * upperH;
    const yLoad = (v: number) => padT + upperH - (Math.min(niceMaxUpper * 1.8, Math.max(0, v)) / (niceMaxUpper * 1.8)) * upperH;
    const yTsb = (v: number) => lowerT + lowerH / 2 - (Math.max(-niceTsb, Math.min(niceTsb, v)) / niceTsb) * (lowerH / 2);

    const ctlPath = ctlArr.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yUpper(v).toFixed(1)}`).join(' ');
    const atlPath = atlArr.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yUpper(v).toFixed(1)}`).join(' ');
    const tsbPath = tsbArr.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yTsb(v).toFixed(1)}`).join(' ');
    const zeroY = yTsb(0);
    const tsbArea = `${tsbPath} L${xOf(series.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${xOf(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

    const tickCount = Math.min(6, series.length);
    const xTicks: { idx: number; label: string }[] = [];
    for (let t = 0; t < tickCount; t++) {
      const idx = Math.round((t / Math.max(1, tickCount - 1)) * (series.length - 1));
      xTicks.push({ idx, label: formatShortDate(series[idx].dateKey) });
    }

    return {
      ctlArr,
      atlArr,
      tsbArr,
      loadArr,
      niceMaxUpper,
      niceTsb,
      xOf,
      yUpper,
      yLoad,
      yTsb,
      zeroY,
      ctlPath,
      atlPath,
      tsbPath,
      tsbArea,
      xTicks,
    };
  }, [series, sport, chartW]);

  if (!computed) {
    return <EmptyChartBox message="Not enough activity history yet to draw a training load timeline." height={300} />;
  }

  const barW = Math.max(1.5, Math.min(6, chartW / series.length - 0.5));
  const primaryColor = sport === 'running' ? '#9A4A2E' : '#1C4E78';
  const hovered = hoverIdx !== null ? series[hoverIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const rawIdx = Math.round(((relX - padL) / chartW) * (series.length - 1));
    setHoverIdx(Math.max(0, Math.min(series.length - 1, rawIdx)));
  };

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block select-none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Fitness, fatigue, and form timeline chart"
      >
        {/* Horizontal gridlines for upper CTL/ATL band */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = Math.round(computed.niceMaxUpper * f);
          const y = computed.yUpper(val);
          return (
            <g key={f}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke={f === 0 ? '#C6CDD5' : '#ECEFF2'} strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#66707C" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                {val}
              </text>
            </g>
          );
        })}

        {/* Daily load bars */}
        {series.map((d, i) => {
          const x = computed.xOf(i) - barW / 2;
          if (sport === 'combined') {
            const cycTop = computed.yLoad(d.cyclingLoad);
            const runTop = computed.yLoad(d.cyclingLoad + d.runningLoad);
            const base = padT + upperH;
            return (
              <g key={d.dateKey}>
                {d.cyclingLoad > 0 && (
                  <rect x={x} y={cycTop} width={barW} height={Math.max(1, base - cycTop)} fill="#1C4E78" opacity="0.22" />
                )}
                {d.runningLoad > 0 && (
                  <rect x={x} y={runTop} width={barW} height={Math.max(1, cycTop - runTop)} fill="#9A4A2E" opacity="0.32" />
                )}
              </g>
            );
          }
          const loadVal = computed.loadArr[i];
          if (loadVal <= 0) return null;
          const top = computed.yLoad(loadVal);
          return (
            <rect
              key={d.dateKey}
              x={x}
              y={top}
              width={barW}
              height={Math.max(1, padT + upperH - top)}
              fill={primaryColor}
              opacity="0.24"
            />
          );
        })}

        {/* ATL dashed curve */}
        <path d={computed.atlPath} fill="none" stroke="#66707C" strokeWidth="1.5" strokeDasharray="4 3" />
        {/* CTL solid curve */}
        <path d={computed.ctlPath} fill="none" stroke={primaryColor} strokeWidth="2.4" strokeLinejoin="round" />

        {/* Lower band: Form (TSB) */}
        <text x={padL} y={lowerT - 7} fill="#46505C" fontSize="11" fontFamily="Public Sans, sans-serif" fontWeight="600">
          Form (TSB = CTL − ATL)
        </text>
        <line x1={padL} x2={width - padR} y1={lowerT} y2={lowerT} stroke="#ECEFF2" strokeWidth="1" />
        <line x1={padL} x2={width - padR} y1={computed.zeroY} y2={computed.zeroY} stroke="#B8C1CB" strokeWidth="1" />
        <line x1={padL} x2={width - padR} y1={lowerT + lowerH} y2={lowerT + lowerH} stroke="#C6CDD5" strokeWidth="1" />

        <text x={padL - 8} y={lowerT + 4} textAnchor="end" fill="#66707C" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          +{computed.niceTsb}
        </text>
        <text x={padL - 8} y={computed.zeroY + 3} textAnchor="end" fill="#66707C" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          0
        </text>
        <text x={padL - 8} y={lowerT + lowerH + 3} textAnchor="end" fill="#66707C" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          −{computed.niceTsb}
        </text>

        <path d={computed.tsbArea} fill="#1B5E47" opacity="0.11" />
        <path d={computed.tsbPath} fill="none" stroke="#1B5E47" strokeWidth="1.8" strokeLinejoin="round" />

        {/* X-axis ticks */}
        {computed.xTicks.map((t) => (
          <text
            key={t.idx}
            x={computed.xOf(t.idx)}
            y={height - 8}
            textAnchor={t.idx === 0 ? 'start' : t.idx === series.length - 1 ? 'end' : 'middle'}
            fill="#66707C"
            fontSize="11"
            fontFamily="IBM Plex Mono, monospace"
          >
            {t.label}
          </text>
        ))}

        {/* Hover cursor */}
        {hoverIdx !== null && (
          <g>
            <line
              x1={computed.xOf(hoverIdx)}
              x2={computed.xOf(hoverIdx)}
              y1={padT}
              y2={lowerT + lowerH}
              stroke="#14191F"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.45"
            />
            <circle cx={computed.xOf(hoverIdx)} cy={computed.yUpper(computed.ctlArr[hoverIdx])} r="4" fill={primaryColor} stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx={computed.xOf(hoverIdx)} cy={computed.yUpper(computed.atlArr[hoverIdx])} r="3.5" fill="#66707C" stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx={computed.xOf(hoverIdx)} cy={computed.yTsb(computed.tsbArr[hoverIdx])} r="3.5" fill="#1B5E47" stroke="#FFFFFF" strokeWidth="1.5" />
          </g>
        )}
      </svg>

      {hovered && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 border border-[#C6CDD5] bg-white px-3 py-2 text-xs text-[#14191F]"
          style={{
            left: hoverIdx > series.length * 0.65 ? undefined : `calc(${(computed.xOf(hoverIdx) / width) * 100}% + 12px)`,
            right: hoverIdx > series.length * 0.65 ? `calc(${((width - computed.xOf(hoverIdx)) / width) * 100}% + 12px)` : undefined,
          }}
        >
          <div className="font-semibold mb-1">{formatShortDate(hovered.dateKey)}</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-num text-[11px]">
            <span className="text-[#66707C]">Fitness (CTL)</span>
            <span className="text-right font-medium">{computed.ctlArr[hoverIdx].toFixed(1)}</span>
            <span className="text-[#66707C]">Fatigue (ATL)</span>
            <span className="text-right font-medium">{computed.atlArr[hoverIdx].toFixed(1)}</span>
            <span className="text-[#66707C]">Form (TSB)</span>
            <span className={`text-right font-medium ${computed.tsbArr[hoverIdx] >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}`}>
              {computed.tsbArr[hoverIdx] >= 0 ? '+' : ''}
              {computed.tsbArr[hoverIdx].toFixed(1)}
            </span>
            <span className="text-[#66707C]">Daily Load</span>
            <span className="text-right font-medium">{Math.round(computed.loadArr[hoverIdx])}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Mean Maximal Power (MMP) Multi-Cohort Curve (Log Time Axis)
// ---------------------------------------------------------------------------
export function MmpCurveChart({
  cohorts,
  unit,
}: {
  cohorts: PowerCohortPoint[];
  unit: 'watts' | 'wkg';
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const hasAny = cohorts.some((c) => c.allTime !== null);
  if (!hasAny) {
    return <EmptyChartBox message="No power-profile duration peaks returned for this filter." height={260} />;
  }

  const width = 620;
  const height = 270;
  const padL = 52;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const getVal = (c: PowerCohortPoint, key: 'last90' | 'prior90' | 'last365' | 'allTime') => {
    if (unit === 'wkg') {
      if (key === 'last90') return c.last90Wkg;
      if (key === 'prior90') return c.prior90Wkg;
      if (key === 'last365') return c.last365Wkg;
      return c.allTimeWkg;
    }
    return c[key];
  };

  const allVals: number[] = [];
  for (const c of cohorts) {
    for (const k of ['last90', 'prior90', 'last365', 'allTime'] as const) {
      const v = getVal(c, k);
      if (v !== null) allVals.push(v);
    }
  }
  const maxVal = Math.max(...allVals) * 1.1;
  const minVal = 0;

  const logMin = Math.log10(cohorts[0].seconds);
  const logMax = Math.log10(cohorts[cohorts.length - 1].seconds);
  const xOf = (sec: number) => padL + ((Math.log10(sec) - logMin) / (logMax - logMin)) * chartW;
  const yOf = (val: number) => padT + chartH - ((val - minVal) / Math.max(1e-3, maxVal - minVal)) * chartH;

  const seriesMeta: { key: 'allTime' | 'last365' | 'prior90' | 'last90'; label: string; color: string; dash?: string; width: number }[] = [
    { key: 'allTime', label: 'All-Time', color: '#9BA6B2', dash: '5 4', width: 1.6 },
    { key: 'last365', label: 'Last 12m', color: '#66707C', width: 1.8 },
    { key: 'prior90', label: 'Prior 90d', color: '#9A4A2E', dash: '3 3', width: 1.8 },
    { key: 'last90', label: 'Last 90d', color: '#1C4E78', width: 2.6 },
  ];

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block select-none" role="img" aria-label="Power duration curve comparing time windows">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = maxVal * f;
          const y = yOf(val);
          return (
            <g key={f}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke={f === 0 ? '#C6CDD5' : '#ECEFF2'} strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#66707C" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                {unit === 'wkg' ? val.toFixed(1) : Math.round(val)}
              </text>
            </g>
          );
        })}

        {cohorts.map((c, idx) => {
          const x = xOf(c.seconds);
          return (
            <g key={c.durationKey}>
              <line x1={x} x2={x} y1={padT} y2={padT + chartH} stroke="#F0F2F4" strokeWidth="1" />
              <text
                x={x}
                y={height - 12}
                textAnchor="middle"
                fill={hoverIdx === idx ? '#14191F' : '#66707C'}
                fontSize="11"
                fontWeight={hoverIdx === idx ? '600' : '400'}
                fontFamily="IBM Plex Mono, monospace"
              >
                {c.label}
              </text>
            </g>
          );
        })}

        {seriesMeta.map((s) => {
          const pts = cohorts
            .map((c) => ({ x: xOf(c.seconds), v: getVal(c, s.key) }))
            .filter((p): p is { x: number; v: number } => p.v !== null);
          if (pts.length === 0) return null;
          const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${yOf(p.v).toFixed(1)}`).join(' ');
          return (
            <g key={s.key}>
              {pts.length >= 2 && (
                <path d={d} fill="none" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinejoin="round" />
              )}
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={yOf(p.v)} r={s.key === 'last90' ? 4 : 3} fill={s.color} stroke="#FFFFFF" strokeWidth="1.2" />
              ))}
            </g>
          );
        })}

        {/* Invisible hover columns */}
        {cohorts.map((c, idx) => {
          const x = xOf(c.seconds);
          const colW = chartW / cohorts.length;
          return (
            <rect
              key={`hit-${c.durationKey}`}
              x={x - colW / 2}
              y={padT}
              width={colW}
              height={chartH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#46505C]">
        {seriesMeta.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <span
              className="inline-block w-4 h-0.5"
              style={{
                backgroundColor: s.dash ? 'transparent' : s.color,
                borderTop: s.dash ? `2px dashed ${s.color}` : undefined,
              }}
            />
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 right-2 border border-[#C6CDD5] bg-white px-3 py-2 text-xs text-[#14191F]"
        >
          <div className="font-semibold mb-1">{cohorts[hoverIdx].label} Best</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 font-num text-[11px]">
            {seriesMeta.slice().reverse().map((s) => {
              const v = getVal(cohorts[hoverIdx], s.key);
              return (
                <React.Fragment key={s.key}>
                  <span className="text-[#66707C]">{s.label}</span>
                  <span className="text-right font-medium">
                    {v === null ? '—' : unit === 'wkg' ? `${v.toFixed(2)} W/kg` : `${Math.round(v)} W`}
                  </span>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Power History Scatter + 90-Day Rolling Best Envelope + Trendline
// ---------------------------------------------------------------------------
export function PowerHistoryChart({
  points,
  envelope,
  unit,
  weightKg,
  onSelectActivity,
}: {
  points: PowerEffortPoint[];
  envelope: { dateKey: string; timestamp: number; watts: number; wkg: number | null }[];
  unit: 'watts' | 'wkg';
  weightKg: number;
  onSelectActivity?: (activityId: string) => void;
}) {
  const [hovered, setHovered] = useState<PowerEffortPoint | null>(null);

  const computed = useMemo(() => {
    if (points.length === 0) return null;
    const valOf = (w: number) => (unit === 'wkg' && weightKg > 0 ? w / weightKg : w);
    const minT = Math.min(...points.map((p) => p.timestamp));
    const maxT = Math.max(...points.map((p) => p.timestamp));
    const spanT = Math.max(86_400_000, maxT - minT);

    const vals = points.map((p) => valOf(p.watts));
    const minV = Math.floor(Math.min(...vals) * 0.88);
    const maxV = Math.ceil(Math.max(...vals) * 1.08);
    const spanV = Math.max(1, maxV - minV);

    const reg = linearRegression(points.map((p) => ({ timestamp: p.timestamp, value: valOf(p.watts) })));
    return { valOf, minT, maxT, spanT, minV, maxV, spanV, reg };
  }, [points, unit, weightKg]);

  if (!computed) {
    return <EmptyChartBox message="No ride efforts recorded for this duration and bike filter." height={260} />;
  }

  const width = 620;
  const height = 270;
  const padL = 52;
  const padR = 20;
  const padT = 20;
  const padB = 38;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const xOf = (ts: number) => padL + ((ts - computed.minT) / computed.spanT) * chartW;
  const yOf = (v: number) => padT + chartH - ((v - computed.minV) / computed.spanV) * chartH;

  const envPath = envelope
    .map((e, i) => `${i === 0 ? 'M' : 'L'}${xOf(e.timestamp).toFixed(1)},${yOf(computed.valOf(e.watts)).toFixed(1)}`)
    .join(' ');

  return (
    <div className="relative w-full">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto block select-none" role="img" aria-label="Power effort history over time with 90-day rolling best envelope">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const val = computed.minV + computed.spanV * f;
          const y = yOf(val);
          return (
            <g key={f}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke={f === 0 ? '#C6CDD5' : '#ECEFF2'} strokeWidth="1" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fill="#66707C" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                {unit === 'wkg' ? val.toFixed(1) : Math.round(val)}
              </text>
            </g>
          );
        })}

        {/* Date ticks */}
        {[0, 0.5, 1].map((f) => {
          const ts = computed.minT + computed.spanT * f;
          const dt = new Date(ts);
          const label = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
          return (
            <text
              key={f}
              x={xOf(ts)}
              y={height - 12}
              textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}
              fill="#66707C"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              {label}
            </text>
          );
        })}

        {/* Linear trendline */}
        {computed.reg && (
          <line
            x1={xOf(computed.minT)}
            y1={yOf(computed.reg.evalAt(computed.minT))}
            x2={xOf(computed.maxT)}
            y2={yOf(computed.reg.evalAt(computed.maxT))}
            stroke="#9A4A2E"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            opacity="0.85"
          />
        )}

        {/* 90-day rolling best envelope */}
        {envelope.length >= 2 && (
          <path d={envPath} fill="none" stroke="#1C4E78" strokeWidth="2.2" strokeLinejoin="round" />
        )}

        {/* Scatter dots */}
        {points.map((p, idx) => {
          const cx = xOf(p.timestamp);
          const cy = yOf(computed.valOf(p.watts));
          const isHovered = hovered === p;
          return (
            <circle
              key={`${p.dateKey}-${idx}`}
              cx={cx}
              cy={cy}
              r={isHovered ? 5.5 : 3.4}
              fill={p.deviceWatts === true ? '#1C4E78' : '#7A8D9E'}
              stroke="#FFFFFF"
              strokeWidth={isHovered ? 1.5 : 0.8}
              className={p.activityId && onSelectActivity ? 'cursor-pointer' : ''}
              onMouseEnter={() => setHovered(p)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => {
                if (p.activityId && onSelectActivity) onSelectActivity(p.activityId);
              }}
            />
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#46505C]">
        <div className="flex items-center gap-2">
          <span className="inline-block w-4 h-0.5 bg-[#1C4E78]" />
          <span>90-day rolling best</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-4 border-t-2 border-dashed border-[#9A4A2E]" />
          <span>Linear trend</span>
        </div>
        <span className="text-[#66707C]">Click any ride dot to inspect activity details</span>
      </div>

      {hovered && (
        <div className="pointer-events-none absolute top-2 right-2 border border-[#C6CDD5] bg-white px-3 py-2 text-xs text-[#14191F] max-w-[220px]">
          <div className="font-semibold truncate">{hovered.activityName}</div>
          <div className="text-[#66707C] mt-0.5">{formatShortDate(hovered.dateKey)}{hovered.bikeName ? ` · ${hovered.bikeName}` : ''}</div>
          <div className="font-num font-semibold mt-1">
            {unit === 'wkg' && hovered.wkg !== null
              ? `${hovered.wkg.toFixed(2)} W/kg (${Math.round(hovered.watts)} W)`
              : `${Math.round(hovered.watts)} W`}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Bike Speed Horizontal Grouped Bar Chart
// ---------------------------------------------------------------------------
export function BikeSpeedBarChart({
  bikes,
  flatLabel,
}: {
  bikes: BikeSummary[];
  flatLabel: string;
}) {
  const validBikes = bikes.filter(
    (b) => b.overallSpeedMph !== null || b.flatSpeedMph !== null || b.climbSpeedMph !== null
  );
  if (validBikes.length === 0) {
    return <EmptyChartBox message="No bike speed trend records available to chart." height={220} />;
  }

  const maxSpeed = Math.max(
    18,
    ...validBikes.flatMap((b) => [b.overallSpeedMph ?? 0, b.flatSpeedMph ?? 0, b.climbSpeedMph ?? 0])
  );
  const scaleMax = Math.ceil(maxSpeed / 2) * 2;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#46505C]">
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-2.5 bg-[#14191F]" />
          <span>Overall speed</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-2.5 bg-[#1C4E78]" />
          <span>{flatLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3 h-2.5 bg-[#9A4A2E]" />
          <span>Climbing (4%+)</span>
        </div>
      </div>

      <div className="space-y-4">
        {validBikes.map((bike) => {
          const rows = [
            { label: 'Overall', val: bike.overallSpeedMph, color: '#14191F' },
            { label: 'Flat', val: bike.flatSpeedMph, color: '#1C4E78' },
            { label: 'Climb', val: bike.climbSpeedMph, color: '#9A4A2E' },
          ];
          return (
            <div key={bike.bikeKey} className="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-2 md:gap-4 items-center pb-3 border-b border-[#ECEFF2] last:border-b-0 last:pb-0">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#14191F] truncate">{bike.bikeName}</div>
                <div className="text-xs text-[#66707C] font-num">
                  {bike.effortCount} efforts{bike.avgWatts ? ` · ${Math.round(bike.avgWatts)} W avg` : ''}
                </div>
              </div>
              <div className="space-y-1.5">
                {rows.map((row) => (
                  <div key={row.label} className="grid grid-cols-[44px_1fr_64px] gap-2 items-center">
                    <span className="text-[11px] text-[#66707C]">{row.label}</span>
                    <div className="h-3 bg-[#F0F2F4] relative">
                      {row.val !== null && (
                        <div
                          className="h-full transition-opacity duration-150"
                          style={{
                            width: `${Math.min(100, (row.val / scaleMax) * 100)}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      )}
                    </div>
                    <span className="font-num text-xs text-right text-[#14191F] font-medium">
                      {row.val !== null ? `${row.val.toFixed(1)} mph` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Compact Hardware Power-Meter Segment Sparkline
// ---------------------------------------------------------------------------
export function SegmentTrendMiniChart({ series }: { series: ActualPowerSegmentSeries }) {
  if (series.points.length < 2) {
    return (
      <div className="h-12 flex items-center text-xs text-[#66707C]">
        {series.points[0] ? `${Math.round(series.points[0].watts)} W (1 effort)` : 'No points'}
      </div>
    );
  }
  const width = 240;
  const height = 56;
  const pad = 6;
  const minT = series.points[0].timestamp;
  const maxT = Math.max(minT + 86_400_000, series.points[series.points.length - 1].timestamp);
  const vals = series.points.map((p) => p.watts);
  const minV = Math.min(...vals) * 0.94;
  const maxV = Math.max(...vals) * 1.06;

  const xOf = (t: number) => pad + ((t - minT) / (maxT - minT)) * (width - pad * 2);
  const yOf = (v: number) => pad + (height - pad * 2) - ((v - minV) / Math.max(1, maxV - minV)) * (height - pad * 2);

  const line = series.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.timestamp).toFixed(1)},${yOf(p.watts).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-14 block" aria-hidden="true">
      <path d={line} fill="none" stroke="#1C4E78" strokeWidth="1.6" />
      {series.points.map((p, i) => (
        <circle key={i} cx={xOf(p.timestamp)} cy={yOf(p.watts)} r="2.2" fill="#1C4E78" />
      ))}
    </svg>
  );
}
