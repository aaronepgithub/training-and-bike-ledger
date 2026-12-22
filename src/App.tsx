import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeBikeComparison,
  analyzePowerProgression,
  buildFitnessModel,
  buildTodayPredictions,
} from './lib/analytics';
import { DEFAULT_API_BASE, extractArrayFromResponse, FitnessApiClient, IS_STATIC_DEPLOYMENT } from './lib/api';
import type {
  ApiDataset,
  ApiRecord,
  ClassifiedActivity,
  ConnectionSettings,
  EndpointStatus,
  MainTab,
  ThresholdOverrides,
} from './lib/types';
import { ActivityDrawer } from './components/ActivityDrawer';
import { BikesView } from './components/BikesView';
import { FitnessView } from './components/FitnessView';
import { PowerView } from './components/PowerView';
import { SettingsModal } from './components/SettingsModal';

const SETTINGS_STORAGE_KEY = 'tbl_connection_settings_v1';
const OVERRIDES_STORAGE_KEY = 'tbl_threshold_overrides_v1';

function loadStoredSettings(): ConnectionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ConnectionSettings>;
      if (parsed.apiBase && (parsed.mode === 'proxy' || parsed.mode === 'direct')) {
        return { apiBase: parsed.apiBase, mode: IS_STATIC_DEPLOYMENT ? 'direct' : parsed.mode };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { apiBase: DEFAULT_API_BASE, mode: IS_STATIC_DEPLOYMENT ? 'direct' : 'proxy' };
}

