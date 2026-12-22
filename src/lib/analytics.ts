import type {
  ActualPowerSegmentSeries,
  ApiDataset,
  ApiRecord,
  BackendBikeComparisonNormalized,
  BikeBucketMetric,
  BikeComparisonModel,
  BikeSummary,
  ClassifiedActivity,
  DailyLoadPoint,
  DerivedThresholds,
  FitnessModel,
  HeadToHeadRow,
  PowerCohortPoint,
  PowerEffortPoint,
  PowerProgressionModel,
  PredictedMetric,
  ReadinessSummary,
  SportKind,
  TerrainPowerCell,
  ThresholdOverrides,
} from './types';

const DAY_MS = 86_400_000;
const METERS_PER_MILE = 1609.344;
const MPS_TO_MPH = 2.23693629;

const CYCLING_TYPE_RE = /(ride|cycl|bike|gravel|mtb|mountain|ebike|velomobile|zwift|trainer|virtualride|handcycle)/i;
const RUNNING_TYPE_RE = /(run|jog|trailrun|virtualrun|track|marathon|half\s*marathon|5k|10k)/i;
const OTHER_TYPE_RE = /(walk|hike|swim|yoga|strength|weight|workout|row|ski|snowboard|golf|kayak|paddle|elliptical)/i;

const RUN_NAME_RE = /\b(run|running|jog|jogging|trail\s*run|tempo\s*run|track|marathon|half\s*marathon|5k|10k|parkrun|strides|intervals\s*run|easy\s*run|long\s*run|recovery\s*run|treadmill)\b/i;
const BIKE_NAME_RE = /\b(ride|riding|cycling|bike|bicycle|gravel|mtb|zwift|trainer|crit|criterium|fondo|peloton|century|climb|climbs|loop\s*ride|road\s*ride|commute\s*ride)\b/i;
const SHOE_GEAR_RE = /(shoe|pegasus|vaporfly|alphafly|hoka|clifton|speedgoat|brooks|ghost|glycerin|asics|nimbus|novablast|saucony|endorphin|kinvara|altra|lone\s*peak|new\s*balance|adizero|boston|runner|running)/i;
const TRAINER_BIKE_RE = /(trainer|zwift|kickr|wahoo|tacx|indoor|stationary|virtual|sariss|neo|direto|smart\s*bike)/i;

export const DURATION_DEFS = [
  { key: '5s', seconds: 5, label: '5s', aliases: ['5s', '5sec', '5', 'max_5s', 'p5s', 'power_5s', 'best_5s'] },
  { key: '30s', seconds: 30, label: '30s', aliases: ['30s', '30sec', '30', 'max_30s', 'p30s', 'power_30s', 'best_30s'] },
  { key: '5min', seconds: 300, label: '5 min', aliases: ['5min', '5m', '300', '300s', 'max_5min', 'p5m', 'power_5min', 'best_5min'] },
  { key: '20min', seconds: 1200, label: '20 min', aliases: ['20min', '20m', '1200', '1200s', 'max_20min', 'p20m', 'power_20min', 'best_20min'] },
  { key: '1h', seconds: 3600, label: '1 hour', aliases: ['1h', '1hr', '60m', '60min', '3600', '3600s', 'max_1h', 'p60m', 'power_1h', 'best_1h'] },
] as const;

export function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/,/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asRecord(value: unknown): ApiRecord | null {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as ApiRecord;
  }
  return null;
}

function asString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export function getTodayLocalDateKey(): string {
  const now = new Date();
  return formatLocalDateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatLocalDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY-MM-DDTHH:mm...
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return formatLocalDateKey(y, m, d);
    }
  }

  // US MM/DD/YYYY (common in segment timestamps)
  const usMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (usMatch) {
    const m = Number(usMatch[1]);
    const d = Number(usMatch[2]);
    const y = Number(usMatch[3]);
    if (y >= 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return formatLocalDateKey(y, m, d);
    }
  }

  const ms = Date.parse(s);
  if (Number.isFinite(ms)) {
    const dt = new Date(ms);
    return formatLocalDateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  return null;
}

export function dateKeyToTimestamp(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0).getTime();
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const dt = new Date(dateKeyToTimestamp(dateKey));
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatPacePerMile(mps: number): string {
  if (!Number.isFinite(mps) || mps <= 0.5) return '—';
  const secPerMile = METERS_PER_MILE / mps;
  const mins = Math.floor(secPerMile / 60);
  const secs = Math.round(secPerMile % 60);
  if (secs === 60) return `${mins + 1}:00 /mi`;
  return `${mins}:${String(secs).padStart(2, '0')} /mi`;
}

export function formatNum(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toFixed(decimals);
}

export interface LinearRegressionResult {
  slopePerDay: number;
  slopePerMonth: number;
  intercept: number;
  r2: number;
  evalAt: (timestamp: number) => number;
}

export function linearRegression(points: { timestamp: number; value: number }[]): LinearRegressionResult | null {
  if (points.length < 3) return null;
  const t0 = points[0].timestamp;
  const xs = points.map((p) => (p.timestamp - t0) / DAY_MS);
  const ys = points.map((p) => p.value);
  const n = xs.length;
  const xMean = xs.reduce((a, b) => a + b, 0) / n;
  const yMean = ys.reduce((a, b) => a + b, 0) / n;

  let ssxx = 0;
  let ssxy = 0;
  let ssyy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - xMean;
    const dy = ys[i] - yMean;
    ssxx += dx * dx;
    ssxy += dx * dy;
    ssyy += dy * dy;
  }

  if (ssxx < 1e-6) return null;
  const slopePerDay = ssxy / ssxx;
  const intercept = yMean - slopePerDay * xMean;
  const r2 = ssyy > 1e-6 ? Math.min(1, Math.max(0, (ssxy * ssxy) / (ssxx * ssyy))) : 0;

  return {
    slopePerDay,
    slopePerMonth: slopePerDay * 30.4375,
    intercept,
    r2,
    evalAt: (timestamp: number) => intercept + slopePerDay * ((timestamp - t0) / DAY_MS),
  };
}

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function extractKnownBikeNames(dataset: ApiDataset): Set<string> {
  const names = new Set<string>();
  const addName = (candidate: unknown) => {
    const s = asString(candidate);
    if (s && s.length >= 2 && !SHOE_GEAR_RE.test(s)) {
      names.add(s.toLowerCase());
    }
  };

  // From bicycle-usage
  const bikeUsage = dataset.bicycleUsage;
  if (bikeUsage) {
    const list = Array.isArray(bikeUsage.bicycles)
      ? bikeUsage.bicycles
      : Array.isArray(bikeUsage.data)
        ? bikeUsage.data
        : Array.isArray(bikeUsage.items)
          ? bikeUsage.items
          : Object.values(bikeUsage);
    for (const entry of list) {
      const rec = asRecord(entry);
      if (rec) {
        addName(rec.name ?? rec.bike_name ?? rec.gear_name ?? rec.bicycle);
      }
    }
    for (const k of Object.keys(bikeUsage)) {
      if (!['data', 'items', 'bicycles', 'summary', 'status'].includes(k)) {
        const val = bikeUsage[k];
        if (asRecord(val)) addName(k);
      }
    }
  }

  // From chain-usage
  const chainUsage = dataset.chainUsage;
  if (chainUsage) {
    const list = Array.isArray(chainUsage.chains)
      ? chainUsage.chains
      : Array.isArray(chainUsage.data)
        ? chainUsage.data
        : Array.isArray(chainUsage.items)
          ? chainUsage.items
          : Object.values(chainUsage);
    for (const entry of list) {
      const rec = asRecord(entry);
      if (rec) {
        addName(rec.bike_name ?? rec.bicycle ?? rec.gear_name ?? rec.bike);
      }
    }
  }

  // From speed-trends
  const speedTrends = dataset.speedTrends;
  if (speedTrends) {
    const byGear =
      asRecord(speedTrends.trends_by_gear) ??
      asRecord(speedTrends.by_gear) ??
      asRecord(speedTrends.gears) ??
      asRecord(speedTrends.data);
    if (byGear) {
      for (const gearName of Object.keys(byGear)) {
        if (!['segments', 'summary', 'overall'].includes(gearName.toLowerCase())) {
          addName(gearName);
        }
      }
    }
    const list = Array.isArray(speedTrends.data) ? speedTrends.data : [];
    for (const row of list) {
      const rec = asRecord(row);
      if (rec) addName(rec.gear_name ?? rec.bike_name ?? rec.bike);
    }
  }

  return names;
}

export function classifyActivity(
  raw: ApiRecord,
  knownBikes: Set<string>
): { sport: SportKind; source: ClassifiedActivity['classificationSource']; hasExplicitType: boolean } {
  const rawType = asString(raw.sport_type ?? raw.type ?? raw.activity_type);
  if (rawType) {
    if (RUNNING_TYPE_RE.test(rawType)) return { sport: 'running', source: 'explicit_type', hasExplicitType: true };
    if (CYCLING_TYPE_RE.test(rawType)) return { sport: 'cycling', source: 'explicit_type', hasExplicitType: true };
    if (OTHER_TYPE_RE.test(rawType)) return { sport: 'other', source: 'explicit_type', hasExplicitType: true };
  }

  const gearName = asString(raw.gear_name ?? raw.bike_name ?? raw.equipment ?? raw.gear);
  if (gearName) {
    const lowerGear = gearName.toLowerCase();
    if (SHOE_GEAR_RE.test(lowerGear)) return { sport: 'running', source: 'shoe_gear', hasExplicitType: false };
    if (knownBikes.has(lowerGear) || TRAINER_BIKE_RE.test(lowerGear)) {
      return { sport: 'cycling', source: 'bike_gear', hasExplicitType: false };
    }
  }

  const name = asString(raw.name ?? raw.title) ?? '';
  if (RUN_NAME_RE.test(name) && !BIKE_NAME_RE.test(name)) {
    return { sport: 'running', source: 'name_keyword', hasExplicitType: false };
  }
  if (BIKE_NAME_RE.test(name) && !RUN_NAME_RE.test(name)) {
    return { sport: 'cycling', source: 'name_keyword', hasExplicitType: false };
  }

  const avgWatts = toNumber(raw.average_watts ?? raw.avg_watts ?? raw.watts);
  const weightedWatts = toNumber(raw.weighted_average_watts ?? raw.normalized_power);
  if ((avgWatts !== null && avgWatts > 40) || (weightedWatts !== null && weightedWatts > 40)) {
    return { sport: 'cycling', source: 'power_signal', hasExplicitType: false };
  }

  const distanceM = toNumber(raw.distance ?? raw.distance_m) ?? 0;
  const movingTimeS = toNumber(raw.moving_time ?? raw.moving_time_s ?? raw.elapsed_time) ?? 0;
  const avgSpeedMps = toNumber(raw.average_speed ?? raw.avg_speed) ?? (movingTimeS > 0 ? distanceM / movingTimeS : 0);

  // Typical un-geared outdoor running speeds (1.9 to 5.4 m/s ~ 4:58/mi to 14:07/mi) with no power & moderate distance
  const elevGain = toNumber(raw.total_elevation_gain ?? raw.elevation_gain) ?? 0;
  const grade = distanceM > 0 ? (elevGain / distanceM) * 100 : 0;
  if (!gearName && avgSpeedMps >= 2.0 && avgSpeedMps <= 5.2 && grade < 6 && distanceM >= 800 && distanceM <= 55_000) {
    return { sport: 'running', source: 'speed_heuristic', hasExplicitType: false };
  }

  if (avgSpeedMps > 5.2 || gearName) {
    return { sport: 'cycling', source: 'speed_heuristic', hasExplicitType: false };
  }

  return { sport: 'cycling', source: 'fallback', hasExplicitType: false };
}

