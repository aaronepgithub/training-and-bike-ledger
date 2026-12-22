import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { DURATION_DEFS, formatShortDate } from '../lib/analytics';
import type { EndpointStatus, PowerProgressionModel } from '../lib/types';
import { MmpCurveChart, PowerHistoryChart, SegmentTrendMiniChart } from './Charts';

interface PowerViewProps {
  model: PowerProgressionModel;
  selectedBike: string;
  onChangeBike: (bike: string) => void;
  powerStatus: EndpointStatus;
  onSelectActivityId: (activityId: string) => void;
}

export function PowerView({
  model,
  selectedBike,
  onChangeBike,
  powerStatus,
  onSelectActivityId,
}: PowerViewProps) {
  const [unit, setUnit] = useState<'watts' | 'wkg'>('watts');
  const [durationKey, setDurationKey] = useState<string>('20min');

  const activeTrend = model.trendsByDuration[durationKey];
  const activeHistory = model.historyByDuration[durationKey] ?? [];
  const activeDef = DURATION_DEFS.find((d) => d.key === durationKey) ?? DURATION_DEFS[3];

  const isLoading = powerStatus.state === 'loading' && model.cohorts.every((c) => c.allTime === null);

  const fmtVal = (w: number | null) => {
    if (w === null) return '—';
    return unit === 'wkg' ? `${(w / model.weightKg).toFixed(2)} W/kg` : `${Math.round(w)} W`;
  };

  return (
    <div className="space-y-8">
      {/* Header & Global Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#DDE1E6]">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191F] leading-tight">
            Cycling Power Progression
          </h1>
          <p className="mt-1.5 text-sm text-[#46505C] max-w-[70ch]">
            Peak power evolution across effort durations from 5-second sprints to 1-hour efforts, plus road terrain buckets and hardware power-meter segments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter power data by bike"
            value={selectedBike}
            onChange={(e) => onChangeBike(e.target.value)}
            className="border border-[#C6CDD5] bg-white px-3 py-2 text-xs text-[#14191F] focus:outline-none focus:border-[#1C4E78]"
          >
            <option value="all">All bikes</option>
            {model.bikes.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-[#F0F2F4] p-0.5">
            {(['watts', 'wkg'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  unit === u
                    ? 'bg-white text-[#14191F] border border-[#DDE1E6]'
                    : 'text-[#46505C] hover:text-[#14191F]'
                }`}
              >
                {u === 'watts' ? 'Watts' : 'W/kg'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="bg-white border border-[#DDE1E6] p-8 flex items-center gap-3 text-sm text-[#46505C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1C4E78]" />
          <span>Loading power profile and trend datasets…</span>
        </div>
      )}

      {powerStatus.state === 'error' && (
        <div className="bg-white border border-[#D8B4B4] px-5 py-4 text-sm text-[#962E2E]">
          Power profile endpoint error: {powerStatus.message || 'Unable to load /api/v1/power-profile.'}
        </div>
      )}

      {/* Duration Cohort Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border border-[#DDE1E6] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DDE1E6]">
        {model.cohorts.map((c) => {
          const isSelected = c.durationKey === durationKey;
          return (
            <button
              key={c.durationKey}
              type="button"
              onClick={() => setDurationKey(c.durationKey)}
              className={`text-left p-4 transition-colors ${
                isSelected ? 'bg-[#F0F4F8]' : 'bg-white hover:bg-[#FAFBFB]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[#66707C]">
                <span className="font-medium text-[#14191F]">{c.label}</span>
                {c.deltaPct90 !== null && (
                  <span className={`font-num ${c.deltaPct90 >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}`}>
                    {c.deltaPct90 >= 0 ? '+' : ''}
                    {c.deltaPct90.toFixed(1)}%
                  </span>
                )}
              </div>
              <div className="mt-2 font-num text-2xl font-semibold text-[#14191F]">
                {c.last90 !== null ? fmtVal(c.last90).replace(' W/kg', '').replace(' W', '') : fmtVal(c.allTime).replace(' W/kg', '').replace(' W', '')}
                <span className="text-xs font-normal text-[#66707C] ml-1">
                  {unit === 'wkg' ? 'W/kg' : 'W'}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] text-[#66707C] font-num">
                {c.last90 !== null ? '90d best' : 'All-time'} · Peak {fmtVal(c.allTime)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Charts 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#DDE1E6] p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#14191F]">Power Duration Curve (MMP)</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Log-scale effort comparison across 90d, prior 90d, 12m, and all-time ({model.weightKg.toFixed(1)} kg rider weight)
            </p>
          </div>
          <MmpCurveChart cohorts={model.cohorts} unit={unit} />
          {model.hasMmpFallback && (
            <p className="mt-3 text-[11px] text-[#66707C]">
              Note: Missing duration rows were supplemented from the API’s mmp_curve_data summary.
            </p>
          )}
        </section>

        <section className="bg-white border border-[#DDE1E6] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#14191F]">{activeDef.label} Power Over Time</h2>
              <p className="text-xs text-[#66707C] mt-0.5 font-num">
                {activeTrend?.count ?? 0} efforts
                {activeTrend?.slopeWPerMonth !== null && activeTrend?.slopeWPerMonth !== undefined && (
                  <>
                    {' '}· Trend{' '}
                    <span className={activeTrend.slopeWPerMonth >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}>
                      {activeTrend.slopeWPerMonth >= 0 ? '+' : ''}
                      {activeTrend.slopeWPerMonth.toFixed(1)} W/mo
                    </span>
                  </>
                )}
                {activeTrend?.bestDateKey && ` · Best ${formatShortDate(activeTrend.bestDateKey)}`}
              </p>
            </div>
          </div>

          <PowerHistoryChart
            points={activeHistory}
            envelope={activeTrend?.envelope ?? []}
            unit={unit}
            weightKg={model.weightKg}
            onSelectActivity={onSelectActivityId}
          />
        </section>
      </div>

      {/* Road Effort Length × Gradient Matrix */}
      <section className="bg-white border border-[#DDE1E6]">
        <div className="px-5 py-4 border-b border-[#DDE1E6]">
          <h2 className="text-base font-semibold text-[#14191F]">Road Effort Power by Length &amp; Gradient</h2>
          <p className="text-xs text-[#66707C] mt-0.5">
            Aggregated from /api/v1/power-trends-by-gear and /api/v1/power-trends ({selectedBike === 'all' ? 'all bikes' : selectedBike})
          </p>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-sm border-collapse min-w-[620px]">
            <thead>
              <tr className="border-b border-[#DDE1E6] bg-[#FAFBFB] text-xs font-medium text-[#66707C]">
                <th className="text-left px-5 py-2.5">Effort Length</th>
                <th className="text-right px-4 py-2.5">Flat (&lt;1%)</th>
                <th className="text-right px-4 py-2.5">Low (1–4%)</th>
                <th className="text-right px-4 py-2.5">Medium (4–8%)</th>
                <th className="text-right px-5 py-2.5">Steep (8%+)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF2]">
              {(['short', 'medium', 'long'] as const).map((dist) => {
                const label =
                  dist === 'short' ? 'Short (0–3 km)' : dist === 'medium' ? 'Medium (3–8 km)' : 'Long (8+ km)';
                return (
                  <tr key={dist}>
                    <td className="px-5 py-3 text-xs font-medium text-[#14191F]">{label}</td>
                    {(['flat', 'low', 'medium', 'steep'] as const).map((grade) => {
                      const cell = model.terrainMatrix.find(
                        (c) => c.distanceBucket === dist && c.gradeBucket === grade
                      );
                      return (
                        <td
                          key={grade}
                          className={`py-3 text-right font-num text-xs ${grade === 'steep' ? 'px-5' : 'px-4'}`}
                        >
                          {cell && cell.avgWatts !== null ? (
                            <div>
                              <div className="text-[#14191F] font-semibold">
                                {fmtVal(cell.avgWatts)}
                              </div>
                              <div className="text-[11px] text-[#66707C]">
                                {cell.count} eff
                                {cell.slopeWPerMonth !== null && (
                                  <span className={cell.slopeWPerMonth >= 0 ? ' text-[#1B5E47]' : ' text-[#9A4A2E]'}>
                                    {' '}· {cell.slopeWPerMonth >= 0 ? '+' : ''}
                                    {cell.slopeWPerMonth.toFixed(1)}/mo
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[#9BA6B2]">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hardware Power-Meter Segments */}
      <section>
        <div className="mb-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#14191F]">Actual Power-Meter Segments</h2>
          <span className="text-xs text-[#66707C]">
            Hardware meter efforts only (device_watts = 1) from /api/v1/actual-power-trends
          </span>
        </div>

        {model.actualSegments.length === 0 ? (
          <div className="bg-white border border-[#DDE1E6] p-6 text-sm text-[#66707C]">
            No hardware power-meter segment series returned for this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-[#DDE1E6] gap-px bg-[#DDE1E6]">
            {model.actualSegments.map((seg) => (
              <div key={`${seg.segmentName}-${seg.bikeName}`} className="bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#14191F] truncate">{seg.segmentName}</div>
                    <div className="text-[11px] text-[#66707C] mt-0.5 truncate">
                      {seg.bikeName} · {seg.distanceLabel} · {seg.gradeLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-num text-sm font-semibold text-[#14191F]">
                      {seg.latestWatts !== null ? `${Math.round(seg.latestWatts)} W` : '—'}
                    </div>
                    {seg.slopeWPerMonth !== null && (
                      <div className={`font-num text-[11px] ${seg.slopeWPerMonth >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}`}>
                        {seg.slopeWPerMonth >= 0 ? '+' : ''}
                        {seg.slopeWPerMonth.toFixed(1)} W/mo
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3">
                  <SegmentTrendMiniChart series={seg} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