function loadStoredOverrides(): ThresholdOverrides {
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThresholdOverrides>;
      return {
        eFtpWatts: typeof parsed.eFtpWatts === 'number' ? parsed.eFtpWatts : null,
        lthrBpm: typeof parsed.lthrBpm === 'number' ? parsed.lthrBpm : null,
        runThresholdMps: typeof parsed.runThresholdMps === 'number' ? parsed.runThresholdMps : null,
        weightKg: typeof parsed.weightKg === 'number' ? parsed.weightKg : null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { eFtpWatts: null, lthrBpm: null, runThresholdMps: null, weightKg: null };
}

const EMPTY_DATASET: ApiDataset = {
  activities: { items: [], lastLoadedPage: 0, totalPages: null, totalCount: null, hasMoreOlder: false },
  powerProfile: null,
  powerTrends: null,
  powerTrendsByGear: null,
  actualPowerTrends: null,
  speedTrends: null,
  segmentReport: null,
  bikeComparison: null,
  bicycleUsage: null,
  chainUsage: null,
};

const INITIAL_STATUSES: EndpointStatus[] = [
  { key: 'activities', path: '/api/v1/activities', label: 'Activities', state: 'idle' },
  { key: 'powerProfile', path: '/api/v1/power-profile', label: 'Power Profile', state: 'idle' },
  { key: 'powerTrends', path: '/api/v1/power-trends', label: 'Power Trends', state: 'idle' },
  { key: 'powerTrendsByGear', path: '/api/v1/power-trends-by-gear', label: 'Power by Gear', state: 'idle' },
  { key: 'actualPowerTrends', path: '/api/v1/actual-power-trends', label: 'Actual Power Segments', state: 'idle' },
  { key: 'speedTrends', path: '/api/v1/speed-trends', label: 'Speed Trends', state: 'idle' },
  { key: 'segmentReport', path: '/api/v1/segment-report', label: 'Segment Report', state: 'idle' },
  { key: 'bikeComparison', path: '/api/v1/bike-comparison', label: 'Bike Comparison', state: 'idle' },
  { key: 'bicycleUsage', path: '/api/v1/bicycle-usage', label: 'Bicycle Usage', state: 'idle' },
  { key: 'chainUsage', path: '/api/v1/chain-usage', label: 'Chain Usage', state: 'idle' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('fitness');
  const [settings, setSettings] = useState<ConnectionSettings>(loadStoredSettings);
  const [overrides, setOverrides] = useState<ThresholdOverrides>(loadStoredOverrides);
  const [dataset, setDataset] = useState<ApiDataset>(EMPTY_DATASET);
  const [statuses, setStatuses] = useState<EndpointStatus[]>(INITIAL_STATUSES);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshingBackend, setRefreshingBackend] = useState(false);

  // Power tab filter
  const [powerBike, setPowerBike] = useState('all');

  // Bike tab filters
  const [flatDefinition, setFlatDefinition] = useState<'strict' | 'rolling'>('strict');
  const [bikeDistanceFilter, setBikeDistanceFilter] = useState<'all' | 'short' | 'medium' | 'long'>('all');

  // Activity drawer state
  const [drawerActivityId, setDrawerActivityId] = useState<string | null>(null);
  const [drawerSummary, setDrawerSummary] = useState<ClassifiedActivity | null>(null);
  const [drawerDetail, setDrawerDetail] = useState<ApiRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const clientRef = useRef<FitnessApiClient>(new FitnessApiClient(settings));

  const updateStatus = useCallback((key: string, patch: Partial<EndpointStatus>) => {
    setStatuses((prev) => prev.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  }, []);

  const loadAll = useCallback(
    async (bypassCache = false, activeSettings?: ConnectionSettings) => {
      const target = activeSettings ?? settings;
      clientRef.current.updateSettings(target);
      if (bypassCache) clientRef.current.clearCache();

      setStatuses(INITIAL_STATUSES.map((s) => ({ ...s, state: 'loading', message: undefined })));

      const client = clientRef.current;

      const runEndpoint = async (
        key: Exclude<keyof ApiDataset, 'activities'>,
        fn: () => ReturnType<FitnessApiClient['fetchPowerProfile']>
      ) => {
        const res = await fn();
        if (res.ok && res.data) {
          setDataset((prev) => ({ ...prev, [key]: res.data }));
          const count = extractArrayFromResponse(res.data).length;
          updateStatus(key, {
            state: 'ok',
            httpStatus: res.status,
            recordCount: count > 0 ? count : undefined,
            updatedAt: new Date().toLocaleTimeString(),
          });
        } else {
          updateStatus(key, {
            state: 'error',
            httpStatus: res.status,
            message: res.error,
          });
        }
      };

      const loadActivities = async () => {
        const res = await client.fetchActivitiesRange({
          startPage: 1,
          maxPages: 6,
          perPage: 100,
          cutoffDays: 400,
          bypassCache,
        });
        if (res.ok && res.data) {
          setDataset((prev) => ({ ...prev, activities: res.data! }));
          updateStatus('activities', {
            state: 'ok',
            httpStatus: res.status,
            recordCount: res.data.items.length,
            updatedAt: new Date().toLocaleTimeString(),
          });
        } else {
          updateStatus('activities', {
            state: 'error',
            httpStatus: res.status,
            message: res.error,
          });
        }
      };

      // Fetch read-only analytics endpoints progressively in parallel
      await Promise.allSettled([
        loadActivities(),
        runEndpoint('powerProfile', () => client.fetchPowerProfile(bypassCache)),
        runEndpoint('speedTrends', () => client.fetchSpeedTrends(bypassCache)),
        runEndpoint('powerTrends', () => client.fetchPowerTrends(bypassCache)),
        runEndpoint('powerTrendsByGear', () => client.fetchPowerTrendsByGear(bypassCache)),
        runEndpoint('actualPowerTrends', () => client.fetchActualPowerTrends(bypassCache)),
        runEndpoint('segmentReport', () => client.fetchSegmentReport(bypassCache)),
        runEndpoint('bikeComparison', () => client.fetchBikeComparison(false)),
        runEndpoint('bicycleUsage', () => client.fetchBicycleUsage(bypassCache)),
        runEndpoint('chainUsage', () => client.fetchChainUsage(bypassCache)),
      ]);
    },
    [settings, updateStatus]
  );

  // Initial startup load
  useEffect(() => {
    void loadAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist user overrides
  const handleChangeOverrides = (next: ThresholdOverrides) => {
    setOverrides(next);
    try {
      localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveSettings = (next: ConnectionSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setDataset(EMPTY_DATASET);
    void loadAll(true, next);
  };

  const handleTestConnection = async (candidate: ConnectionSettings) => {
    const tempClient = new FitnessApiClient(candidate);
    return tempClient.testConnection();
  };

  const handleLoadOlderActivities = async () => {
    if (loadingOlder || !dataset.activities.hasMoreOlder) return;
    setLoadingOlder(true);
    const res = await clientRef.current.fetchActivitiesRange({
      existing: dataset.activities,
      startPage: dataset.activities.lastLoadedPage + 1,
      maxPages: 5,
      perPage: 100,
    });
    if (res.ok && res.data) {
      setDataset((prev) => ({ ...prev, activities: res.data! }));
      updateStatus('activities', {
        state: 'ok',
        recordCount: res.data.items.length,
        updatedAt: new Date().toLocaleTimeString(),
      });
    }
    setLoadingOlder(false);
  };

  const handleRefreshBackendComparison = async () => {
    setRefreshingBackend(true);
    updateStatus('bikeComparison', { state: 'loading', message: undefined });
    const res = await clientRef.current.fetchBikeComparison(true);
    if (res.ok && res.data) {
      setDataset((prev) => ({ ...prev, bikeComparison: res.data }));
      updateStatus('bikeComparison', {
        state: 'ok',
        httpStatus: res.status,
        recordCount: extractArrayFromResponse(res.data).length || undefined,
        updatedAt: new Date().toLocaleTimeString(),
      });
    } else {
      updateStatus('bikeComparison', {
        state: 'error',
        httpStatus: res.status,
        message: res.error,
      });
    }
    setRefreshingBackend(false);
  };

  const openActivityById = useCallback(
    async (activityId: string, summaryMatch?: ClassifiedActivity | null) => {
      setDrawerActivityId(activityId);
      setDrawerSummary(summaryMatch ?? null);
      setDrawerDetail(null);
      setDrawerError(null);
      setDrawerLoading(true);
      const res = await clientRef.current.fetchActivityDetail(activityId);
      if (res.ok && res.data) {
        setDrawerDetail(res.data);
      } else {
        setDrawerError(res.error ?? 'Could not load detailed activity record.');
      }
      setDrawerLoading(false);
    },
    []
  );

  // Derived analytics models
  const fitnessModel = useMemo(() => buildFitnessModel(dataset, overrides), [dataset, overrides]);
  const powerModel = useMemo(
    () => analyzePowerProgression(dataset, fitnessModel.thresholds.weightKg, powerBike),
    [dataset, fitnessModel.thresholds.weightKg, powerBike]
  );
  const predictions = useMemo(
    () => buildTodayPredictions(fitnessModel, powerModel, dataset),
    [fitnessModel, powerModel, dataset]
  );
  const bikeModel = useMemo(
    () => analyzeBikeComparison(dataset, flatDefinition, bikeDistanceFilter),
    [dataset, flatDefinition, bikeDistanceFilter]
  );

  const statusByKey = useCallback(
    (key: string): EndpointStatus =>
      statuses.find((s) => s.key === key) ?? { key, path: '', label: key, state: 'idle' },
    [statuses]
  );

  const navItems: { key: MainTab; label: string }[] = [
    { key: 'fitness', label: 'Fitness & Today' },
    { key: 'power', label: 'Power Progression' },
    { key: 'bikes', label: 'Bike Comparison' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6F7] text-[#14191F]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#DDE1E6]">
        <div className="max-w-[1320px] h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('fitness');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-[#14191F] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Training Ledger
          </a>

          <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Primary sections">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1C4E78] text-[#14191F]'
                      : 'border-transparent text-[#46505C] hover:text-[#14191F]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-4 py-2 text-xs font-medium text-white bg-[#14191F] hover:bg-[#2A333D] transition-colors whitespace-nowrap shrink-0"
          >
            Data Source
          </button>
        </div>
      </header>

      {/* Mobile section switcher */}
      <nav className="md:hidden bg-white border-b border-[#DDE1E6] px-4 flex items-center gap-5 overflow-x-auto" aria-label="Mobile sections">
        {navItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                active ? 'border-[#1C4E78] text-[#14191F]' : 'border-transparent text-[#46505C]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
        {activeTab === 'fitness' && (
          <FitnessView
            fitness={fitnessModel}
            predictions={predictions}
            overrides={overrides}
            onChangeOverrides={handleChangeOverrides}
            activitiesStatus={statusByKey('activities')}
            hasMoreOlder={dataset.activities.hasMoreOlder}
            loadingOlder={loadingOlder}
            onLoadOlder={handleLoadOlderActivities}
            onSelectActivity={(act) => void openActivityById(act.id, act)}
            onOpenSettings={() => setSettingsOpen(true)}
            onReloadAll={() => void loadAll(true)}
          />
        )}

        {activeTab === 'power' && (
          <PowerView
            model={powerModel}
            selectedBike={powerBike}
            onChangeBike={setPowerBike}
            powerStatus={statusByKey('powerProfile')}
            onSelectActivityId={(id) => {
              const found = fitnessModel.activities.find((a) => a.id === id) ?? null;
              void openActivityById(id, found);
            }}
          />
        )}

        {activeTab === 'bikes' && (
          <BikesView
            model={bikeModel}
            flatDefinition={flatDefinition}
            onChangeFlatDefinition={setFlatDefinition}
            distanceFilter={bikeDistanceFilter}
            onChangeDistanceFilter={setBikeDistanceFilter}
            speedStatus={statusByKey('speedTrends')}
            backendCompStatus={statusByKey('bikeComparison')}
            refreshingBackend={refreshingBackend}
            onRefreshBackendComparison={() => void handleRefreshBackendComparison()}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#DDE1E6] bg-white">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#66707C]">
          <span>Training &amp; Bike Ledger · Read-only analytics client</span>
          <span className="font-num truncate">{settings.apiBase}</span>
        </div>
      </footer>

      <ActivityDrawer
        activityId={drawerActivityId}
        summary={drawerSummary}
        detail={drawerDetail}
        loading={drawerLoading}
        error={drawerError}
        onClose={() => setDrawerActivityId(null)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        statuses={statuses}
        onClose={() => setSettingsOpen(false)}
        onSaveAndReload={handleSaveSettings}
        onTestConnection={handleTestConnection}
      />
    </div>
  );
}