function extractWeightKg(dataset: ApiDataset, overrides: ThresholdOverrides): { value: number; source: DerivedThresholds['weightSource'] } {
  if (overrides.weightKg && overrides.weightKg > 30 && overrides.weightKg < 200) {
    return { value: overrides.weightKg, source: 'override' };
  }
  const pp = dataset.powerProfile;
  if (pp) {
    const direct = toNumber(pp.weight_kg ?? pp.rider_weight_kg ?? pp.weight);
    if (direct && direct > 35 && direct < 180) return { value: direct, source: 'power_profile' };
    const lbs = toNumber(pp.weight_lbs ?? pp.rider_weight_lbs);
    if (lbs && lbs > 75 && lbs < 400) return { value: lbs * 0.45359237, source: 'power_profile' };
  }
  return { value: 75, source: 'default' };
}

function extractPowerProfilePeak(pp: ApiRecord | null, durationKey: string): number | null {
  if (!pp) return null;
  const def = DURATION_DEFS.find((d) => d.key === durationKey);
  if (!def) return null;

  const tryObj = (obj: ApiRecord | null): number | null => {
    if (!obj) return null;
    for (const alias of def.aliases) {
      const val = obj[alias];
      const num = toNumber(val);
      if (num && num > 20) return num;
      const rec = asRecord(val);
      if (rec) {
        const w = toNumber(rec.watts ?? rec.power ?? rec.value ?? rec.peak_watts ?? rec.max_watts);
        if (w && w > 20) return w;
      }
    }
    return null;
  };

  const fromPeaks =
    tryObj(asRecord(pp.peaks)) ??
    tryObj(asRecord(pp.best_efforts)) ??
    tryObj(asRecord(pp.summary)) ??
    tryObj(pp);
  if (fromPeaks) return fromPeaks;

  // Check arrays in pp.data or pp.mmp_curve_data
  const rows = [
    ...(Array.isArray(pp.data) ? pp.data : []),
    ...(Array.isArray(pp.mmp_curve_data) ? pp.mmp_curve_data : []),
  ];
  let best: number | null = null;
  for (const row of rows) {
    const rec = asRecord(row);
    if (!rec) continue;
    const fromRec = tryObj(rec);
    if (fromRec !== null && (best === null || fromRec > best)) {
      best = fromRec;
    }
    const dur = toNumber(rec.duration ?? rec.duration_s ?? rec.seconds);
    const w = toNumber(rec.watts ?? rec.power ?? rec.max_watts ?? rec.value);
    if (dur !== null && Math.abs(dur - def.seconds) <= Math.max(1, def.seconds * 0.05) && w !== null && w > 20) {
      if (best === null || w > best) best = w;
    }
  }
  return best;
}

function deriveThresholds(
  activities: ClassifiedActivity[],
  dataset: ApiDataset,
  overrides: ThresholdOverrides
): DerivedThresholds {
  const weight = extractWeightKg(dataset, overrides);

  // eFTP
  let eFtpWatts = 240;
  let eFtpSource: DerivedThresholds['eFtpSource'] = 'default';
  if (overrides.eFtpWatts && overrides.eFtpWatts >= 80 && overrides.eFtpWatts <= 600) {
    eFtpWatts = overrides.eFtpWatts;
    eFtpSource = 'override';
  } else {
    const best20m = extractPowerProfilePeak(dataset.powerProfile, '20min');
    const best5m = extractPowerProfilePeak(dataset.powerProfile, '5min');
    if (best20m) {
      eFtpWatts = Math.round(best20m * 0.95);
      eFtpSource = 'power_profile';
    } else if (best5m) {
      eFtpWatts = Math.round(best5m * 0.8);
      eFtpSource = 'power_profile';
    } else {
      const rideWatts = activities
        .filter((a) => a.sport === 'cycling' && a.movingTimeS >= 1200 && (a.weightedWatts ?? a.avgWatts ?? 0) > 60)
        .map((a) => (a.weightedWatts ?? a.avgWatts ?? 0) * (a.movingTimeS >= 3000 ? 0.98 : 0.93));
      const p90 = percentile(rideWatts, 0.9);
      if (p90) {
        eFtpWatts = Math.round(p90);
        eFtpSource = 'activities_estimate';
      }
    }
  }

  // LTHR
  let lthrBpm = 165;
  let lthrSource: DerivedThresholds['lthrSource'] = 'default';
  if (overrides.lthrBpm && overrides.lthrBpm >= 110 && overrides.lthrBpm <= 210) {
    lthrBpm = overrides.lthrBpm;
    lthrSource = 'override';
  } else {
    const sustainedHrs = activities
      .filter((a) => a.movingTimeS >= 1500 && a.avgHr !== null && a.avgHr > 105 && a.avgHr < 205)
      .map((a) => a.avgHr as number);
    const p88 = percentile(sustainedHrs, 0.88);
    if (p88) {
      lthrBpm = Math.round(p88);
      lthrSource = 'activities_percentile';
    }
  }

  // Run threshold speed
  let runThresholdMps = 0;
  let runThresholdSource: DerivedThresholds['runThresholdSource'] = 'none';
  if (overrides.runThresholdMps && overrides.runThresholdMps >= 1.8 && overrides.runThresholdMps <= 6.5) {
    runThresholdMps = overrides.runThresholdMps;
    runThresholdSource = 'override';
  } else {
    const runSpeeds = activities
      .filter((a) => a.sport === 'running' && a.movingTimeS >= 900 && a.avgSpeedMps >= 1.8 && a.avgSpeedMps <= 6.2)
      .map((a) => a.avgSpeedMps);
    const p85 = percentile(runSpeeds, 0.85);
    if (p85) {
      runThresholdMps = p85;
      runThresholdSource = 'activities_percentile';
    }
  }

  return {
    eFtpWatts,
    eFtpSource,
    lthrBpm,
    lthrSource,
    runThresholdMps,
    runThresholdSource,
    weightKg: weight.value,
    weightSource: weight.source,
  };
}

function computeActivityLoad(
  activity: Omit<ClassifiedActivity, 'load' | 'loadMethod'>,
  thresholds: DerivedThresholds
): { load: number; loadMethod: ClassifiedActivity['loadMethod'] } {
  const hours = activity.movingTimeS / 3600;
  if (hours <= 0.01) return { load: 0, loadMethod: 'duration_proxy' };

  // Cycling power TSS (with gentle NP multiplier for outdoor average watts when NP missing)
  if (activity.sport === 'cycling' && (activity.weightedWatts || activity.avgWatts)) {
    const np = activity.weightedWatts ?? (activity.avgWatts as number) * (activity.trainer ? 1.02 : 1.07);
    const intensity = Math.min(1.65, np / Math.max(80, thresholds.eFtpWatts));
    const tss = (activity.movingTimeS * np * intensity) / (Math.max(80, thresholds.eFtpWatts) * 3600) * 100;
    return { load: Math.max(0, Math.min(550, tss)), loadMethod: 'power_tss' };
  }

  // Running pace + HR blend
  if (activity.sport === 'running') {
    let paceLoad: number | null = null;
    if (thresholds.runThresholdMps > 0 && activity.avgSpeedMps > 1.5) {
      const rIF = Math.min(1.35, activity.avgSpeedMps / thresholds.runThresholdMps);
      paceLoad = hours * rIF * rIF * 100;
    }
    let hrLoad: number | null = null;
    if (activity.avgHr && activity.avgHr > 80) {
      const hrRatio = Math.min(1.25, activity.avgHr / Math.max(110, thresholds.lthrBpm));
      hrLoad = hours * hrRatio * hrRatio * 95;
    }
    if (paceLoad !== null && hrLoad !== null) {
      return { load: Math.min(450, paceLoad * 0.6 + hrLoad * 0.4), loadMethod: 'run_pace_hr' };
    }
    if (paceLoad !== null) {
      return { load: Math.min(450, paceLoad), loadMethod: 'run_pace_hr' };
    }
    if (hrLoad !== null) {
      return { load: Math.min(450, hrLoad), loadMethod: 'hr_trimp' };
    }
    return { load: hours * 62, loadMethod: 'duration_proxy' };
  }

  // Fallback HR-based TRIMP / TSS proxy
  if (activity.avgHr && activity.avgHr > 80) {
    const hrRatio = Math.min(1.25, activity.avgHr / Math.max(110, thresholds.lthrBpm));
    const load = hours * hrRatio * hrRatio * 90;
    return { load: Math.min(480, load), loadMethod: 'hr_trimp' };
  }

  return {
    load: Math.min(350, hours * (activity.sport === 'cycling' ? 50 : 38)),
    loadMethod: 'duration_proxy',
  };
}

function getReadinessSummary(tsb: number): ReadinessSummary {
  if (tsb >= 15) {
    return {
      label: 'Fresh / Peaking',
      tone: 'ready',
      modifier: 1.03,
      description: 'Low recent fatigue relative to baseline fitness. Good window for max efforts or key workouts.',
    };
  }
  if (tsb >= 2) {
    return {
      label: 'Ready',
      tone: 'ready',
      modifier: 1.015,
      description: 'Balanced freshness and chronic fitness. Expect normal-to-strong sustainable output today.',
    };
  }
  if (tsb >= -12) {
    return {
      label: 'Productive Load',
      tone: 'steady',
      modifier: 1.0,
      description: 'Mild training fatigue typical of steady base or build weeks. Maintain planned intensity.',
    };
  }
  if (tsb >= -25) {
    return {
      label: 'Fatigued',
      tone: 'caution',
      modifier: 0.965,
      description: 'Elevated short-term load relative to 42-day baseline. Expect slightly suppressed top-end output.',
    };
  }
  return {
    label: 'Overreached',
    tone: 'alert',
    modifier: 0.93,
    description: 'Deep cumulative fatigue. Favor aerobic recovery or reduced volume before hard efforts.',
  };
}

