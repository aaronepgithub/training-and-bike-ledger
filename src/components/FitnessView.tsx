import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import {
  formatDuration,
  formatNum,
  formatPacePerMile,
  formatShortDate,
} from '../lib/analytics';
import type {
  ClassifiedActivity,
  EndpointStatus,
  FitnessModel,
  PredictedMetric,
  ThresholdOverrides,
} from '../lib/types';
import { FitnessTimelineChart } from './Charts';

interface FitnessViewProps {
  fitness: FitnessModel;
  predictions: PredictedMetric[];
  overrides: ThresholdOverrides;
  onChangeOverrides: (next: ThresholdOverrides) => void;
  activitiesStatus: EndpointStatus;
  hasMoreOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onSelectActivity: (activity: ClassifiedActivity) => void;
  onOpenSettings: () => void;
  onReloadAll: () => void;
}

const RANGE_OPTIONS = [
  { key: 90, label: '90d' },
  { key: 180, label: '180d' },
  { key: 365, label: '1y' },
  { key: 0, label: 'All' },
] as const;

export function FitnessView({
  fitness,
  predictions,
  overrides,
  onChangeOverrides,
  activitiesStatus,
  hasMoreOlder,
  loadingOlder,
  onLoadOlder,
  onSelectActivity,
  onOpenSettings,
  onReloadAll,
}: FitnessViewProps) {
  const [sportView, setSportView] = useState<'combined' | 'cycling' | 'running'>('combined');
  const [rangeDays, setRangeDays] = useState<number>(180);
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'cycling' | 'running'>('all');
  const [showThresholds, setShowThresholds] = useState(false);

  const slicedSeries = useMemo(() => {
    if (rangeDays === 0) return fitness.dailySeries;
    return fitness.dailySeries.slice(-rangeDays);
  }, [fitness.dailySeries, rangeDays]);

  const filteredActivities = useMemo(() => {
    const base =
      ledgerFilter === 'all'
        ? fitness.activities
        : fitness.activities.filter((a) => a.sport === ledgerFilter);
    return base.slice(0, 40);
  }, [fitness.activities, ledgerFilter]);

  const latest = fitness.latest;
  const ctlShown =
    latest === null
      ? null
      : sportView === 'cycling'
        ? latest.ctlCycling
        : sportView === 'running'
          ? latest.ctlRunning
          : latest.ctlCombined;
  const atlShown =
    latest === null
      ? null
      : sportView === 'cycling'
        ? latest.atlCycling
        : sportView === 'running'
          ? latest.atlRunning
          : latest.atlCombined;
  const tsbShown =
    latest === null
      ? null
      : sportView === 'cycling'
        ? latest.tsbCycling
        : sportView === 'running'
          ? latest.tsbRunning
          : latest.tsbCombined;

  const isLoading = activitiesStatus.state === 'loading' && fitness.activities.length === 0;
  const isError = activitiesStatus.state === 'error' && fitness.activities.length === 0;

  const toneText =
    fitness.readiness.tone === 'ready'
      ? 'text-[#1B5E47]'
      : fitness.readiness.tone === 'caution'
        ? 'text-[#8A5812]'
        : fitness.readiness.tone === 'alert'
          ? 'text-[#962E2E]'
          : 'text-[#14191F]';

  const fmtDelta = (val: number | null) => {
    if (val === null) return '—';
    return `${val >= 0 ? '+' : ''}${val.toFixed(1)}`;
  };

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#DDE1E6]">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191F] leading-tight">
            Fitness Level &amp; Today’s Prediction
          </h1>
          <p className="mt-1.5 text-sm text-[#46505C] max-w-[70ch]">
            Combined cycling and running training load modeled via 42-day Chronic Training Load (CTL), 7-day Fatigue (ATL), and Form (TSB) carried through {fitness.todayDateKey}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowThresholds((prev) => !prev)}
          className="inline-flex items-center gap-1.5 self-start md:self-auto px-3 py-2 text-xs font-medium text-[#14191F] bg-white border border-[#C6CDD5] hover:bg-[#F0F2F4] transition-colors whitespace-nowrap shrink-0"
        >
          <span>Thresholds</span>
          {showThresholds ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Collapsible Threshold Override Panel */}
      {showThresholds && (
        <div className="bg-white border border-[#DDE1E6] p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#14191F]">Model Calibration Thresholds</h2>
              <p className="text-xs text-[#66707C] mt-0.5">
                Leave blank to use auto-calibrated values derived from your power profile and activity history.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeOverrides({ eFtpWatts: null, lthrBpm: null, runThresholdMps: null, weightKg: null })
              }
              className="text-xs text-[#1C4E78] hover:underline self-start sm:self-auto whitespace-nowrap"
            >
              Reset to auto
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-[#46505C]">
                eFTP (W) <span className="text-[#66707C]">· Auto {fitness.thresholds.eFtpWatts}</span>
              </span>
              <input
                type="number"
                min={80}
                max={600}
                placeholder={String(fitness.thresholds.eFtpWatts)}
                value={overrides.eFtpWatts ?? ''}
                onChange={(e) =>
                  onChangeOverrides({
                    ...overrides,
                    eFtpWatts: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1.5 w-full border border-[#C6CDD5] bg-white px-3 py-2 text-sm font-num focus:outline-none focus:border-[#1C4E78]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#46505C]">
                LTHR (bpm) <span className="text-[#66707C]">· Auto {fitness.thresholds.lthrBpm}</span>
              </span>
              <input
                type="number"
                min={110}
                max={210}
                placeholder={String(fitness.thresholds.lthrBpm)}
                value={overrides.lthrBpm ?? ''}
                onChange={(e) =>
                  onChangeOverrides({
                    ...overrides,
                    lthrBpm: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1.5 w-full border border-[#C6CDD5] bg-white px-3 py-2 text-sm font-num focus:outline-none focus:border-[#1C4E78]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#46505C]">
                Run Threshold (m/s){' '}
                <span className="text-[#66707C]">
                  · {fitness.thresholds.runThresholdMps > 0 ? formatPacePerMile(fitness.thresholds.runThresholdMps) : 'None'}
                </span>
              </span>
              <input
                type="number"
                step={0.05}
                min={1.8}
                max={6.5}
                placeholder={fitness.thresholds.runThresholdMps > 0 ? fitness.thresholds.runThresholdMps.toFixed(2) : '3.40'}
                value={overrides.runThresholdMps ?? ''}
                onChange={(e) =>
                  onChangeOverrides({
                    ...overrides,
                    runThresholdMps: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1.5 w-full border border-[#C6CDD5] bg-white px-3 py-2 text-sm font-num focus:outline-none focus:border-[#1C4E78]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#46505C]">
                Rider Weight (kg) <span className="text-[#66707C]">· Auto {fitness.thresholds.weightKg.toFixed(1)}</span>
              </span>
              <input
                type="number"
                step={0.5}
                min={35}
                max={180}
                placeholder={fitness.thresholds.weightKg.toFixed(1)}
                value={overrides.weightKg ?? ''}
                onChange={(e) =>
                  onChangeOverrides({
                    ...overrides,
                    weightKg: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="mt-1.5 w-full border border-[#C6CDD5] bg-white px-3 py-2 text-sm font-num focus:outline-none focus:border-[#1C4E78]"
              />
            </label>
          </div>
        </div>
      )}

      {/* Connection error or loading banner */}
      {isError && (
        <div className="bg-white border border-[#D8B4B4] p-6">
          <div className="text-base font-semibold text-[#962E2E]">Could not load activities from backend API</div>
          <p className="mt-1 text-sm text-[#46505C] max-w-[70ch]">
            {activitiesStatus.message || 'Check that your fitness backend API is online and reachable from this environment.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onReloadAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#14191F] hover:bg-[#2A333D] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-4 py-2 text-xs font-medium text-[#14191F] bg-white border border-[#C6CDD5] hover:bg-[#F0F2F4] transition-colors"
            >
              Open Data Source Settings
            </button>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="bg-white border border-[#DDE1E6] p-8 flex items-center gap-3 text-sm text-[#46505C]">
          <Loader2 className="w-4 h-4 animate-spin text-[#1C4E78]" />
          <span>Fetching activity history from your backend fitness API…</span>
        </div>
      )}

      {/* Answer-first Summary KPI Row */}
      {!isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#DDE1E6] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#DDE1E6]">
          <div className="p-5">
            <div className="text-xs text-[#66707C]">
              Current Fitness (CTL · 42d)
            </div>
            <div className="mt-2 font-num text-3xl font-semibold text-[#14191F]">
              {ctlShown !== null ? ctlShown.toFixed(1) : '—'}
            </div>
            <div className="mt-2 text-xs text-[#46505C] font-num">
              7d {fmtDelta(fitness.deltas.ctl7d)} · 28d {fmtDelta(fitness.deltas.ctl28d)} · 90d {fmtDelta(fitness.deltas.ctl90d)}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#66707C]">
              Short-Term Fatigue (ATL · 7d)
            </div>
            <div className="mt-2 font-num text-3xl font-semibold text-[#14191F]">
              {atlShown !== null ? atlShown.toFixed(1) : '—'}
            </div>
            <div className="mt-2 text-xs text-[#46505C]">
              Acute load from the past week of sessions
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#66707C]">
              Form &amp; Readiness (TSB)
            </div>
            <div className={`mt-2 font-num text-3xl font-semibold ${toneText}`}>
              {tsbShown !== null ? `${tsbShown >= 0 ? '+' : ''}${tsbShown.toFixed(1)}` : '—'}
            </div>
            <div className={`mt-2 text-xs font-medium ${toneText}`}>
              {fitness.readiness.label}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#66707C]">
              30-Day Sport Split
            </div>
            <div className="mt-2 font-num text-lg font-semibold text-[#14191F] leading-snug">
              <span className="text-[#1C4E78]">{fitness.volume30d.cyclingHours.toFixed(1)}h bike</span>
              <span className="text-[#C6CDD5] mx-1.5">/</span>
              <span className="text-[#9A4A2E]">{fitness.volume30d.runningHours.toFixed(1)}h run</span>
            </div>
            <div className="mt-2 text-xs text-[#46505C] font-num">
              {fitness.volume30d.cyclingMiles.toFixed(0)} mi cycling · {fitness.volume30d.runningMiles.toFixed(0)} mi running
            </div>
          </div>
        </div>
      )}

      {/* Sport classification honesty banner */}
      {fitness.counts.total > 0 && (
        <div className="text-xs text-[#46505C] flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[#DDE1E6] pb-3">
          <span className="font-semibold text-[#14191F]">Sport breakdown:</span>
          <span className="font-num">{fitness.counts.cycling} cycling</span>
          <span aria-hidden="true">·</span>
          <span className="font-num">{fitness.counts.running} running</span>
          {fitness.counts.other > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-num">{fitness.counts.other} other</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {fitness.counts.hasExplicitType
              ? 'Using explicit sport type fields returned by API.'
              : 'API activities lacked explicit sport type fields — inferred from bike/shoe gear, titles, power, and speed.'}
          </span>
          {fitness.counts.running === 0 && (
            <span className="text-[#8A5812] font-medium">
              No running activities found in loaded records; running fitness and pace predictions are omitted rather than estimated.
            </span>
          )}
        </div>
      )}

      {/* Timeline Chart Panel */}
      <section className="bg-white border border-[#DDE1E6] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-[#14191F]">Fitness Trend Over Time</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Solid line: 42-day CTL · Dashed line: 7-day ATL · Bars: Daily training load (cycling blue, running rust)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {/* Sport filter */}
            <div className="flex items-center bg-[#F0F2F4] p-0.5">
              {(['combined', 'cycling', 'running'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSportView(key)}
                  className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                    sportView === key
                      ? 'bg-white text-[#14191F] border border-[#DDE1E6]'
                      : 'text-[#46505C] hover:text-[#14191F]'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>

            {/* Range filter */}
            <div className="flex items-center bg-[#F0F2F4] p-0.5">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRangeDays(opt.key)}
                  className={`px-2.5 py-1.5 text-xs font-num transition-colors whitespace-nowrap ${
                    rangeDays === opt.key
                      ? 'bg-white text-[#14191F] border border-[#DDE1E6] font-medium'
                      : 'text-[#46505C] hover:text-[#14191F]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <FitnessTimelineChart series={slicedSeries} sport={sportView} />
      </section>

      {/* Today's Performance Predictions */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-3">
          <h2 className="text-lg font-semibold text-[#14191F]">Performance Prediction for Today</h2>
          <span className="text-xs text-[#66707C]">{fitness.readiness.description}</span>
        </div>

        {predictions.length === 0 ? (
          <div className="bg-white border border-[#DDE1E6] p-6 text-sm text-[#66707C]">
            Load activity and power/speed trend data to calculate today’s expected performance ranges.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border border-[#DDE1E6] bg-white divide-y md:divide-y-0 md:gap-px md:bg-[#DDE1E6]">
            {predictions.map((pred) => (
              <div key={pred.label} className="bg-white p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#46505C]">{pred.label}</span>
                  <span className="text-[11px] uppercase tracking-wide text-[#66707C]">
                    {pred.sport}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-num text-3xl font-semibold text-[#14191F]">{pred.value}</span>
                  <span className="font-num text-sm text-[#66707C]">{pred.unit}</span>
                </div>
                <div className="mt-2.5 space-y-1 text-xs text-[#46505C]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#66707C]">Expected range</span>
                    <span className="font-num text-[#14191F]">{pred.range}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#66707C]">Baseline</span>
                    <span className="font-num text-[#14191F]">{pred.baseline}</span>
                  </div>
                  <div className="pt-1 text-[11px] text-[#66707C]">{pred.basis}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Activities Ledger */}
      <section className="bg-white border border-[#DDE1E6]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#DDE1E6]">
          <div>
            <h2 className="text-base font-semibold text-[#14191F]">Recent Activity Ledger</h2>
            <p className="text-xs text-[#66707C] mt-0.5">
              Showing {filteredActivities.length} of {fitness.counts.total} loaded activities · Click any row to inspect full details
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-[#F0F2F4] p-0.5">
              {(['all', 'cycling', 'running'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setLedgerFilter(k)}
                  className={`px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap ${
                    ledgerFilter === k
                      ? 'bg-white text-[#14191F] border border-[#DDE1E6]'
                      : 'text-[#46505C] hover:text-[#14191F]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            {hasMoreOlder && (
              <button
                type="button"
                onClick={onLoadOlder}
                disabled={loadingOlder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#C6CDD5] text-[#14191F] bg-white hover:bg-[#F0F2F4] disabled:opacity-60 whitespace-nowrap"
              >
                {loadingOlder && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>Load Older</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto ledger-scroll">
          <table className="w-full text-sm border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-[#DDE1E6] bg-[#FAFBFB] text-xs font-medium text-[#66707C]">
                <th className="text-left px-5 py-2.5">Date</th>
                <th className="text-left px-3 py-2.5">Activity</th>
                <th className="text-left px-3 py-2.5">Sport</th>
                <th className="text-right px-3 py-2.5">Distance</th>
                <th className="text-right px-3 py-2.5">Time</th>
                <th className="text-right px-3 py-2.5">Power / Pace</th>
                <th className="text-right px-3 py-2.5">Avg HR</th>
                <th className="text-right px-5 py-2.5">Load</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF2]">
              {filteredActivities.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-sm text-[#66707C]">
                    No activities match this filter.
                  </td>
                </tr>
              ) : (
                filteredActivities.map((act) => (
                  <tr
                    key={act.id}
                    onClick={() => onSelectActivity(act)}
                    className="hover:bg-[#F5F7F9] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-2.5 font-num text-xs text-[#46505C] whitespace-nowrap">
                      {formatShortDate(act.dateKey)}
                    </td>
                    <td className="px-3 py-2.5 text-[#14191F] font-medium max-w-[260px] truncate">
                      {act.name}
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      <span
                        className={
                          act.sport === 'running'
                            ? 'text-[#9A4A2E] font-medium'
                            : act.sport === 'cycling'
                              ? 'text-[#1C4E78] font-medium'
                              : 'text-[#66707C]'
                        }
                      >
                        {act.sport === 'cycling' ? 'Cycling' : act.sport === 'running' ? 'Running' : 'Other'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-num text-xs text-right text-[#14191F] whitespace-nowrap">
                      {(act.distanceM / 1609.344).toFixed(1)} mi
                    </td>
                    <td className="px-3 py-2.5 font-num text-xs text-right text-[#46505C] whitespace-nowrap">
                      {formatDuration(act.movingTimeS)}
                    </td>
                    <td className="px-3 py-2.5 font-num text-xs text-right text-[#14191F] whitespace-nowrap">
                      {act.sport === 'running'
                        ? formatPacePerMile(act.avgSpeedMps)
                        : act.avgWatts
                          ? `${Math.round(act.avgWatts)} W`
                          : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-num text-xs text-right text-[#46505C] whitespace-nowrap">
                      {act.avgHr ? `${Math.round(act.avgHr)} bpm` : '—'}
                    </td>
                    <td className="px-5 py-2.5 font-num text-xs text-right font-semibold text-[#14191F] whitespace-nowrap">
                      {formatNum(act.load, 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
