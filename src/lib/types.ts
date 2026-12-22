export type ConnectionMode = 'proxy' | 'direct';

export type MainTab = 'fitness' | 'power' | 'bikes';

export type SportKind = 'cycling' | 'running' | 'other';

export interface ConnectionSettings {
  apiBase: string;
  mode: ConnectionMode;
}

export interface ThresholdOverrides {
  eFtpWatts: number | null;
  lthrBpm: number | null;
  runThresholdMps: number | null;
  weightKg: number | null;
}

export interface EndpointStatus {
  key: string;
  path: string;
  label: string;
  state: 'idle' | 'loading' | 'ok' | 'error';
  httpStatus?: number;
  message?: string;
  updatedAt?: string;
  recordCount?: number;
}

// Generic API record shape since live backend payloads can include varying optional fields
export type ApiRecord = Record<string, unknown>;

export interface RawActivitiesState {
  items: ApiRecord[];
  lastLoadedPage: number;
  totalPages: number | null;
  totalCount: number | null;
  hasMoreOlder: boolean;
}

export interface ApiDataset {
  activities: RawActivitiesState;
  powerProfile: ApiRecord | null;
  powerTrends: ApiRecord | null;
  powerTrendsByGear: ApiRecord | null;
  actualPowerTrends: ApiRecord | null;
  speedTrends: ApiRecord | null;
  segmentReport: ApiRecord | null;
  bikeComparison: ApiRecord | null;
  bicycleUsage: ApiRecord | null;
  chainUsage: ApiRecord | null;
}

export interface ClassifiedActivity {
  id: string;
  name: string;
  dateKey: string; // YYYY-MM-DD local
  timestamp: number;
  sport: SportKind;
  classificationSource: 'explicit_type' | 'bike_gear' | 'shoe_gear' | 'name_keyword' | 'power_signal' | 'speed_heuristic' | 'fallback';
  distanceM: number;
  movingTimeS: number;
  elapsedTimeS: number;
  elevationGainM: number;
  avgSpeedMps: number;
  avgWatts: number | null;
  weightedWatts: number | null;
  deviceWatts: boolean;
  avgHr: number | null;
  maxHr: number | null;
  gearId: string | null;
  gearName: string | null;
  trainer: boolean;
  load: number;
  loadMethod: 'power_tss' | 'run_pace_hr' | 'hr_trimp' | 'duration_proxy';
  raw: ApiRecord;
}

export interface DailyLoadPoint {
  dateKey: string;
  timestamp: number;
  cyclingLoad: number;
  runningLoad: number;
  otherLoad: number;
  totalLoad: number;
  ctlCombined: number;
  atlCombined: number;
  tsbCombined: number;
  ctlCycling: number;
  atlCycling: number;
  tsbCycling: number;
  ctlRunning: number;
  atlRunning: number;
  tsbRunning: number;
  activitiesCount: number;
}

export interface DerivedThresholds {
  eFtpWatts: number;
  eFtpSource: 'override' | 'power_profile' | 'activities_estimate' | 'default';
  lthrBpm: number;
  lthrSource: 'override' | 'activities_percentile' | 'default';
  runThresholdMps: number;
  runThresholdSource: 'override' | 'activities_percentile' | 'none';
  weightKg: number;
  weightSource: 'override' | 'power_profile' | 'default';
}

export interface ReadinessSummary {
  label: string;
  tone: 'ready' | 'steady' | 'caution' | 'alert';
  modifier: number; // e.g., 1.02 when fresh, 0.94 when fatigued
  description: string;
}

export interface FitnessModel {
  activities: ClassifiedActivity[];
  dailySeries: DailyLoadPoint[];
  latest: DailyLoadPoint | null;
  thresholds: DerivedThresholds;
  readiness: ReadinessSummary;
  deltas: {
    ctl7d: number | null;
    ctl28d: number | null;
    ctl90d: number | null;
    ctlCycle28d: number | null;
    ctlRun28d: number | null;
  };
  counts: {
    total: number;
    cycling: number;
    running: number;
    other: number;
    bySource: Record<string, number>;
    hasExplicitType: boolean;
  };
  volume30d: {
    cyclingHours: number;
    runningHours: number;
    cyclingMiles: number;
    runningMiles: number;
    cyclingLoad: number;
    runningLoad: number;
  };
  todayDateKey: string;
}

export interface PredictedMetric {
  label: string;
  value: string;
  unit: string;
  range: string;
  baseline: string;
  basis: string;
  sport: 'cycling' | 'running' | 'combined';
}