export function buildFitnessModel(dataset: ApiDataset, overrides: ThresholdOverrides): FitnessModel {
  const knownBikes = extractKnownBikeNames(dataset);
  const todayDateKey = getTodayLocalDateKey();
  const bySource: Record<string, number> = {};
  let hasExplicitType = false;

  const partialActivities: Omit<ClassifiedActivity, 'load' | 'loadMethod'>[] = [];
  for (let i = 0; i < dataset.activities.items.length; i++) {
    const raw = dataset.activities.items[i];
    const dateKey = parseDateKey(raw.start_date_local ?? raw.start_date ?? raw.date ?? raw.activity_date);
    if (!dateKey) continue;

    const classification = classifyActivity(raw, knownBikes);
    if (classification.hasExplicitType) hasExplicitType = true;
    bySource[classification.source] = (bySource[classification.source] ?? 0) + 1;

    const distanceM = toNumber(raw.distance ?? raw.distance_m) ?? 0;
    const movingTimeS = toNumber(raw.moving_time ?? raw.moving_time_s ?? raw.elapsed_time) ?? 0;
    const elapsedTimeS = toNumber(raw.elapsed_time ?? raw.elapsed_time_s) ?? movingTimeS;
    const elevationGainM = toNumber(raw.total_elevation_gain ?? raw.elevation_gain) ?? 0;
    const avgSpeedMps = toNumber(raw.average_speed ?? raw.avg_speed) ?? (movingTimeS > 0 ? distanceM / movingTimeS : 0);
    const avgWatts = toNumber(raw.average_watts ?? raw.avg_watts ?? raw.watts);
    const weightedWatts = toNumber(raw.weighted_average_watts ?? raw.normalized_power);
    const deviceWatts = raw.device_watts === true || raw.device_watts === 1 || raw.device_watts === '1';
    const avgHr = toNumber(raw.average_heartrate ?? raw.average_hr ?? raw.avg_hr);
    const maxHr = toNumber(raw.max_heartrate ?? raw.max_hr);
    const gearName = asString(raw.gear_name ?? raw.bike_name ?? raw.equipment ?? raw.gear);
    const gearId = asString(raw.gear_id);
    const name = asString(raw.name ?? raw.title) ?? `Activity ${i + 1}`;
    const trainer =
      raw.trainer === true ||
      raw.trainer === 1 ||
      (gearName !== null && TRAINER_BIKE_RE.test(gearName)) ||
      /zwift|trainer/i.test(name);

    partialActivities.push({
      id: String(raw.id ?? raw.activity_id ?? `act-${i}`),
      name,
      dateKey,
      timestamp: dateKeyToTimestamp(dateKey),
      sport: classification.sport,
      classificationSource: classification.source,
      distanceM,
      movingTimeS,
      elapsedTimeS,
      elevationGainM,
      avgSpeedMps,
      avgWatts,
      weightedWatts,
      deviceWatts,
      avgHr,
      maxHr,
      gearId,
      gearName,
      trainer,
      raw,
    });
  }

  const thresholds = deriveThresholds(
    partialActivities.map((a) => ({ ...a, load: 0, loadMethod: 'duration_proxy' })),
    dataset,
    overrides
  );

  const activities: ClassifiedActivity[] = partialActivities
    .map((a) => {
      const { load, loadMethod } = computeActivityLoad(a, thresholds);
      return { ...a, load, loadMethod };
    })
    .sort((a, b) => b.timestamp - a.timestamp);

  // Aggregate loads per calendar day
  const byDay = new Map<string, { cyc: number; run: number; other: number; count: number }>();
  let earliestKey = todayDateKey;
  for (const act of activities) {
    if (act.dateKey < earliestKey) earliestKey = act.dateKey;
    const entry = byDay.get(act.dateKey) ?? { cyc: 0, run: 0, other: 0, count: 0 };
    if (act.sport === 'cycling') entry.cyc += act.load;
    else if (act.sport === 'running') entry.run += act.load;
    else entry.other += act.load;
    entry.count += 1;
    byDay.set(act.dateKey, entry);
  }

  // Build continuous daily series through today (with rest days = 0 load)
  const dailySeries: DailyLoadPoint[] = [];
  if (activities.length > 0) {
    let cursor = earliestKey;
    const kCtl = 1 - Math.exp(-1 / 42);
    const kAtl = 1 - Math.exp(-1 / 7);

    let ctlComb = 0;
    let atlComb = 0;
    let ctlCyc = 0;
    let atlCyc = 0;
    let ctlRun = 0;
    let atlRun = 0;

    // Safety cap to prevent accidental runaway loop on malformed historical dates
    let guard = 0;
    while (cursor <= todayDateKey && guard < 4000) {
      const day = byDay.get(cursor) ?? { cyc: 0, run: 0, other: 0, count: 0 };
      const total = day.cyc + day.run + day.other;

      const tsbComb = ctlComb - atlComb;
      const tsbCyc = ctlCyc - atlCyc;
      const tsbRun = ctlRun - atlRun;

      ctlComb = ctlComb + (total - ctlComb) * kCtl;
      atlComb = atlComb + (total - atlComb) * kAtl;
      ctlCyc = ctlCyc + (day.cyc - ctlCyc) * kCtl;
      atlCyc = atlCyc + (day.cyc - atlCyc) * kAtl;
      ctlRun = ctlRun + (day.run - ctlRun) * kCtl;
      atlRun = atlRun + (day.run - atlRun) * kAtl;

      dailySeries.push({
        dateKey: cursor,
        timestamp: dateKeyToTimestamp(cursor),
        cyclingLoad: day.cyc,
        runningLoad: day.run,
        otherLoad: day.other,
        totalLoad: total,
        ctlCombined: ctlComb,
        atlCombined: atlComb,
        tsbCombined: tsbComb,
        ctlCycling: ctlCyc,
        atlCycling: atlCyc,
        tsbCycling: tsbCyc,
        ctlRunning: ctlRun,
        atlRunning: atlRun,
        tsbRunning: tsbRun,
        activitiesCount: day.count,
      });

      cursor = addDaysToKey(cursor, 1);
      guard += 1;
    }
  }

  const latest = dailySeries.length > 0 ? dailySeries[dailySeries.length - 1] : null;
  const pickAgo = (days: number): DailyLoadPoint | null => {
    const idx = dailySeries.length - 1 - days;
    return idx >= 0 ? dailySeries[idx] : null;
  };
  const d7 = pickAgo(7);
  const d28 = pickAgo(28);
  const d90 = pickAgo(90);

  const cutoff30Key = addDaysToKey(todayDateKey, -29);
  const volume30d = {
    cyclingHours: 0,
    runningHours: 0,
    cyclingMiles: 0,
    runningMiles: 0,
    cyclingLoad: 0,
    runningLoad: 0,
  };
  let cycCount = 0;
  let runCount = 0;
  let otherCount = 0;
  for (const act of activities) {
    if (act.sport === 'cycling') cycCount++;
    else if (act.sport === 'running') runCount++;
    else otherCount++;

    if (act.dateKey >= cutoff30Key && act.dateKey <= todayDateKey) {
      if (act.sport === 'cycling') {
        volume30d.cyclingHours += act.movingTimeS / 3600;
        volume30d.cyclingMiles += act.distanceM / METERS_PER_MILE;
        volume30d.cyclingLoad += act.load;
      } else if (act.sport === 'running') {
        volume30d.runningHours += act.movingTimeS / 3600;
        volume30d.runningMiles += act.distanceM / METERS_PER_MILE;
        volume30d.runningLoad += act.load;
      }
    }
  }

  return {
    activities,
    dailySeries,
    latest,
    thresholds,
    readiness: getReadinessSummary(latest?.tsbCombined ?? 0),
    deltas: {
      ctl7d: latest && d7 ? latest.ctlCombined - d7.ctlCombined : null,
      ctl28d: latest && d28 ? latest.ctlCombined - d28.ctlCombined : null,
      ctl90d: latest && d90 ? latest.ctlCombined - d90.ctlCombined : null,
      ctlCycle28d: latest && d28 ? latest.ctlCycling - d28.ctlCycling : null,
      ctlRun28d: latest && d28 ? latest.ctlRunning - d28.ctlRunning : null,
    },
    counts: {
      total: activities.length,
      cycling: cycCount,
      running: runCount,
      other: otherCount,
      bySource,
      hasExplicitType,
    },
    volume30d,
    todayDateKey,
  };
}

function getSpeedTrendForecast(speedTrends: ApiRecord | null, gradeFilter: 'flat' | 'climb'): { mph: number; sourceLabel: string } | null {
  if (!speedTrends) return null;
  const nowMs = Date.now();
  const candidates: { mph: number; weight: number; label: string }[] = [];

  const scanBucketRecord = (bucketKey: string, rec: ApiRecord, bikeName: string) => {
    const grade = classifyGradeBucket(bucketKey);
    if (gradeFilter === 'flat' && grade !== 'flat') return;
    if (gradeFilter === 'climb' && grade !== 'medium' && grade !== 'steep') return;

    const count = toNumber(rec.count ?? rec.effort_count ?? rec.n) ?? 1;
    const trendVal = toNumber(rec.predicted_speed ?? rec.current_trend_speed ?? rec.latest_trend_speed);
    const slope = toNumber(rec.slope);
    const intercept = toNumber(rec.intercept);
    let mph = trendVal;

    if (mph === null && slope !== null && intercept !== null) {
      // Slope might be per-day or per-second; clamp reasonably against avg_speed
      const avg = toNumber(rec.avg_speed ?? rec.mean_speed ?? rec.average_speed);
      if (avg !== null) {
        const recentProj = intercept + slope * (nowMs / DAY_MS);
        mph = Number.isFinite(recentProj) && recentProj > avg * 0.6 && recentProj < avg * 1.4 ? recentProj : avg;
      }
    }
    if (mph === null) {
      mph = toNumber(rec.avg_speed ?? rec.mean_speed ?? rec.average_speed);
    }

    if (mph !== null && mph > 3 && mph < 38) {
      candidates.push({ mph, weight: Math.max(1, count), label: `${bikeName} · ${bucketKey}` });
    }
  };

  const rootByGear =
    asRecord(speedTrends.trends_by_gear) ??
    asRecord(speedTrends.by_gear) ??
    asRecord(speedTrends.gears) ??
    asRecord(speedTrends.data);

  if (rootByGear) {
    for (const [bikeName, gearVal] of Object.entries(rootByGear)) {
      const gearRec = asRecord(gearVal);
      if (!gearRec || TRAINER_BIKE_RE.test(bikeName)) continue;
      for (const [bucketKey, bucketVal] of Object.entries(gearRec)) {
        const bRec = asRecord(bucketVal);
        if (bRec) scanBucketRecord(bucketKey, bRec, bikeName);
      }
    }
  }

  if (candidates.length === 0) return null;
  const totalW = candidates.reduce((s, c) => s + c.weight, 0);
  const weightedMph = candidates.reduce((s, c) => s + c.mph * c.weight, 0) / totalW;
  return {
    mph: weightedMph,
    sourceLabel: `Weighted across ${candidates.length} outdoor road buckets`,
  };
}

