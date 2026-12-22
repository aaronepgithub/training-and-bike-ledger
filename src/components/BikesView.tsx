import React, { useMemo, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { buildHeadToHeadRows, formatDuration } from '../lib/analytics';
import type { BikeComparisonModel, EndpointStatus } from '../lib/types';
import { BikeSpeedBarChart } from './Charts';

interface BikesViewProps {
  model: BikeComparisonModel;
  flatDefinition: 'strict' | 'rolling';
  onChangeFlatDefinition: (val: 'strict' | 'rolling') => void;
  distanceFilter: 'all' | 'short' | 'medium' | 'long';
  onChangeDistanceFilter: (val: 'all' | 'short' | 'medium' | 'long') => void;
  speedStatus: EndpointStatus;
  backendCompStatus: EndpointStatus;
  refreshingBackend: boolean;
  onRefreshBackendComparison: () => void;
}

export function BikesView({
  model,
  flatDefinition,
  onChangeFlatDefinition,
  distanceFilter,
  onChangeDistanceFilter,
  speedStatus,
  backendCompStatus,
  refreshingBackend,
  onRefreshBackendComparison,
}: BikesViewProps) {
  const [excludeTrainer, setExcludeTrainer] = useState(true);
  const [bikeA, setBikeA] = useState<string>('');
  const [bikeB, setBikeB] = useState<string>('');
  const [showRawJson, setShowRawJson] = useState(false);

  const visibleBikes = useMemo(
    () => (excludeTrainer ? model.bikes.filter((b) => !b.isTrainer) : model.bikes),
    [model.bikes, excludeTrainer]
  );

  const effectiveBikeA = bikeA && model.allBikeNames.includes(bikeA) ? bikeA : visibleBikes[0]?.bikeName ?? '';
  const effectiveBikeB =
    bikeB && model.allBikeNames.includes(bikeB) && bikeB !== effectiveBikeA
      ? bikeB
      : visibleBikes.find((b) => b.bikeName !== effectiveBikeA)?.bikeName ?? '';

  const h2h = useMemo(() => {
    if (!effectiveBikeA || !effectiveBikeB) return null;
    return buildHeadToHeadRows(model, effectiveBikeA, effectiveBikeB);
  }, [model, effectiveBikeA, effectiveBikeB]);

  const fastestOverall = visibleBikes.find((b) => b.overallSpeedMph !== null) ?? null;
  const fastestFlat = [...visibleBikes]
    .filter((b) => b.flatSpeedMph !== null)
    .sort((a, b) => (b.flatSpeedMph ?? 0) - (a.flatSpeedMph ?? 0))[0] ?? null;
  const fastestClimb = [...visibleBikes]
    .filter((b) => b.climbSpeedMph !== null)
    .sort((a, b) => (b.climbSpeedMph ?? 0) - (a.climbSpeedMph ?? 0))[0] ?? null;

  const flatLabel = flatDefinition === 'strict' ? 'Flat roads (<1%)' : 'Flat & rolling (<4%)';
  const isLoading = speedStatus.state === 'loading' && model.bikes.length === 0;

  return (
    <div className="space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#DDE1E6]">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191F] leading-tight">
            Bike Speed &amp; Terrain Comparison
          </h1>
          <p className="mt-1.5 text-sm text-[#46505C] max-w-[70ch]">
            Side-by-side comparison of every bicycle across overall speed, flat roads, climbing grades, power efficiency, and head-to-head shared segments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center bg-[#F0F2F4] p-0.5">
            {(['strict', 'rolling'] as const).map((def) => (
              <button
                key={def}
                type="button"
                onClick={() => onChangeFlatDefinition(def)}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  flatDefinition === def
                    ? 'bg-white text-[#14191F] border border-[#DDE1E6]'
                    : 'text-[#46505C] hover:text-[#14191F]'
                }`}
              >
                {def === 'strict' ? 'Flat <1%' : 'Flat <4%'}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by segment distance"
            value={distanceFilter}
            onChange={(e) => onChangeDistanceFilter(e.target.value as 'all' | 'short' | 'medium' | 'long')}
            className="border border-[#C6CDD5] bg-white px-3 py-1.5 text-xs text-[#14191F] focus:outline-none focus:border-[#1C4E78]"
          >
            <option value="all">All distances</option>
            <option value="short">Short (0–3 km)</option>
            <option value="medium">Medium (3–8 km)</option>
            <option value="long">Long (8+ km)</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#46505C] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={excludeTrainer}
              onChange={(e) => setExcludeTrainer(e.target.checked)}
              className="accent-[#1C4E78]"
            />
            Hide trainer bikes
          </label>
        </div>
      </div>

      {isLoading && (
        <div className="bg-white border border-[#DDE1E6] p-8 flex items-center gap-3 text-sm text-[#46505C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1C4E78]" />
          <span>Loading bike speed trends and segment comparisons…</span>
        </div>
      )}

      {speedStatus.state === 'error' && (
        <div className="bg-white border border-[#D8B4B4] px-5 py-4 text-sm text-[#962E2E]">
          Speed trends endpoint error: {speedStatus.message || 'Unable to load /api/v1/speed-trends.'}
        </div>
      )}

      {/* Fastest Leader Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#DDE1E6] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DDE1E6]">
        <div className="p-5">
          <div className="text-xs text-[#66707C]">Fastest Overall</div>
          <div className="mt-1.5 text-lg font-semibold text-[#14191F] truncate">
            {fastestOverall?.bikeName ?? '—'}
          </div>
          <div className="mt-1 font-num text-sm text-[#46505C]">
            {fastestOverall?.overallSpeedMph ? `${fastestOverall.overallSpeedMph.toFixed(1)} mph avg` : 'No data'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#66707C]">Fastest on {flatLabel}</div>
          <div className="mt-1.5 text-lg font-semibold text-[#1C4E78] truncate">
            {fastestFlat?.bikeName ?? '—'}
          </div>
          <div className="mt-1 font-num text-sm text-[#46505C]">
            {fastestFlat?.flatSpeedMph ? `${fastestFlat.flatSpeedMph.toFixed(1)} mph avg` : 'No data'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[#66707C]">Fastest Climbing (4%+)</div>
          <div className="mt-1.5 text-lg font-semibold text-[#9A4A2E] truncate">
            {fastestClimb?.bikeName ?? '—'}
          </div>
          <div className="mt-1 font-num text-sm text-[#46505C]">
            {fastestClimb?.climbSpeedMph ? `${fastestClimb.climbSpeedMph.toFixed(1)} mph avg` : 'No data'}
          </div>
        </div>
      </div>

      {/* Horizontal Grouped Speed Bar Chart */}
      <section className="bg-white border border-[#DDE1E6] p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-[#14191F]">Overall vs Flat vs Climbing Speed</h2>
          <p className="text-xs text-[#66707C] mt-0.5">
            Effort-weighted average speeds across matching road gradient buckets
          </p>
        </div>
        <BikeSpeedBarChart bikes={visibleBikes} flatLabel={flatLabel} />
      </section>

      {/* Detailed Comparison Matrix Table */}
      <section className="bg-white border border-[#DDE1E6]">
        <div className="px-5 py-4 border-b border-[#DDE1E6]">
          <h2 className="text-base font-semibold text-[#14191F]">Detailed Bike Metrics Matrix</h2>
          <p className="text-xs text-[#66707C] mt-0.5">
            Speed, power, aero/climbing efficiency (mph per 100 W), and mileage context from bicycle-usage &amp; chain-usage
          </p>
        </div>
        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-sm border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#DDE1E6] bg-[#FAFBFB] text-xs font-medium text-[#66707C]">
                <th className="text-left px-5 py-2.5">Bike</th>
                <th className="text-right px-3 py-2.5">Overall</th>
                <th className="text-right px-3 py-2.5">Flat</th>
                <th className="text-right px-3 py-2.5">Climb (4–8%)</th>
                <th className="text-right px-3 py-2.5">Steep (8%+)</th>
                <th className="text-right px-3 py-2.5">Avg W</th>
                <th className="text-right px-3 py-2.5">mph / 100W</th>
                <th className="text-right px-3 py-2.5">Trend / mo</th>
                <th className="text-right px-5 py-2.5">Mileage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF2]">
              {visibleBikes.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-sm text-[#66707C]">
                    No bicycles available to display.
                  </td>
                </tr>
              ) : (
                visibleBikes.map((b) => (
                  <tr key={b.bikeKey} className="hover:bg-[#FAFBFB]">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-[#14191F] text-sm">{b.bikeName}</div>
                      <div className="text-[11px] text-[#66707C] font-num">
                        {b.effortCount} efforts{b.isTrainer ? ' · Trainer' : ''}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs font-semibold text-[#14191F]">
                      {b.overallSpeedMph ? `${b.overallSpeedMph.toFixed(1)}` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs text-[#1C4E78] font-medium">
                      {b.flatSpeedMph ? `${b.flatSpeedMph.toFixed(1)}` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs text-[#9A4A2E]">
                      {b.moderateClimbMph ? `${b.moderateClimbMph.toFixed(1)}` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs text-[#9A4A2E]">
                      {b.steepClimbMph ? `${b.steepClimbMph.toFixed(1)}` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs text-[#14191F]">
                      {b.avgWatts ? `${Math.round(b.avgWatts)} W` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs text-[#46505C]">
                      {b.efficiencyMphPer100W ? b.efficiencyMphPer100W.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-num text-xs">
                      {b.overallSlopeMphPerMonth !== null ? (
                        <span className={b.overallSlopeMphPerMonth >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}>
                          {b.overallSlopeMphPerMonth >= 0 ? '+' : ''}
                          {b.overallSlopeMphPerMonth.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-[#9BA6B2]">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-num text-xs text-[#46505C]">
                      {b.totalMiles !== null ? `${Math.round(b.totalMiles).toLocaleString()} mi` : '—'}
                      {b.chainMiles !== null && (
                        <div className="text-[11px] text-[#66707C]">Chain {Math.round(b.chainMiles)} mi</div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Head-to-Head Shared Segment Comparison */}
      <section className="bg-white border border-[#DDE1E6]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 py-4 border-b border-[#DDE1E6]">
          <div>
            <h2 className="text-base font-semibold text-[#14191F]">Head-to-Head on Shared Road Segments</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Eliminates route bias by comparing two bicycles strictly on segments ridden by both
            </p>
          </div>
          {model.allBikeNames.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select first bike"
                value={effectiveBikeA}
                onChange={(e) => setBikeA(e.target.value)}
                className="border border-[#C6CDD5] bg-white px-2.5 py-1.5 text-xs text-[#14191F]"
              >
                {model.allBikeNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <span className="text-xs text-[#66707C]">vs</span>
              <select
                aria-label="Select second bike"
                value={effectiveBikeB}
                onChange={(e) => setBikeB(e.target.value)}
                className="border border-[#C6CDD5] bg-white px-2.5 py-1.5 text-xs text-[#14191F]"
              >
                {model.allBikeNames.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!h2h || h2h.rows.length === 0 ? (
          <div className="p-6 text-sm text-[#66707C]">
            {model.allBikeNames.length < 2
              ? 'At least two bikes with segment reports are needed for a head-to-head comparison.'
              : `No overlapping segments found between ${effectiveBikeA} and ${effectiveBikeB} in /api/v1/segment-report.`}
          </div>
        ) : (
          <>
            <div className="px-5 py-3 bg-[#FAFBFB] border-b border-[#ECEFF2] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#46505C] font-num">
              <span>
                <strong className="text-[#14191F]">{effectiveBikeA}</strong>: {h2h.winsA} wins
              </span>
              <span>
                <strong className="text-[#14191F]">{effectiveBikeB}</strong>: {h2h.winsB} wins
              </span>
              <span>Ties: {h2h.ties}</span>
              {h2h.avgDeltaMph !== null && (
                <span>
                  Avg delta:{' '}
                  <strong className={h2h.avgDeltaMph >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}>
                    {h2h.avgDeltaMph >= 0 ? '+' : ''}
                    {h2h.avgDeltaMph.toFixed(2)} mph
                  </strong>
                </span>
              )}
            </div>

            <div className="overflow-x-auto ledger-scroll">
              <table className="w-full text-sm border-collapse min-w-[740px]">
                <thead>
                  <tr className="border-b border-[#DDE1E6] text-xs font-medium text-[#66707C]">
                    <th className="text-left px-5 py-2.5">Segment</th>
                    <th className="text-left px-3 py-2.5">Terrain</th>
                    <th className="text-right px-3 py-2.5">{effectiveBikeA}</th>
                    <th className="text-right px-3 py-2.5">{effectiveBikeB}</th>
                    <th className="text-right px-3 py-2.5">Delta (A−B)</th>
                    <th className="text-right px-3 py-2.5">Best Time</th>
                    <th className="text-right px-5 py-2.5">Avg Watts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFF2]">
                  {h2h.rows.slice(0, 25).map((r) => (
                    <tr key={r.segmentName} className="hover:bg-[#FAFBFB]">
                      <td className="px-5 py-2.5 text-sm font-medium text-[#14191F] max-w-[260px] truncate">
                        {r.segmentName}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#66707C] capitalize">
                        {r.terrain}{r.gradePct !== null ? ` (${r.gradePct.toFixed(1)}%)` : ''}
                      </td>
                      <td className="px-3 py-2.5 text-right font-num text-xs text-[#14191F]">
                        {r.bikeASpeedMph.toFixed(1)} mph
                      </td>
                      <td className="px-3 py-2.5 text-right font-num text-xs text-[#14191F]">
                        {r.bikeBSpeedMph.toFixed(1)} mph
                      </td>
                      <td className={`px-3 py-2.5 text-right font-num text-xs font-semibold ${r.speedDeltaMph >= 0 ? 'text-[#1B5E47]' : 'text-[#9A4A2E]'}`}>
                        {r.speedDeltaMph >= 0 ? '+' : ''}
                        {r.speedDeltaMph.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-num text-xs text-[#46505C]">
                        {r.bikeABestTimeS ? formatDuration(r.bikeABestTimeS) : '—'} / {r.bikeBBestTimeS ? formatDuration(r.bikeBBestTimeS) : '—'}
                      </td>
                      <td className="px-5 py-2.5 text-right font-num text-xs text-[#46505C]">
                        {r.bikeAWatts ? `${Math.round(r.bikeAWatts)}` : '—'} / {r.bikeBWatts ? `${Math.round(r.bikeBWatts)}` : '—'} W
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Adaptive Backend /api/v1/bike-comparison Dataset */}
      <section className="bg-white border border-[#DDE1E6]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#DDE1E6]">
          <div>
            <h2 className="text-base font-semibold text-[#14191F]">Backend Bike Comparison Dataset</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Adaptive table rendered directly from /api/v1/bike-comparison
            </p>
          </div>
          <div className="flex items-center gap-2">
            {model.backendComparison.raw && (
              <button
                type="button"
                onClick={() => setShowRawJson((prev) => !prev)}
                className="px-3 py-1.5 text-xs font-medium border border-[#C6CDD5] text-[#14191F] bg-white hover:bg-[#F0F2F4]"
              >
                {showRawJson ? 'Show Table' : 'Raw JSON'}
              </button>
            )}
            <button
              type="button"
              onClick={onRefreshBackendComparison}
              disabled={refreshingBackend}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#C6CDD5] text-[#14191F] bg-white hover:bg-[#F0F2F4] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingBackend ? 'animate-spin' : ''}`} />
              Recompute
            </button>
          </div>
        </div>

        {backendCompStatus.state === 'error' ? (
          <div className="p-5 text-sm text-[#962E2E]">
            {backendCompStatus.message || 'Unable to load /api/v1/bike-comparison.'}
          </div>
        ) : showRawJson && model.backendComparison.raw ? (
          <pre className="p-5 text-xs font-num overflow-x-auto max-h-[380px] bg-[#FAFBFB] text-[#14191F] ledger-scroll">
            {JSON.stringify(model.backendComparison.raw, null, 2)}
          </pre>
        ) : model.backendComparison.rows.length > 0 ? (
          <div className="overflow-x-auto ledger-scroll">
            <table className="w-full text-sm border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#DDE1E6] bg-[#FAFBFB] text-xs font-medium text-[#66707C]">
                  {model.backendComparison.columns.map((col) => (
                    <th key={col} className="text-left px-4 py-2.5 capitalize whitespace-nowrap">
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF2]">
                {model.backendComparison.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#FAFBFB]">
                    {model.backendComparison.columns.map((col) => {
                      const val = row[col];
                      return (
                        <td key={col} className="px-4 py-2.5 text-xs font-num text-[#14191F] whitespace-nowrap">
                          {val === null || val === undefined
                            ? '—'
                            : typeof val === 'number'
                              ? Number.isInteger(val)
                                ? val
                                : val.toFixed(2)
                              : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : model.backendComparison.summaryPairs.length > 0 ? (
          <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {model.backendComparison.summaryPairs.map((pair) => (
              <div key={pair.label}>
                <div className="text-[#66707C] capitalize">{pair.label}</div>
                <div className="mt-1 font-num font-semibold text-[#14191F]">{pair.value}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-sm text-[#66707C]">
            No records returned from /api/v1/bike-comparison yet.
          </div>
        )}
      </section>
    </div>
  );
}