export interface PowerEffortPoint {
  dateKey: string;
  timestamp: number;
  watts: number;
  wkg: number | null;
  activityId: string | null;
  activityName: string;
  bikeName: string | null;
  durationKey: string;
  deviceWatts: boolean | null;
}

export interface PowerCohortPoint {
  durationKey: string;
  seconds: number;
  label: string;
  last90: number | null;
  prior90: number | null;
  last365: number | null;
  allTime: number | null;
  last90Wkg: number | null;
  prior90Wkg: number | null;
  last365Wkg: number | null;
  allTimeWkg: number | null;
  deltaPct90: number | null;
}

export interface TerrainPowerCell {
  distanceBucket: 'short' | 'medium' | 'long';
  gradeBucket: 'flat' | 'low' | 'medium' | 'steep';
  label: string;
  avgWatts: number | null;
  latestTrendWatts: number | null;
  slopeWPerMonth: number | null;
  count: number;
}

export interface ActualPowerSegmentSeries {
  segmentName: string;
  distanceLabel: string;
  gradeLabel: string;
  bikeName: string;
  points: {
    dateKey: string;
    timestamp: number;
    watts: number;
    speedMph: number | null;
    activityId: string | null;
  }[];
  slopeWPerMonth: number | null;
  latestWatts: number | null;
}

export interface PowerProgressionModel {
  weightKg: number;
  bikes: string[];
  cohorts: PowerCohortPoint[];
  historyByDuration: Record<string, PowerEffortPoint[]>;
  trendsByDuration: Record<string, {
    slopeWPerMonth: number | null;
    latestBest90: number | null;
    allTimeBest: number | null;
    bestDateKey: string | null;
    count: number;
    envelope: { dateKey: string; timestamp: number; watts: number; wkg: number | null }[];
  }>;
  terrainMatrix: TerrainPowerCell[];
  actualSegments: ActualPowerSegmentSeries[];
  hasMmpFallback: boolean;
  hasDeviceWattsFilter: boolean;
}

export interface BikeBucketMetric {
  bucketKey: string;
  distanceGroup: 'short' | 'medium' | 'long';
  gradeGroup: 'flat' | 'low' | 'medium' | 'steep';
  gradeLabel: string;
  avgSpeedMph: number | null;
  trendSpeedMph: number | null;
  slopeMphPerMonth: number | null;
  avgWatts: number | null;
  avgHr: number | null;
  count: number;
}

export interface BikeSummary {
  bikeKey: string;
  bikeName: string;
  isTrainer: boolean;
  overallSpeedMph: number | null;
  overallEqualMeanMph: number | null;
  flatSpeedMph: number | null;
  flatTrendMph: number | null;
  climbSpeedMph: number | null;
  moderateClimbMph: number | null;
  steepClimbMph: number | null;
  climbTrendMph: number | null;
  avgWatts: number | null;
  flatWatts: number | null;
  climbWatts: number | null;
  efficiencyMphPer100W: number | null;
  flatEfficiency: number | null;
  climbEfficiency: number | null;
  overallSlopeMphPerMonth: number | null;
  flatSlopeMphPerMonth: number | null;
  climbSlopeMphPerMonth: number | null;
  effortCount: number;
  flatEffortCount: number;
  climbEffortCount: number;
  totalMiles: number | null;
  chainMiles: number | null;
  rideCount: number | null;
  buckets: BikeBucketMetric[];
}

export interface HeadToHeadRow {
  segmentName: string;
  distanceM: number | null;
  gradePct: number | null;
  terrain: 'flat' | 'climbing' | 'rolling';
  bikeASpeedMph: number;
  bikeBSpeedMph: number;
  speedDeltaMph: number; // A - B
  bikeABestTimeS: number | null;
  bikeBBestTimeS: number | null;
  bikeAWatts: number | null;
  bikeBWatts: number | null;
  bikeAHr: number | null;
  bikeBHr: number | null;
  bikeACount: number;
  bikeBCount: number;
  fasterBike: 'A' | 'B' | 'tie';
}

export interface BackendBikeComparisonNormalized {
  columns: string[];
  rows: Record<string, unknown>[];
  summaryPairs: { label: string; value: string }[];
  raw: ApiRecord | null;
}

export interface BikeComparisonModel {
  bikes: BikeSummary[];
  allBikeNames: string[];
  segmentEffortsByBike: Record<string, {
    segmentName: string;
    dateKey: string;
    timestamp: number;
    speedMph: number;
    timeS: number | null;
    watts: number | null;
    hr: number | null;
    distanceM: number | null;
    gradePct: number | null;
  }[]>;
  backendComparison: BackendBikeComparisonNormalized;
  flatDefinition: 'strict' | 'rolling';
}