export function buildTodayPredictions(
  fitness: FitnessModel,
  powerModel: PowerProgressionModel,
  dataset: ApiDataset
): PredictedMetric[] {
  const mod = fitness.readiness.modifier;
  const cards: PredictedMetric[] = [];

  // Cycling eFTP today
  const eftpBase = fitness.thresholds.eFtpWatts;
  const eftpToday = eftpBase * mod;
  cards.push({
    label: 'Sustainable Threshold Power (eFTP)',
    value: String(Math.round(eftpToday)),
    unit: 'W',
    range: `${Math.round(eftpToday * 0.97)}–${Math.round(eftpToday * 1.03)} W`,
    baseline: `${Math.round(eftpBase)} W (${(eftpBase / fitness.thresholds.weightKg).toFixed(2)} W/kg)`,
    basis: `Adjusted by Form (TSB ${fitness.latest ? fitness.latest.tsbCombined.toFixed(1) : '0.0'}, ×${mod.toFixed(3)})`,
    sport: 'cycling',
  });

  // 5-min & 20-min rolling predictions
  const t20 = powerModel.trendsByDuration['20min'];
  if (t20?.latestBest90) {
    const p20 = t20.latestBest90 * mod;
    cards.push({
      label: '20-Minute Cycling Effort',
      value: String(Math.round(p20)),
      unit: 'W',
      range: `${Math.round(p20 * 0.96)}–${Math.round(p20 * 1.03)} W`,
      baseline: `${Math.round(t20.latestBest90)} W (90d peak)`,
      basis: '90-day power profile peak scaled by today’s readiness',
      sport: 'cycling',
    });
  }

  // Flat & climbing speed trend predictions
  const flatForecast = getSpeedTrendForecast(dataset.speedTrends, 'flat');
  if (flatForecast) {
    const pred = flatForecast.mph * (1 + (mod - 1) * 0.35); // Aero speed scales roughly with cube root of power
    cards.push({
      label: 'Flat Road Cruise Speed',
      value: pred.toFixed(1),
      unit: 'mph',
      range: `${(pred - 0.6).toFixed(1)}–${(pred + 0.6).toFixed(1)} mph`,
      baseline: `${flatForecast.mph.toFixed(1)} mph trend`,
      basis: flatForecast.sourceLabel,
      sport: 'cycling',
    });
  }

  const climbForecast = getSpeedTrendForecast(dataset.speedTrends, 'climb');
  if (climbForecast) {
    const pred = climbForecast.mph * (1 + (mod - 1) * 0.85);
    cards.push({
      label: 'Climbing Road Speed',
      value: pred.toFixed(1),
      unit: 'mph',
      range: `${(pred - 0.5).toFixed(1)}–${(pred + 0.5).toFixed(1)} mph`,
      baseline: `${climbForecast.mph.toFixed(1)} mph trend`,
      basis: climbForecast.sourceLabel,
      sport: 'cycling',
    });
  }

  // Running predictions (only if running activities exist or manual threshold override provided)
  if (fitness.thresholds.runThresholdMps > 0 && (fitness.counts.running > 0 || fitness.thresholds.runThresholdSource === 'override')) {
    const threshToday = fitness.thresholds.runThresholdMps * (1 + (mod - 1) * 0.6);
    const t5kSec = (5000 / threshToday) * 0.96;
    const t10kSec = t5kSec * Math.pow(10 / 5, 1.06);

    cards.push({
      label: 'Running Threshold Pace',
      value: formatPacePerMile(threshToday).replace(' /mi', ''),
      unit: '/mi',
      range: `${formatPacePerMile(threshToday * 1.02).replace(' /mi', '')}–${formatPacePerMile(threshToday * 0.98).replace(' /mi', '')}`,
      baseline: `${formatPacePerMile(fitness.thresholds.runThresholdMps)}`,
      basis: `Based on ${fitness.counts.running} classified running activities`,
      sport: 'running',
    });

    cards.push({
      label: 'Projected 5K / 10K Time',
      value: formatDuration(t5kSec),
      unit: '5K',
      range: `10K est. ${formatDuration(t10kSec)}`,
      baseline: 'Riegel formula (1.06 exponent)',
      basis: 'Threshold pace adjusted by combined CTL/ATL readiness',
      sport: 'running',
    });
  }

  return cards;
}

export function classifyDistanceBucket(label: string): 'short' | 'medium' | 'long' {
  const s = label.toLowerCase();
  if (/long|8\s*\+|8km|8\s*km|10km|10\+|5\s*\+\s*mi/.test(s)) return 'long';
  if (/med|medium|3[\s-]*8|2[\s-]*5\s*mi/.test(s)) return 'medium';
  return 'short';
}

