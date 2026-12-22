import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { formatDuration, formatFullDate, formatPacePerMile, toNumber } from '../lib/analytics';
import type { ApiRecord, ClassifiedActivity } from '../lib/types';

interface ActivityDrawerProps {
  activityId: string | null;
  summary: ClassifiedActivity | null;
  detail: ApiRecord | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

export function ActivityDrawer({
  activityId,
  summary,
  detail,
  loading,
  error,
  onClose,
}: ActivityDrawerProps) {
  const [showRaw, setShowRaw] = useState(false);

  if (!activityId) return null;

  const merged: ApiRecord = { ...(summary?.raw ?? {}), ...(detail ?? {}) };
  const title =
    (typeof merged.name === 'string' && merged.name) ||
    summary?.name ||
    `Activity ${activityId}`;
  const dateStr = summary ? formatFullDate(summary.dateKey) : String(merged.start_date_local ?? merged.date ?? '');
  const distM = toNumber(merged.distance ?? merged.distance_m) ?? summary?.distanceM ?? 0;
  const moveS = toNumber(merged.moving_time ?? merged.moving_time_s) ?? summary?.movingTimeS ?? 0;
  const elevM = toNumber(merged.total_elevation_gain ?? merged.elevation_gain) ?? summary?.elevationGainM ?? 0;
  const avgWatts = toNumber(merged.average_watts ?? merged.avg_watts) ?? summary?.avgWatts ?? null;
  const npWatts = toNumber(merged.weighted_average_watts ?? merged.normalized_power) ?? summary?.weightedWatts ?? null;
  const avgHr = toNumber(merged.average_heartrate ?? merged.avg_hr) ?? summary?.avgHr ?? null;
  const maxHr = toNumber(merged.max_heartrate ?? merged.max_hr) ?? summary?.maxHr ?? null;
  const gearName =
    (typeof merged.gear_name === 'string' && merged.gear_name) ||
    summary?.gearName ||
    null;

  const avgSpeedMps = moveS > 0 ? distM / moveS : summary?.avgSpeedMps ?? 0;
  const isRun = summary?.sport === 'running';

  const scalarExtras: { k: string; v: string }[] = [];
  const skip = new Set([
    'id', 'activity_id', 'name', 'title', 'distance', 'moving_time', 'elapsed_time',
    'total_elevation_gain', 'average_watts', 'weighted_average_watts', 'average_heartrate',
    'max_heartrate', 'gear_name', 'start_date_local', 'start_date', 'date',
  ]);
  for (const [k, v] of Object.entries(merged)) {
    if (skip.has(k)) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      scalarExtras.push({ k: k.replace(/_/g, ' '), v: String(v) });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25" onClick={onClose}>
      <aside
        className="w-full max-w-[480px] h-full bg-white border-l border-[#DDE1E6] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Activity details"
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#DDE1E6]">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#14191F] truncate">{title}</h2>
            <div className="mt-0.5 text-xs text-[#66707C]">
              {dateStr}{gearName ? ` · ${gearName}` : ''}{summary ? ` · ${summary.sport}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 text-[#46505C] hover:text-[#14191F] hover:bg-[#F0F2F4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 ledger-scroll">
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#46505C]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1C4E78]" />
              <span>Loading full activity record from /api/v1/activity/{activityId}…</span>
            </div>
          )}

          {error && (
            <div className="border border-[#D8B4B4] bg-[#F7ECEC] px-3.5 py-2.5 text-xs text-[#962E2E]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-px bg-[#DDE1E6] border border-[#DDE1E6]">
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">Distance</div>
              <div className="mt-1 font-num text-lg font-semibold text-[#14191F]">
                {(distM / 1609.344).toFixed(2)} mi
              </div>
            </div>
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">Moving Time</div>
              <div className="mt-1 font-num text-lg font-semibold text-[#14191F]">
                {formatDuration(moveS)}
              </div>
            </div>
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">{isRun ? 'Avg Pace' : 'Avg Speed'}</div>
              <div className="mt-1 font-num text-lg font-semibold text-[#14191F]">
                {isRun ? formatPacePerMile(avgSpeedMps) : `${(avgSpeedMps * 2.23694).toFixed(1)} mph`}
              </div>
            </div>
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">Elevation Gain</div>
              <div className="mt-1 font-num text-lg font-semibold text-[#14191F]">
                {Math.round(elevM * 3.28084).toLocaleString()} ft
              </div>
            </div>
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">Power (Avg / NP)</div>
              <div className="mt-1 font-num text-base font-semibold text-[#14191F]">
                {avgWatts ? `${Math.round(avgWatts)} W` : '—'}
                {npWatts ? ` / ${Math.round(npWatts)} W` : ''}
              </div>
            </div>
            <div className="bg-white p-3.5">
              <div className="text-[11px] text-[#66707C]">Heart Rate (Avg / Max)</div>
              <div className="mt-1 font-num text-base font-semibold text-[#14191F]">
                {avgHr ? `${Math.round(avgHr)}` : '—'}
                {maxHr ? ` / ${Math.round(maxHr)} bpm` : avgHr ? ' bpm' : ''}
              </div>
            </div>
          </div>

          {summary && (
            <div className="border-t border-[#ECEFF2] pt-4 text-xs text-[#46505C] space-y-1">
              <div className="flex justify-between">
                <span className="text-[#66707C]">Calculated Load</span>
                <span className="font-num font-semibold text-[#14191F]">{summary.load.toFixed(1)} ({summary.loadMethod.replace(/_/g, ' ')})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#66707C]">Sport Classification</span>
                <span className="font-num text-[#14191F]">{summary.classificationSource.replace(/_/g, ' ')}</span>
              </div>
            </div>
          )}

          {scalarExtras.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-[#14191F] mb-2">Additional API Fields</h3>
              <dl className="divide-y divide-[#ECEFF2] border-t border-b border-[#ECEFF2] text-xs">
                {scalarExtras.slice(0, 18).map((item) => (
                  <div key={item.k} className="flex justify-between gap-4 py-1.5">
                    <dt className="text-[#66707C] capitalize">{item.k}</dt>
                    <dd className="font-num text-[#14191F] text-right truncate max-w-[220px]">{item.v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowRaw((p) => !p)}
              className="text-xs text-[#1C4E78] hover:underline"
            >
              {showRaw ? 'Hide raw JSON' : 'Inspect raw JSON payload'}
            </button>
            {showRaw && (
              <pre className="mt-2 p-3 text-[11px] font-num bg-[#FAFBFB] border border-[#DDE1E6] overflow-x-auto max-h-[260px] ledger-scroll">
                {JSON.stringify(merged, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