export function classifyGradeBucket(label: string): 'flat' | 'low' | 'medium' | 'steep' {
  const s = label.toLowerCase();
  if (/steep|8\s*\+|8%|>\s*8|10%|12%|hc/.test(s)) return 'steep';
  if (/med|medium|mod|4[\s-]*8|4%|5%|6%|7%/.test(s)) return 'medium';
  if (/low|rolling|1[\s-]*4|2%|3%/.test(s)) return 'low';
  if (/flat|<\s*1|0[\s-]*1|0%|level/.test(s)) return 'flat';
  // Check numeric percentage hints
  const pctMatch = s.match(/(-?\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const g = Number(pctMatch[1]);
    if (g >= 8) return 'steep';
    if (g >= 4) return 'medium';
    if (g >= 1) return 'low';
    return 'flat';
  }
  return 'low';
}

function normalizeDurationKey(rawKey: string | number | null): string | null {
  if (rawKey === null || rawKey === undefined) return null;
  const s = String(rawKey).toLowerCase().replace(/\s+/g, '');
  for (const def of DURATION_DEFS) {
    if (def.aliases.some((a) => s === a.toLowerCase())) {
      return def.key;
    }
  }
  for (const def of DURATION_DEFS) {
    if (def.aliases.some((a) => /[a-z]/i.test(a) && s.includes(a.toLowerCase()))) {
      return def.key;
    }
  }
  const num = toNumber(rawKey);
  if (num !== null) {
    for (const def of DURATION_DEFS) {
      if (Math.abs(num - def.seconds) <= Math.max(1, def.seconds * 0.08)) {
        return def.key;
      }
    }
  }
  return null;
}

export function analyzePowerProgression(
  dataset: ApiDataset,
  weightKg: number,
  selectedBike = 'all'
): PowerProgressionModel {
  const historyByDuration: Record<string, PowerEffortPoint[]> = {};
  for (const def of DURATION_DEFS) historyByDuration[def.key] = [];

  const bikesSet = new Set<string>();
  let hasMmpFallback = false;

  const pp = dataset.powerProfile;
  if (pp) {
    const rows = Array.isArray(pp.data) ? pp.data : Array.isArray(pp.activities) ? pp.activities : [];
    for (const item of rows) {
      const rec = asRecord(item);
      if (!rec) continue;
      const dateKey = parseDateKey(rec.date ?? rec.start_date_local ?? rec.start_date ?? rec.activity_date);
      if (!dateKey) continue;
      const timestamp = dateKeyToTimestamp(dateKey);
      const activityId = asString(rec.activity_id ?? rec.id) ?? (rec.activity_id !== undefined ? String(rec.activity_id) : null);
      const activityName = asString(rec.activity_name ?? rec.name) ?? `Ride ${dateKey}`;
      const bikeName = asString(rec.gear_name ?? rec.bike_name ?? rec.bike);
      if (bikeName) bikesSet.add(bikeName);
      const deviceWatts =
        rec.device_watts === true || rec.device_watts === 1
          ? true
          : rec.device_watts === false || rec.device_watts === 0
            ? false
            : null;

      let foundAny = false;
      for (const def of DURATION_DEFS) {
        for (const alias of def.aliases) {
          if (alias in rec) {
            const val = toNumber(rec[alias]);
            if (val && val > 20 && val < 2500) {
              historyByDuration[def.key].push({
                dateKey,
                timestamp,
                watts: val,
                wkg: weightKg > 0 ? val / weightKg : null,
                activityId,
                activityName,
                bikeName,
                durationKey: def.key,
                deviceWatts,
              });
              foundAny = true;
              break;
            }
          }
        }
      }

      // Check duration + watts single-row format
      if (!foundAny) {
        const dKey = normalizeDurationKey((rec.duration ?? rec.duration_s ?? rec.seconds ?? rec.effort) as string | number | null);
        const w = toNumber(rec.watts ?? rec.power ?? rec.max_watts ?? rec.peak_watts);
        if (dKey && w && w > 20 && w < 2500) {
          historyByDuration[dKey].push({
            dateKey,
            timestamp,
            watts: w,
            wkg: weightKg > 0 ? w / weightKg : null,
            activityId,
            activityName,
            bikeName,
            durationKey: dKey,
            deviceWatts,
          });
        }
      }
    }

    const durationData = asRecord(pp.data);
    if (durationData) {
      for (const [rawDuration, items] of Object.entries(durationData)) {
        const durationKey = normalizeDurationKey(rawDuration);
        if (!durationKey || !Array.isArray(items)) continue;
        for (const item of items) {
          const rec = asRecord(item);
          if (!rec) continue;
          const dateKey = parseDateKey(rec.date ?? rec.start_date_local ?? rec.start_date ?? rec.activity_date);
          const watts = toNumber(rec.value ?? rec.watts ?? rec.power);
          if (!dateKey || watts === null || watts <= 20 || watts >= 2500) continue;
          const bikeName = asString(rec.gear_name ?? rec.bike_name ?? rec.bike);
          if (bikeName) bikesSet.add(bikeName);
          historyByDuration[durationKey].push({
            dateKey,
            timestamp: dateKeyToTimestamp(dateKey),
            watts,
            wkg: weightKg > 0 ? watts / weightKg : null,
            activityId: asString(rec.activity_id ?? rec.id),
            activityName: asString(rec.activity_name ?? rec.name) ?? `Ride ${dateKey}`,
            bikeName,
            durationKey,
            deviceWatts:
              rec.device_watts === true || rec.device_watts === 1
                ? true
                : rec.device_watts === false || rec.device_watts === 0
                  ? false
                  : null,
          });
        }
      }
    }

    // Fallback hydration from mmp_curve_data when primary rows are missing durations
    const mmpRows = Array.isArray(pp.mmp_curve_data) ? pp.mmp_curve_data : [];
    if (mmpRows.length > 0) {
      for (const item of mmpRows) {
        const rec = asRecord(item);
        if (!rec) continue;
        const values = asRecord(rec.values);
        if (values) {
          const dateKey = parseDateKey(rec.date ?? rec.activity_date);
          if (dateKey) {
            for (const [rawDuration, rawWatts] of Object.entries(values)) {
              const dKey = normalizeDurationKey(rawDuration);
              const watts = toNumber(rawWatts);
              if (!dKey || watts === null || watts <= 20 || historyByDuration[dKey].length > 0) continue;
              hasMmpFallback = true;
              const bikeName = asString(rec.gear_name ?? rec.bike_name ?? rec.bike);
              if (bikeName) bikesSet.add(bikeName);
              historyByDuration[dKey].push({
                dateKey,
                timestamp: dateKeyToTimestamp(dateKey),
                watts,
                wkg: weightKg > 0 ? watts / weightKg : null,
                activityId: asString(rec.activity_id ?? rec.id),
                activityName: asString(rec.activity_name ?? rec.name) ?? 'MMP curve peak',
                bikeName,
                durationKey: dKey,
                deviceWatts: null,
              });
            }
          }
          continue;
        }
        const dKey = normalizeDurationKey((rec.duration ?? rec.duration_s ?? rec.seconds ?? rec.label) as string | number | null);
        const w = toNumber(rec.watts ?? rec.max_watts ?? rec.power ?? rec.value);
        if (!dKey || !w || w <= 20) continue;
        if (historyByDuration[dKey].length === 0) {
          hasMmpFallback = true;
          const dateKey = parseDateKey(rec.date ?? rec.activity_date) ?? getTodayLocalDateKey();
          historyByDuration[dKey].push({
            dateKey,
            timestamp: dateKeyToTimestamp(dateKey),
            watts: w,
            wkg: weightKg > 0 ? w / weightKg : null,
            activityId: asString(rec.activity_id ?? rec.id),
            activityName: asString(rec.activity_name ?? rec.name) ?? 'MMP curve peak',
            bikeName: asString(rec.gear_name ?? rec.bike_name),
            durationKey: dKey,
            deviceWatts: null,
          });
        }
      }
    }
  }

  // Filter by bike if requested
  const filteredHistory: Record<string, PowerEffortPoint[]> = {};
  for (const def of DURATION_DEFS) {
    const pts = historyByDuration[def.key]
      .filter((p) => selectedBike === 'all' || (p.bikeName ?? '') === selectedBike)
      .sort((a, b) => a.timestamp - b.timestamp);
    filteredHistory[def.key] = pts;
  }

  // Build cohort curves (Last 90d, Prior 90d, Last 365d, All-Time)
  const todayKey = getTodayLocalDateKey();
  const c90 = dateKeyToTimestamp(addDaysToKey(todayKey, -90));
  const c180 = dateKeyToTimestamp(addDaysToKey(todayKey, -180));
  const c365 = dateKeyToTimestamp(addDaysToKey(todayKey, -365));

  const maxIn = (pts: PowerEffortPoint[]): number | null =>
    pts.length > 0 ? Math.max(...pts.map((p) => p.watts)) : null;

  const cohorts: PowerCohortPoint[] = DURATION_DEFS.map((def) => {
    const pts = filteredHistory[def.key];
    const last90 = maxIn(pts.filter((p) => p.timestamp >= c90));
    const prior90 = maxIn(pts.filter((p) => p.timestamp >= c180 && p.timestamp < c90));
    const last365 = maxIn(pts.filter((p) => p.timestamp >= c365));
    const allTime = maxIn(pts);
    const deltaPct90 = last90 !== null && prior90 !== null && prior90 > 0 ? ((last90 - prior90) / prior90) * 100 : null;
    return {
      durationKey: def.key,
      seconds: def.seconds,
      label: def.label,
      last90,
      prior90,
      last365,
      allTime,
      last90Wkg: last90 !== null && weightKg > 0 ? last90 / weightKg : null,
      prior90Wkg: prior90 !== null && weightKg > 0 ? prior90 / weightKg : null,
      last365Wkg: last365 !== null && weightKg > 0 ? last365 / weightKg : null,
      allTimeWkg: allTime !== null && weightKg > 0 ? allTime / weightKg : null,
      deltaPct90,
    };
  });

  // Trends + 90-day rolling best envelope per duration
  const trendsByDuration: PowerProgressionModel['trendsByDuration'] = {};
  for (const def of DURATION_DEFS) {
    const pts = filteredHistory[def.key];
    const reg = linearRegression(pts.map((p) => ({ timestamp: p.timestamp, value: p.watts })));
    let bestPt: PowerEffortPoint | null = null;
    for (const p of pts) {
      if (!bestPt || p.watts > bestPt.watts) bestPt = p;
    }

    const envelope: { dateKey: string; timestamp: number; watts: number; wkg: number | null }[] = [];
    const seenDates = new Set<string>();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (seenDates.has(p.dateKey)) continue;
      seenDates.add(p.dateKey);
      const winStart = p.timestamp - 90 * DAY_MS;
      let rollingMax = p.watts;
      for (let j = i; j >= 0; j--) {
        if (pts[j].timestamp < winStart) break;
        if (pts[j].watts > rollingMax) rollingMax = pts[j].watts;
      }
      envelope.push({
        dateKey: p.dateKey,
        timestamp: p.timestamp,
        watts: rollingMax,
        wkg: weightKg > 0 ? rollingMax / weightKg : null,
      });
    }

    trendsByDuration[def.key] = {
      slopeWPerMonth: reg?.slopePerMonth ?? null,
      latestBest90: cohorts.find((c) => c.durationKey === def.key)?.last90 ?? null,
      allTimeBest: bestPt?.watts ?? null,
      bestDateKey: bestPt?.dateKey ?? null,
      count: pts.length,
      envelope,
    };
  }

  // Terrain matrix from power-trends-by-gear (filtered by selectedBike) or power-trends
  const cellAgg = new Map<
    string,
    { d: 'short' | 'medium' | 'long'; g: 'flat' | 'low' | 'medium' | 'steep'; wSum: number; wCount: number; trendSum: number; trendW: number; slopeSum: number; slopeW: number }
  >();
  const addCell = (bucketKey: string, rec: ApiRecord) => {
    const d = classifyDistanceBucket(bucketKey);
    const g = classifyGradeBucket(bucketKey);
    const key = `${d}|${g}`;
    const count = Math.max(1, toNumber(rec.count ?? rec.effort_count ?? rec.n) ?? 1);
    const avgW = toNumber(rec.avg_watts ?? rec.average_watts ?? rec.avg_power ?? rec.mean_watts ?? rec.mean_power);
    const trendW = toNumber(rec.predicted_watts ?? rec.latest_trend_watts ?? rec.current_watts ?? avgW);
    const slope = toNumber(rec.slope_per_month ?? rec.slope);
    const cur = cellAgg.get(key) ?? { d, g, wSum: 0, wCount: 0, trendSum: 0, trendW: 0, slopeSum: 0, slopeW: 0 };
    if (avgW !== null && avgW > 20) {
      cur.wSum += avgW * count;
      cur.wCount += count;
    }
    if (trendW !== null && trendW > 20) {
      cur.trendSum += trendW * count;
      cur.trendW += count;
    }
    if (slope !== null && Math.abs(slope) < 200) {
      cur.slopeSum += slope * count;
      cur.slopeW += count;
    }
    cellAgg.set(key, cur);
  };

  const ptGear = dataset.powerTrendsByGear;
  const ptAll = dataset.powerTrends;
  if (ptGear) {
    const bucketEntries = Object.entries(ptGear);
    const hasBucketFormat = bucketEntries.some(([, value]) => asRecord(value)?.gears);
    if (hasBucketFormat) {
      for (const [bucketKey, value] of bucketEntries) {
        const bucket = asRecord(value);
        const gears = asRecord(bucket?.gears);
        if (!bucket || !gears) continue;
        const summary = asRecord(bucket.summary_all);
        const performance = Array.isArray(summary?.performance) ? summary.performance : [];
        for (const [bikeName, gearValue] of Object.entries(gears)) {
          const gear = asRecord(gearValue);
          if (!gear) continue;
          bikesSet.add(bikeName);
          if (selectedBike !== 'all' && bikeName !== selectedBike) continue;
          const summaryRow = performance
            .map(asRecord)
            .find((row) => row && asString(row.gear) === bikeName);
          const efforts = Array.isArray(gear.efforts) ? gear.efforts.map(asRecord).filter((row): row is ApiRecord => row !== null) : [];
          const effortPowers = efforts
            .map((row) => toNumber(row.power ?? row.watts ?? row.avg_watts))
            .filter((watts): watts is number => watts !== null && watts > 20);
          const averagePower =
            toNumber(summaryRow?.average_power) ??
            (effortPowers.length > 0
              ? effortPowers.reduce((sum, watts) => sum + watts, 0) / effortPowers.length
              : null);
          const trendline = Array.isArray(gear.trendline) ? gear.trendline : [];
          const latestTrend = toNumber(trendline[trendline.length - 1]);
          const regression = linearRegression(
            efforts.flatMap((row) => {
              const dateKey = parseDateKey(row.date);
              const watts = toNumber(row.power ?? row.watts ?? row.avg_watts);
              return dateKey && watts !== null ? [{ timestamp: dateKeyToTimestamp(dateKey), value: watts }] : [];
            })
          );
          addCell(bucketKey, {
            avg_watts: averagePower,
            count: efforts.length || undefined,
            latest_trend_watts: latestTrend ?? averagePower,
            slope_per_month: regression?.slopePerMonth,
          });
        }
      }
    } else {
      const byGear =
        asRecord(ptGear.trends_by_gear) ??
        asRecord(ptGear.by_gear) ??
        asRecord(ptGear.gears) ??
        asRecord(ptGear.data) ??
        ptGear;
      for (const [bikeName, gearVal] of Object.entries(byGear)) {
        const gRec = asRecord(gearVal);
        if (!gRec || ['summary', 'status', 'metadata'].includes(bikeName.toLowerCase())) continue;
        bikesSet.add(bikeName);
        if (selectedBike !== 'all' && bikeName !== selectedBike) continue;
        for (const [bucketKey, bVal] of Object.entries(gRec)) {
          const bRec = asRecord(bVal);
          if (bRec) addCell(bucketKey, bRec);
        }
      }
    }
  }
  if (cellAgg.size === 0 && ptAll) {
    const map = asRecord(ptAll.trends) ?? asRecord(ptAll.buckets) ?? asRecord(ptAll.data) ?? ptAll;
    for (const [bucketKey, bVal] of Object.entries(map)) {
      const bRec = asRecord(bVal);
      if (!bRec) continue;
      const monthlyRows = Array.isArray(bRec.data) ? bRec.data.map(asRecord).filter((row): row is ApiRecord => row !== null) : [];
      if (monthlyRows.length > 0) {
        const weighted = monthlyRows.flatMap((row) => {
          const watts = toNumber(row.avg_power ?? row.avg_watts ?? row.average_power);
          const count = toNumber(row.num_efforts ?? row.count) ?? 1;
          return watts !== null ? [{ watts, count }] : [];
        });
        const totalCount = weighted.reduce((sum, row) => sum + row.count, 0);
        const averagePower =
          totalCount > 0
            ? weighted.reduce((sum, row) => sum + row.watts * row.count, 0) / totalCount
            : null;
        addCell(bucketKey, { avg_watts: averagePower, count: totalCount || undefined });
      } else {
        addCell(bucketKey, bRec);
      }
    }
  }

  const distLabels: Record<'short' | 'medium' | 'long', string> = {
    short: 'Short (0–3 km)',
    medium: 'Medium (3–8 km)',
    long: 'Long (8+ km)',
  };
  const gradeLabels: Record<'flat' | 'low' | 'medium' | 'steep', string> = {
    flat: 'Flat',
    low: 'Low',
    medium: 'Medium',
    steep: 'Steep',
  };

  const terrainMatrix: TerrainPowerCell[] = [];
  for (const d of ['short', 'medium', 'long'] as const) {
    for (const g of ['flat', 'low', 'medium', 'steep'] as const) {
      const agg = cellAgg.get(`${d}|${g}`);
      terrainMatrix.push({
        distanceBucket: d,
        gradeBucket: g,
        label: `${distLabels[d]} · ${gradeLabels[g]}`,
        avgWatts: agg && agg.wCount > 0 ? agg.wSum / agg.wCount : null,
        latestTrendWatts: agg && agg.trendW > 0 ? agg.trendSum / agg.trendW : null,
        slopeWPerMonth: agg && agg.slopeW > 0 ? agg.slopeSum / agg.slopeW : null,
        count: agg ? agg.wCount : 0,
      });
    }
  }

  // Hardware power-meter segment progression from /api/v1/actual-power-trends (device_watts = 1)
  const actualSegments: ActualPowerSegmentSeries[] = [];
  let hasDeviceWattsFilter = false;
  const apt = dataset.actualPowerTrends;
  if (apt) {
    const segRows = Array.isArray(apt.segments)
      ? apt.segments
      : Array.isArray(apt.data)
        ? apt.data
        : Array.isArray(apt.items)
          ? apt.items
          : asRecord(apt.data)
            ? Object.entries(asRecord(apt.data)!).map(([segmentName, efforts]) => ({
                segment_name: segmentName,
                efforts,
                device_watts: 1,
              }))
            : [];

    const grouped = new Map<string, ActualPowerSegmentSeries>();
    for (const item of segRows) {
      const rec = asRecord(item);
      if (!rec) continue;
      if (rec.device_watts === 1 || rec.device_watts === true) hasDeviceWattsFilter = true;
      if (rec.device_watts === 0 || rec.device_watts === false) continue;

      const segName = asString(rec.segment_name ?? rec.name ?? rec.segment) ?? 'Segment';
      const bikeName = asString(rec.gear_name ?? rec.bike_name ?? rec.bike) ?? 'All bikes';
      if (selectedBike !== 'all' && bikeName !== 'All bikes' && bikeName !== selectedBike) continue;
      const distM = toNumber(rec.distance ?? rec.distance_m);
      const grade = toNumber(rec.average_grade ?? rec.grade);

      const nestedPoints = Array.isArray(rec.efforts) ? rec.efforts : Array.isArray(rec.data) ? rec.data : Array.isArray(rec.points) ? rec.points : null;
      const key = `${segName}|${bikeName}`;
      const series = grouped.get(key) ?? {
        segmentName: segName,
        distanceLabel: distM ? `${(distM / METERS_PER_MILE).toFixed(2)} mi` : '—',
        gradeLabel: grade !== null ? `${grade.toFixed(1)}%` : '—',
        bikeName,
        points: [],
        slopeWPerMonth: toNumber(rec.slope_per_month ?? rec.slope),
        latestWatts: null,
      };

      if (nestedPoints) {
        for (const pRaw of nestedPoints) {
          const p = asRecord(pRaw);
          if (!p) continue;
          const dateKey = parseDateKey(p.date ?? p.start_date_local ?? p.start_date);
          const watts = toNumber(p.average_watts ?? p.avg_watts ?? p.watts ?? p.power);
          if (!dateKey || watts === null || watts <= 20) continue;
          series.points.push({
            dateKey,
            timestamp: dateKeyToTimestamp(dateKey),
            watts,
            speedMph: toNumber(p.speed_mph ?? p.average_speed_mph) ?? (toNumber(p.speed) ? (toNumber(p.speed) as number) * MPS_TO_MPH : null),
            activityId: asString(p.activity_id ?? p.id),
          });
        }
      } else {
        const dateKey = parseDateKey(rec.date ?? rec.start_date_local ?? rec.start_date);
        const watts = toNumber(rec.average_watts ?? rec.avg_watts ?? rec.watts ?? rec.power);
        if (dateKey && watts !== null && watts > 20) {
          series.points.push({
            dateKey,
            timestamp: dateKeyToTimestamp(dateKey),
            watts,
            speedMph: toNumber(rec.speed_mph ?? rec.average_speed_mph),
            activityId: asString(rec.activity_id ?? rec.id),
          });
        }
      }

      if (series.points.length > 0) {
        grouped.set(key, series);
      }
    }

    for (const series of grouped.values()) {
      series.points.sort((a, b) => a.timestamp - b.timestamp);
      series.latestWatts = series.points[series.points.length - 1]?.watts ?? null;
      if (series.slopeWPerMonth === null) {
        const reg = linearRegression(series.points.map((p) => ({ timestamp: p.timestamp, value: p.watts })));
        series.slopeWPerMonth = reg?.slopePerMonth ?? null;
      }
      actualSegments.push(series);
    }
    actualSegments.sort((a, b) => b.points.length - a.points.length);
  }

  return {
    weightKg,
    bikes: Array.from(bikesSet).sort(),
    cohorts,
    historyByDuration: filteredHistory,
    trendsByDuration,
    terrainMatrix,
    actualSegments: actualSegments.slice(0, 12),
    hasMmpFallback,
    hasDeviceWattsFilter,
  };
}

function extractUsageMap(usagePayload: ApiRecord | null): Map<string, { miles: number | null; rides: number | null }> {
  const map = new Map<string, { miles: number | null; rides: number | null }>();
  if (!usagePayload) return map;

  const consume = (nameRaw: unknown, rec: ApiRecord) => {
    const name = asString(nameRaw);
    if (!name) return;
    const distMiles =
      toNumber(rec.total_miles ?? rec.miles ?? rec.distance_miles) ??
      (toNumber(rec.total_distance_km ?? rec.distance_km) !== null
        ? (toNumber(rec.total_distance_km ?? rec.distance_km) as number) * 0.621371
        : toNumber(rec.distance ?? rec.total_distance) !== null
          ? (toNumber(rec.distance ?? rec.total_distance) as number) / METERS_PER_MILE
          : null);
    const rides = toNumber(rec.ride_count ?? rec.activities_count ?? rec.count ?? rec.rides);
    map.set(name.toLowerCase(), { miles: distMiles, rides });
  };

  const list = Array.isArray(usagePayload.bicycles)
    ? usagePayload.bicycles
    : Array.isArray(usagePayload.chains)
      ? usagePayload.chains
      : Array.isArray(usagePayload.data)
        ? usagePayload.data
        : Array.isArray(usagePayload.items)
          ? usagePayload.items
          : null;

  if (list) {
    for (const item of list) {
      const rec = asRecord(item);
      if (rec) consume(rec.bike_name ?? rec.name ?? rec.bicycle ?? rec.gear_name, rec);
    }
  } else {
    for (const [key, val] of Object.entries(usagePayload)) {
      const rec = asRecord(val);
      if (rec && !['summary', 'status', 'metadata'].includes(key.toLowerCase())) {
        consume(rec.bike_name ?? rec.name ?? key, rec);
      }
    }
  }
  return map;
}

export function extractBackendBikeComparison(payload: ApiRecord | null): BackendBikeComparisonNormalized {
  if (!payload) {
    return { columns: [], rows: [], summaryPairs: [], raw: null };
  }

  let rows: Record<string, unknown>[] = [];
  for (const key of ['comparison', 'bikes', 'data', 'rows', 'results', 'rankings', 'pairwise', 'items']) {
    const val = payload[key];
    if (Array.isArray(val) && val.length > 0 && asRecord(val[0])) {
      rows = val.filter((r): r is ApiRecord => asRecord(r) !== null);
      break;
    }
  }

  if (rows.length === 0) {
    const ranking = asRecord(payload.ranking);
    const allTimeRows = Array.isArray(ranking?.all) ? ranking.all : null;
    const twelveMonthRows = Array.isArray(ranking?.['12m']) ? ranking['12m'] : null;
    const rankingRows = allTimeRows ?? twelveMonthRows;
    if (rankingRows) {
      rows = rankingRows.filter((row): row is ApiRecord => asRecord(row) !== null);
    }
  }

  if (rows.length === 0) {
    const mapEntries: Record<string, unknown>[] = [];
    for (const [key, val] of Object.entries(payload)) {
      const rec = asRecord(val);
      if (rec && !['metadata', 'meta', 'status', 'summary'].includes(key.toLowerCase())) {
        mapEntries.push({ bike: key, ...rec });
      }
    }
    if (mapEntries.length > 0) rows = mapEntries;
  }

  const colSet = new Set<string>();
  for (const row of rows.slice(0, 20)) {
    for (const k of Object.keys(row)) {
      const v = row[k];
      if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) {
        colSet.add(k);
      }
    }
  }

  const summaryPairs: { label: string; value: string }[] = [];
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      summaryPairs.push({ label: k.replace(/_/g, ' '), value: String(v) });
    }
  }

  return {
    columns: Array.from(colSet).slice(0, 10),
    rows: rows.slice(0, 50),
    summaryPairs: summaryPairs.slice(0, 8),
    raw: payload,
  };
}

export function analyzeBikeComparison(
  dataset: ApiDataset,
  flatDefinition: 'strict' | 'rolling' = 'strict',
  distanceFilter: 'all' | 'short' | 'medium' | 'long' = 'all'
): BikeComparisonModel {
  const bikeMap = new Map<string, { bikeName: string; buckets: Map<string, BikeBucketMetric> }>();
  const ensureBike = (name: string) => {
    const key = name.trim();
    const existing = bikeMap.get(key);
    if (existing) return existing;
    const created = { bikeName: key, buckets: new Map<string, BikeBucketMetric>() };
    bikeMap.set(key, created);
    return created;
  };

  // 1. Speed trends by gear
  const st = dataset.speedTrends;
  if (st) {
    const bucketEntries = Object.entries(st);
    const hasBucketFormat = bucketEntries.some(([, value]) => asRecord(value)?.gears);
    if (hasBucketFormat) {
      for (const [bucketKey, value] of bucketEntries) {
        const bucket = asRecord(value);
        const gears = asRecord(bucket?.gears);
        if (!bucket || !gears) continue;
        const summary = asRecord(bucket.summary_all);
        const performance = Array.isArray(summary?.performance) ? summary.performance : [];
        for (const [bikeName, gearValue] of Object.entries(gears)) {
          const gear = asRecord(gearValue);
          if (!gear) continue;
          const efforts = Array.isArray(gear.efforts)
            ? gear.efforts.map(asRecord).filter((row): row is ApiRecord => row !== null)
            : [];
          const summaryRow = performance
            .map(asRecord)
            .find((row) => row && asString(row.gear) === bikeName);
          const speeds = efforts
            .map((row) => toNumber(row.speed ?? row.speed_mph ?? row.average_speed))
            .filter((speed): speed is number => speed !== null && speed > 2);
          const averageSpeed =
            toNumber(summaryRow?.average_speed) ??
            (speeds.length > 0 ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length : null);
          const trendline = Array.isArray(gear.trendline) ? gear.trendline : [];
          const prediction =
            typeof gear.prediction === 'string' ? gear.prediction.match(/-?\d+(?:\.\d+)?/)?.[0] : null;
          const trendSpeed =
            toNumber(prediction) ??
            toNumber(trendline[trendline.length - 1]) ??
            averageSpeed;
          const regression = linearRegression(
            efforts.flatMap((row) => {
              const dateKey = parseDateKey(row.date);
              const speed = toNumber(row.speed ?? row.speed_mph ?? row.average_speed);
              return dateKey && speed !== null ? [{ timestamp: dateKeyToTimestamp(dateKey), value: speed }] : [];
            })
          );
          const watts = efforts
            .map((row) => toNumber(row.watts ?? row.avg_watts ?? row.average_watts))
            .filter((value): value is number => value !== null && value > 20);
          const heartRates = efforts
            .map((row) => toNumber(row.hr ?? row.avg_hr ?? row.average_heartrate))
            .filter((value): value is number => value !== null && value > 0);
          const mean = (values: number[]) =>
            values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
          const distanceGroup = classifyDistanceBucket(bucketKey);
          const gradeGroup = classifyGradeBucket(bucketKey);
          const bike = ensureBike(bikeName);
          bike.buckets.set(bucketKey, {
            bucketKey,
            distanceGroup,
            gradeGroup,
            gradeLabel: gradeGroup,
            avgSpeedMph: averageSpeed,
            trendSpeedMph: trendSpeed,
            slopeMphPerMonth: regression?.slopePerMonth ?? null,
            avgWatts: mean(watts),
            avgHr: mean(heartRates),
            count: Math.max(1, efforts.length),
          });
        }
      }
    } else {
      const byGear = asRecord(st.trends_by_gear) ?? asRecord(st.by_gear) ?? asRecord(st.gears) ?? asRecord(st.data);
      if (byGear) {
        for (const [bikeName, gearVal] of Object.entries(byGear)) {
          const gRec = asRecord(gearVal);
          if (!gRec || ['summary', 'status', 'metadata'].includes(bikeName.toLowerCase())) continue;
          const bike = ensureBike(bikeName);
          for (const [bucketKey, bVal] of Object.entries(gRec)) {
            const bRec = asRecord(bVal);
            if (!bRec) continue;
            const distG = classifyDistanceBucket(bucketKey);
            const gradeG = classifyGradeBucket(bucketKey);
            const avgSpeedMph = toNumber(bRec.avg_speed ?? bRec.mean_speed ?? bRec.average_speed ?? bRec.speed_mph);
            const trendSpeedMph = toNumber(bRec.predicted_speed ?? bRec.current_trend_speed ?? bRec.latest_trend_speed ?? avgSpeedMph);
            const slopeMphPerMonth = toNumber(bRec.slope_per_month ?? bRec.slope);
            const count = Math.max(1, toNumber(bRec.count ?? bRec.effort_count ?? bRec.n) ?? 1);
            bike.buckets.set(bucketKey, {
              bucketKey,
              distanceGroup: distG,
              gradeGroup: gradeG,
              gradeLabel: gradeG,
              avgSpeedMph,
              trendSpeedMph,
              slopeMphPerMonth,
              avgWatts: toNumber(bRec.avg_watts ?? bRec.average_watts ?? bRec.avg_power),
              avgHr: toNumber(bRec.avg_hr ?? bRec.average_heartrate),
              count,
            });
          }
        }
      }
    }
  }

  // 2. Enrich with power-trends-by-gear wattage
  const ptg = dataset.powerTrendsByGear;
  if (ptg) {
    const bucketEntries = Object.entries(ptg);
    const hasBucketFormat = bucketEntries.some(([, value]) => asRecord(value)?.gears);
    if (hasBucketFormat) {
      for (const [bucketKey, value] of bucketEntries) {
        const bucket = asRecord(value);
        const gears = asRecord(bucket?.gears);
        if (!bucket || !gears) continue;
        const summary = asRecord(bucket.summary_all);
        const performance = Array.isArray(summary?.performance) ? summary.performance : [];
        for (const [bikeName, gearValue] of Object.entries(gears)) {
          const gear = asRecord(gearValue);
          if (!gear) continue;
          const efforts = Array.isArray(gear.efforts)
            ? gear.efforts.map(asRecord).filter((row): row is ApiRecord => row !== null)
            : [];
          const summaryRow = performance
            .map(asRecord)
            .find((row) => row && asString(row.gear) === bikeName);
          const powerValues = efforts
            .map((row) => toNumber(row.power ?? row.watts ?? row.avg_watts))
            .filter((watts): watts is number => watts !== null && watts > 20);
          const averagePower =
            toNumber(summaryRow?.average_power) ??
            (powerValues.length > 0
              ? powerValues.reduce((sum, watts) => sum + watts, 0) / powerValues.length
              : null);
          const bike = ensureBike(bikeName);
          const existing = bike.buckets.get(bucketKey);
          if (existing) {
            existing.avgWatts = averagePower;
          } else {
            bike.buckets.set(bucketKey, {
              bucketKey,
              distanceGroup: classifyDistanceBucket(bucketKey),
              gradeGroup: classifyGradeBucket(bucketKey),
              gradeLabel: classifyGradeBucket(bucketKey),
              avgSpeedMph: null,
              trendSpeedMph: null,
              slopeMphPerMonth: null,
              avgWatts: averagePower,
              avgHr: null,
              count: Math.max(1, efforts.length),
            });
          }
        }
      }
    } else {
      const byGear = asRecord(ptg.trends_by_gear) ?? asRecord(ptg.by_gear) ?? asRecord(ptg.gears) ?? asRecord(ptg.data);
      if (byGear) {
        for (const [bikeName, gearVal] of Object.entries(byGear)) {
          const gRec = asRecord(gearVal);
          if (!gRec || ['summary', 'status', 'metadata'].includes(bikeName.toLowerCase())) continue;
          const bike = ensureBike(bikeName);
          for (const [bucketKey, bVal] of Object.entries(gRec)) {
            const bRec = asRecord(bVal);
            if (!bRec) continue;
            const watts = toNumber(bRec.avg_watts ?? bRec.average_watts ?? bRec.avg_power ?? bRec.mean_watts);
            const existing = bike.buckets.get(bucketKey);
            if (existing) {
              if (watts !== null) existing.avgWatts = watts;
            } else {
              bike.buckets.set(bucketKey, {
                bucketKey,
                distanceGroup: classifyDistanceBucket(bucketKey),
                gradeGroup: classifyGradeBucket(bucketKey),
                gradeLabel: classifyGradeBucket(bucketKey),
                avgSpeedMph: toNumber(bRec.avg_speed ?? bRec.speed_mph),
                trendSpeedMph: null,
                slopeMphPerMonth: null,
                avgWatts: watts,
                avgHr: toNumber(bRec.avg_hr ?? bRec.average_heartrate),
                count: Math.max(1, toNumber(bRec.count ?? bRec.effort_count ?? bRec.n) ?? 1),
              });
            }
          }
        }
      }
    }
  }

  // 3. Segment efforts by bike for head-to-head comparison
  const segmentEffortsByBike: BikeComparisonModel['segmentEffortsByBike'] = {};
  const addSegmentEffort = (bikeName: string, rec: ApiRecord, segNameFallback: string) => {
    const segName = asString(rec.segment_name ?? rec.name ?? rec.segment) ?? segNameFallback;
    const dateKey = parseDateKey(rec.date ?? rec.start_date_local ?? rec.start_date) ?? getTodayLocalDateKey();
    const speedMphRaw = toNumber(rec.speed_mph ?? rec.average_speed_mph);
    const speedMpsRaw = toNumber(rec.average_speed ?? rec.speed);
    const distM = toNumber(rec.distance ?? rec.distance_m);
    const timeS = toNumber(rec.elapsed_time ?? rec.moving_time ?? rec.time_s ?? rec.time);
    let speedMph = speedMphRaw;
    if (speedMph === null && speedMpsRaw !== null) {
      speedMph = speedMpsRaw > 28 ? speedMpsRaw * 0.621371 : speedMpsRaw > 14 ? speedMpsRaw : speedMpsRaw * MPS_TO_MPH;
    }
    if (speedMph === null && distM && timeS && timeS > 0) {
      speedMph = (distM / timeS) * MPS_TO_MPH;
    }
    if (speedMph === null || speedMph <= 2 || speedMph >= 45) return;

    const list = segmentEffortsByBike[bikeName] ?? [];
    list.push({
      segmentName: segName,
      dateKey,
      timestamp: dateKeyToTimestamp(dateKey),
      speedMph,
      timeS,
      watts: toNumber(rec.average_watts ?? rec.avg_watts ?? rec.watts),
      hr: toNumber(rec.average_heartrate ?? rec.avg_hr ?? rec.hr),
      distanceM: distM,
      gradePct: toNumber(rec.average_grade ?? rec.grade ?? rec.avg_grade),
    });
    segmentEffortsByBike[bikeName] = list;
    ensureBike(bikeName);
  };

  // From segment-report
  const sr = dataset.segmentReport;
  if (sr) {
    const segList = Array.isArray(sr.segments) ? sr.segments : Array.isArray(sr.data) ? sr.data : Array.isArray(sr.items) ? sr.items : [];
    for (const item of segList) {
      const rec = asRecord(item);
      if (!rec) continue;
      const segName = asString(rec.segment_name ?? rec.name ?? rec.segment) ?? 'Segment';
      const nestedEfforts = Array.isArray(rec.efforts) ? rec.efforts : Array.isArray(rec.records) ? rec.records : null;
      if (nestedEfforts) {
        for (const eRaw of nestedEfforts) {
          const eRec = asRecord(eRaw);
          if (!eRec) continue;
          const bName = asString(eRec.gear_name ?? eRec.bike_name ?? eRec.bike ?? rec.gear_name);
          if (bName) addSegmentEffort(bName, { ...rec, ...eRec }, segName);
        }
      } else {
        const bName = asString(rec.gear_name ?? rec.bike_name ?? rec.bike);
        if (bName) addSegmentEffort(bName, rec, segName);
      }
    }
  }

  // Also check bicycle usage and chain usage for mileage context
  const bikeUsageMap = extractUsageMap(dataset.bicycleUsage);
  const chainUsageMap = extractUsageMap(dataset.chainUsage);

  const weightedMean = (items: { val: number | null; count: number }[]): number | null => {
    let sum = 0;
    let total = 0;
    for (const i of items) {
      if (i.val !== null && Number.isFinite(i.val)) {
        sum += i.val * i.count;
        total += i.count;
      }
    }
    return total > 0 ? sum / total : null;
  };

  const equalMean = (vals: (number | null)[]): number | null => {
    const valid = vals.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => a + b, 0) / valid.length;
  };

  const isFlatBucket = (g: BikeBucketMetric['gradeGroup']) =>
    flatDefinition === 'strict' ? g === 'flat' : g === 'flat' || g === 'low';
  const isClimbBucket = (g: BikeBucketMetric['gradeGroup']) => g === 'medium' || g === 'steep';

  const bikes: BikeSummary[] = [];
  for (const [bikeName, data] of bikeMap.entries()) {
    const buckets = Array.from(data.buckets.values()).filter(
      (b) => distanceFilter === 'all' || b.distanceGroup === distanceFilter
    );
    const flatBuckets = buckets.filter((b) => isFlatBucket(b.gradeGroup));
    const climbBuckets = buckets.filter((b) => isClimbBucket(b.gradeGroup));
    const modClimbBuckets = buckets.filter((b) => b.gradeGroup === 'medium');
    const steepClimbBuckets = buckets.filter((b) => b.gradeGroup === 'steep');

    let overallSpeedMph = weightedMean(buckets.map((b) => ({ val: b.avgSpeedMph, count: b.count })));
    const segEfforts = segmentEffortsByBike[bikeName] ?? [];
    if (overallSpeedMph === null && segEfforts.length > 0) {
      overallSpeedMph = segEfforts.reduce((s, e) => s + e.speedMph, 0) / segEfforts.length;
    }

    let flatSpeedMph = weightedMean(flatBuckets.map((b) => ({ val: b.avgSpeedMph, count: b.count })));
    if (flatSpeedMph === null && segEfforts.length > 0) {
      const fEff = segEfforts.filter((e) => e.gradePct !== null && e.gradePct < (flatDefinition === 'strict' ? 1 : 4));
      if (fEff.length > 0) flatSpeedMph = fEff.reduce((s, e) => s + e.speedMph, 0) / fEff.length;
    }

    let climbSpeedMph = weightedMean(climbBuckets.map((b) => ({ val: b.avgSpeedMph, count: b.count })));
    if (climbSpeedMph === null && segEfforts.length > 0) {
      const cEff = segEfforts.filter((e) => e.gradePct !== null && e.gradePct >= 4);
      if (cEff.length > 0) climbSpeedMph = cEff.reduce((s, e) => s + e.speedMph, 0) / cEff.length;
    }

    const avgWatts = weightedMean(buckets.map((b) => ({ val: b.avgWatts, count: b.count })));
    const flatWatts = weightedMean(flatBuckets.map((b) => ({ val: b.avgWatts, count: b.count })));
    const climbWatts = weightedMean(climbBuckets.map((b) => ({ val: b.avgWatts, count: b.count })));

    const usage = bikeUsageMap.get(bikeName.toLowerCase());
    const chain = chainUsageMap.get(bikeName.toLowerCase());

    bikes.push({
      bikeKey: bikeName.toLowerCase(),
      bikeName,
      isTrainer: TRAINER_BIKE_RE.test(bikeName),
      overallSpeedMph,
      overallEqualMeanMph: equalMean(buckets.map((b) => b.avgSpeedMph)),
      flatSpeedMph,
      flatTrendMph: weightedMean(flatBuckets.map((b) => ({ val: b.trendSpeedMph, count: b.count }))),
      climbSpeedMph,
      moderateClimbMph: weightedMean(modClimbBuckets.map((b) => ({ val: b.avgSpeedMph, count: b.count }))),
      steepClimbMph: weightedMean(steepClimbBuckets.map((b) => ({ val: b.avgSpeedMph, count: b.count }))),
      climbTrendMph: weightedMean(climbBuckets.map((b) => ({ val: b.trendSpeedMph, count: b.count }))),
      avgWatts,
      flatWatts,
      climbWatts,
      efficiencyMphPer100W: overallSpeedMph && avgWatts && avgWatts > 40 ? (overallSpeedMph / avgWatts) * 100 : null,
      flatEfficiency: flatSpeedMph && flatWatts && flatWatts > 40 ? (flatSpeedMph / flatWatts) * 100 : null,
      climbEfficiency: climbSpeedMph && climbWatts && climbWatts > 40 ? (climbSpeedMph / climbWatts) * 100 : null,
      overallSlopeMphPerMonth: weightedMean(buckets.map((b) => ({ val: b.slopeMphPerMonth, count: b.count }))),
      flatSlopeMphPerMonth: weightedMean(flatBuckets.map((b) => ({ val: b.slopeMphPerMonth, count: b.count }))),
      climbSlopeMphPerMonth: weightedMean(climbBuckets.map((b) => ({ val: b.slopeMphPerMonth, count: b.count }))),
      effortCount: buckets.reduce((s, b) => s + b.count, 0) || segEfforts.length,
      flatEffortCount: flatBuckets.reduce((s, b) => s + b.count, 0),
      climbEffortCount: climbBuckets.reduce((s, b) => s + b.count, 0),
      totalMiles: usage?.miles ?? null,
      chainMiles: chain?.miles ?? null,
      rideCount: usage?.rides ?? null,
      buckets,
    });
  }

  bikes.sort((a, b) => (b.overallSpeedMph ?? 0) - (a.overallSpeedMph ?? 0));

  return {
    bikes,
    allBikeNames: bikes.map((b) => b.bikeName),
    segmentEffortsByBike,
    backendComparison: extractBackendBikeComparison(dataset.bikeComparison),
    flatDefinition,
  };
}

export function buildHeadToHeadRows(
  model: BikeComparisonModel,
  bikeA: string,
  bikeB: string
): { rows: HeadToHeadRow[]; winsA: number; winsB: number; ties: number; avgDeltaMph: number | null } {
  const effortsA = model.segmentEffortsByBike[bikeA] ?? [];
  const effortsB = model.segmentEffortsByBike[bikeB] ?? [];

  const groupBySeg = (list: typeof effortsA) => {
    const map = new Map<string, typeof effortsA>();
    for (const e of list) {
      const k = e.segmentName.toLowerCase().trim();
      const arr = map.get(k) ?? [];
      arr.push(e);
      map.set(k, arr);
    }
    return map;
  };

  const mapA = groupBySeg(effortsA);
  const mapB = groupBySeg(effortsB);

  const avgOf = (vals: (number | null)[]): number | null => {
    const valid = vals.filter((v): v is number => v !== null && Number.isFinite(v));
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  };
  const minOf = (vals: (number | null)[]): number | null => {
    const valid = vals.filter((v): v is number => v !== null && Number.isFinite(v) && v > 0);
    return valid.length > 0 ? Math.min(...valid) : null;
  };

  const rows: HeadToHeadRow[] = [];
  let winsA = 0;
  let winsB = 0;
  let ties = 0;

  for (const [key, listA] of mapA.entries()) {
    const listB = mapB.get(key);
    if (!listB || listB.length === 0) continue;

    const speedA = listA.reduce((s, e) => s + e.speedMph, 0) / listA.length;
    const speedB = listB.reduce((s, e) => s + e.speedMph, 0) / listB.length;
    const delta = speedA - speedB;
    const fasterBike: HeadToHeadRow['fasterBike'] = Math.abs(delta) < 0.08 ? 'tie' : delta > 0 ? 'A' : 'B';
    if (fasterBike === 'A') winsA++;
    else if (fasterBike === 'B') winsB++;
    else ties++;

    const sampleGrade = listA.find((e) => e.gradePct !== null)?.gradePct ?? listB.find((e) => e.gradePct !== null)?.gradePct ?? null;
    const sampleDist = listA.find((e) => e.distanceM !== null)?.distanceM ?? listB.find((e) => e.distanceM !== null)?.distanceM ?? null;
    const terrain: HeadToHeadRow['terrain'] =
      sampleGrade === null ? 'rolling' : sampleGrade >= 4 ? 'climbing' : sampleGrade < 1.2 ? 'flat' : 'rolling';

    rows.push({
      segmentName: listA[0].segmentName,
      distanceM: sampleDist,
      gradePct: sampleGrade,
      terrain,
      bikeASpeedMph: speedA,
      bikeBSpeedMph: speedB,
      speedDeltaMph: delta,
      bikeABestTimeS: minOf(listA.map((e) => e.timeS)),
      bikeBBestTimeS: minOf(listB.map((e) => e.timeS)),
      bikeAWatts: avgOf(listA.map((e) => e.watts)),
      bikeBWatts: avgOf(listB.map((e) => e.watts)),
      bikeAHr: avgOf(listA.map((e) => e.hr)),
      bikeBHr: avgOf(listB.map((e) => e.hr)),
      bikeACount: listA.length,
      bikeBCount: listB.length,
      fasterBike,
    });
  }

  rows.sort((a, b) => Math.abs(b.speedDeltaMph) - Math.abs(a.speedDeltaMph));
  const avgDeltaMph = rows.length > 0 ? rows.reduce((s, r) => s + r.speedDeltaMph, 0) / rows.length : null;
  return { rows, winsA, winsB, ties, avgDeltaMph };
}
