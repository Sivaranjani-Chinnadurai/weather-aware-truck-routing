import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ListChecks,
  Loader2,
  LogOut,
  Map as MapIcon,
  Route,
  SlidersHorizontal,
  Truck,
  UserCircle2,
} from 'lucide-react';
import {
  fetchDriverProfile,
  getStoredToken,
  logoutDriver,
  saveDriverTrip,
  setStoredToken,
} from './api/auth';
import { analyzeTruckRoutes } from './api/client';
import { CheckpointList } from './components/CheckpointList';
import { ForecastSlider } from './components/ForecastSlider';
import { LoginPage } from './components/LoginPage';
import { ProfilePage } from './components/ProfilePage';
import { RegisterPage } from './components/RegisterPage';
import { RiskLegendModal } from './components/RiskLegendModal';
import { RouteCard } from './components/RouteCard';
import { RouteMap } from './components/RouteMap';
import { TripForm, type TripPreset } from './components/TripForm';
import type { DriverUser, SavedTrip } from './types/auth';
import type {
  AnalyzeRoutesResponse,
  Checkpoint,
  EndpointCoords,
  HeatmapMetric,
  SampleIntervalMiles,
} from './types/routing';

type AppPage = 'map' | 'login' | 'register' | 'profile';

function getPageFromPath(pathname: string): AppPage {
  if (pathname === '/login') return 'login';
  if (pathname === '/register') return 'register';
  if (pathname === '/profile') return 'profile';
  return 'map';
}

export function App() {
  const [page, setPage] = useState<AppPage>(() => getPageFromPath(window.location.pathname));

  // Auth & Profile state
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<DriverUser | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(() => Boolean(getStoredToken()));
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [savingTrip, setSavingTrip] = useState(false);
  const [tripSavedFlash, setTripSavedFlash] = useState(false);

  // Trip planner state (starts clean with no forced default load or departure time)
  const [originText, setOriginText] = useState('');
  const [destinationText, setDestinationText] = useState('');
  const [originCoords, setOriginCoords] = useState<EndpointCoords | null>(null);
  const [destinationCoords, setDestinationCoords] = useState<EndpointCoords | null>(null);
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [loadWeightLb, setLoadWeightLb] = useState('');
  const [sampleInterval, setSampleInterval] = useState<SampleIntervalMiles>(25);

  const [analysis, setAnalysis] = useState<AnalyzeRoutesResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<Checkpoint | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'routes' | 'checkpoints'>('routes');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [formExpanded, setFormExpanded] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);

  // 0-48h Forecast Heatmap controls
  const [sliderHour, setSliderHour] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [heatmapMetric, setHeatmapMetric] = useState<HeatmapMetric>('risk');

  const activeRequestRef = useRef<AbortController | null>(null);

  const navigate = useCallback((nextPage: AppPage) => {
    const path = nextPage === 'map' ? '/' : `/${nextPage}`;
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setPage(nextPage);
  }, []);

  useEffect(() => {
    const onPopState = () => setPage(getPageFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate authenticated driver profile on startup
  useEffect(() => {
    if (!authToken) {
      setUser(null);
      setSavedTrips([]);
      setCheckingSession(false);
      return;
    }
    let cancelled = false;
    setCheckingSession(true);
    fetchDriverProfile(authToken)
      .then((res) => {
        if (cancelled) return;
        setUser(res.user);
        setSavedTrips(res.saved_trips);
      })
      .catch(() => {
        if (cancelled) return;
        setStoredToken(null);
        setAuthToken(null);
        setUser(null);
        setSavedTrips([]);
      })
      .finally(() => {
        if (!cancelled) setCheckingSession(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  const runAnalysis = useCallback(
    async (params: {
      origin: string;
      destination: string;
      origin_coords: EndpointCoords | null;
      destination_coords: EndpointCoords | null;
      departureLocalStr: string;
      weight: number;
      interval: SampleIntervalMiles;
    }) => {
      activeRequestRef.current?.abort();
      const controller = new AbortController();
      activeRequestRef.current = controller;

      setLoading(true);
      setError(null);
      setIsPlaying(false);
      setTripSavedFlash(false);

      const parsedDate = new Date(params.departureLocalStr);
      if (!params.departureLocalStr || Number.isNaN(parsedDate.getTime())) {
        setLoading(false);
        setError('Please select a valid departure date and time.');
        return;
      }

      try {
        const res = await analyzeTruckRoutes(
          {
            origin: params.origin,
            destination: params.destination,
            origin_coords: params.origin_coords,
            destination_coords: params.destination_coords,
            departure_time: parsedDate.toISOString(),
            load_weight_lb: params.weight,
            sample_interval_miles: params.interval,
          },
          controller.signal
        );

        setAnalysis(res);
        setSelectedRouteId(res.routes[0]?.route_id ?? null);
        setSelectedCheckpoint(null);
        setSliderHour(0);
        setShowHeatmap(true);
        setSidebarTab('routes');
        setFormExpanded(false);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Failed to analyze routes.');
        }
      } finally {
        if (activeRequestRef.current === controller) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Play/Pause 0-48h forecast animation
  useEffect(() => {
    if (!isPlaying || !analysis?.heatmap?.frames?.length) return;
    const maxHour = analysis.heatmap.frames.length - 1;
    const timer = window.setInterval(() => {
      setSliderHour((prev) => (prev >= maxHour ? 0 : prev + 1));
    }, 320);
    return () => window.clearInterval(timer);
  }, [isPlaying, analysis]);

  const selectedRoute = useMemo(() => {
    if (!analysis) return undefined;
    return analysis.routes.find((r) => r.route_id === selectedRouteId) ?? analysis.routes[0];
  }, [analysis, selectedRouteId]);

  const handleAuthSuccess = (token: string, loggedInUser: DriverUser) => {
    setStoredToken(token);
    setAuthToken(token);
    setUser(loggedInUser);
    setCheckingSession(false);
    navigate('map');
  };

  const handleLogout = async () => {
    if (authToken) {
      await logoutDriver(authToken);
    }
    activeRequestRef.current?.abort();
    setStoredToken(null);
    setAuthToken(null);
    setUser(null);
    setSavedTrips([]);
    setAnalysis(null);
    setError(null);
    navigate('login');
  };

  const handleSaveCurrentTrip = async () => {
    if (!authToken || !analysis) return;
    const rec = analysis.routes[0];
    setSavingTrip(true);
    try {
      const saved = await saveDriverTrip(authToken, {
        origin_label: analysis.origin.label,
        origin_lat: analysis.origin.lat,
        origin_lng: analysis.origin.lng,
        destination_label: analysis.destination.label,
        destination_lat: analysis.destination.lat,
        destination_lng: analysis.destination.lng,
        load_weight_lb: Math.round(analysis.load_weight_lb),
        sample_interval_miles: analysis.sample_interval_miles,
        recommended_corridor: rec?.corridor_label || '',
        recommended_risk_level: rec?.summary.max_risk_level || '',
        distance_miles: rec?.summary.distance_miles || 0,
        duration_seconds: rec?.summary.duration_seconds || 0,
      });
      setSavedTrips((prev) => [saved, ...prev]);
      setTripSavedFlash(true);
      window.setTimeout(() => setTripSavedFlash(false), 2500);
    } catch (err) {
      setError((err as Error).message || 'Failed to save trip.');
    } finally {
      setSavingTrip(false);
    }
  };

  const handleLoadSavedTrip = (trip: SavedTrip) => {
    const origCoords = { lat: trip.origin_lat, lng: trip.origin_lng, label: trip.origin_label };
    const destCoords = {
      lat: trip.destination_lat,
      lng: trip.destination_lng,
      label: trip.destination_label,
    };
    setOriginText(trip.origin_label);
    setOriginCoords(origCoords);
    setDestinationText(trip.destination_label);
    setDestinationCoords(destCoords);
    setLoadWeightLb(String(trip.load_weight_lb));
    setSampleInterval(trip.sample_interval_miles);
    setFormExpanded(true);
    navigate('map');
    if (departureDate && departureTime) {
      runAnalysis({
        origin: trip.origin_label,
        destination: trip.destination_label,
        origin_coords: origCoords,
        destination_coords: destCoords,
        departureLocalStr: `${departureDate}T${departureTime}`,
        weight: trip.load_weight_lb,
        interval: trip.sample_interval_miles,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericWeight = Number(loadWeightLb);
    if (loadWeightLb.trim() === '' || Number.isNaN(numericWeight) || numericWeight < 0) {
      setError('Please enter a valid load weight in pounds.');
      return;
    }
    if (!departureDate || !departureTime) {
      setError('Please select both a departure date and departure time.');
      return;
    }
    runAnalysis({
      origin: originText,
      destination: destinationText,
      origin_coords: originCoords,
      destination_coords: destinationCoords,
      departureLocalStr: `${departureDate}T${departureTime}`,
      weight: numericWeight,
      interval: sampleInterval,
    });
  };

  // Selecting a preset only populates Origin & Destination; user clicks Analyze explicitly
  const handleApplyPreset = (preset: TripPreset) => {
    setOriginText(preset.origin);
    setOriginCoords(preset.originCoords);
    setDestinationText(preset.destination);
    setDestinationCoords(preset.destinationCoords);
    setError(null);
  };

  const handleQuickIntervalSwitch = (interval: SampleIntervalMiles) => {
    setSampleInterval(interval);
    const numericWeight = Number(loadWeightLb);
    if (analysis && departureDate && departureTime && loadWeightLb !== '' && !Number.isNaN(numericWeight)) {
      runAnalysis({
        origin: originText,
        destination: destinationText,
        origin_coords: originCoords,
        destination_coords: destinationCoords,
        departureLocalStr: `${departureDate}T${departureTime}`,
        weight: numericWeight,
        interval,
      });
    }
  };

  const handleSwapEndpoints = () => {
    setOriginText(destinationText);
    setOriginCoords(destinationCoords);
    setDestinationText(originText);
    setDestinationCoords(originCoords);
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F3F6F9] text-slate-700">
        <Loader2 className="h-8 w-8 animate-spin text-[#0B3A4A]" />
        <p className="mt-3 text-xs font-semibold text-slate-500">Loading driver session...</p>
      </div>
    );
  }

  if (!user) {
    if (page === 'register') {
      return (
        <RegisterPage
          onSuccess={handleAuthSuccess}
          onGoLogin={() => navigate('login')}
        />
      );
    }
    return (
      <LoginPage
        onSuccess={handleAuthSuccess}
        onGoRegister={() => navigate('register')}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F3F6F9] text-slate-900">
      {/* Global Spotter Top Navbar */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between bg-[#0B3A4A] px-4 text-white shadow-sm">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('map')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
              <Truck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-white">
                Spotter RouteShield
              </div>
              <div className="hidden text-[10px] font-medium text-teal-100/80 sm:block">
                Weather-Aware Truck Routing
              </div>
            </div>
          </button>

          <nav className="flex items-center gap-1 border-l border-white/15 pl-3 sm:pl-4">
            <button
              type="button"
              onClick={() => navigate('map')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                page === 'map'
                  ? 'bg-white/20 text-white'
                  : 'text-teal-100/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Route Map
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Rules</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(page === 'profile' ? 'map' : 'profile')}
            title="View Profile & Saved Corridors"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold text-white transition ${
              page === 'profile'
                ? 'border-white/50 bg-white/25'
                : 'border-white/25 bg-white/15 hover:bg-white/25'
            }`}
          >
            <UserCircle2 className="h-4 w-4 text-emerald-300" />
            <span className="max-w-[120px] truncate">{user.full_name || user.username}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500/80"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Profile Page View vs Main Route Map Home View */}
      {page === 'profile' && authToken ? (
        <ProfilePage
          token={authToken}
          user={user}
          savedTrips={savedTrips}
          onProfileUpdated={(updatedUser, updatedTrips) => {
            setUser(updatedUser);
            setSavedTrips(updatedTrips);
          }}
          onDeleteTripLocally={(tripId) =>
            setSavedTrips((prev) => prev.filter((t) => t.id !== tripId))
          }
          onLoadSavedTrip={handleLoadSavedTrip}
          onBackToMap={() => navigate('map')}
          onLogout={handleLogout}
        />
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          {/* Left Dispatch Sidebar */}
          <aside
            className={`relative z-20 flex flex-col border-b border-slate-200 bg-[#F3F6F9] transition-all duration-300 md:h-full md:border-b-0 md:border-r ${
              sidebarOpen
                ? 'h-[52vh] w-full md:w-[440px] md:shrink-0'
                : 'h-11 w-full md:w-11 md:shrink-0'
            }`}
          >
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3">
              {sidebarOpen && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Dispatch &amp; Route Analysis
                </span>
              )}
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                className="ml-auto rounded p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                {sidebarOpen ? (
                  <ChevronLeft className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
            </div>

            {sidebarOpen && (
              <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto p-3.5">
                {analysis && !formExpanded ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          <SlidersHorizontal className="h-3 w-3 text-[#0B3A4A]" />
                          Active Trip
                        </div>
                        <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                          {analysis.origin.label} → {analysis.destination.label}
                        </p>
                        <p className="tabular-nums mt-0.5 text-[11px] font-medium text-slate-500">
                          Load: {analysis.load_weight_lb.toLocaleString()} lb · Sampling every{' '}
                          {analysis.sample_interval_miles} mi
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingTrip}
                          onClick={handleSaveCurrentTrip}
                          title="Save corridor to your Profile"
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                            tripSavedFlash
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {tripSavedFlash ? (
                            <>
                              <Check className="h-3 w-3" />
                              Saved
                            </>
                          ) : (
                            <>
                              <Bookmark className="h-3 w-3" />
                              Save
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormExpanded(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-[#0B3A4A] transition hover:bg-slate-100"
                        >
                          Edit Trip
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                      {([10, 25, 50] as SampleIntervalMiles[]).map((mi) => (
                        <button
                          key={mi}
                          type="button"
                          disabled={loading}
                          onClick={() => handleQuickIntervalSwitch(mi)}
                          className={`rounded-md py-1 text-[11px] font-semibold transition ${
                            sampleInterval === mi
                              ? 'bg-[#0B3A4A] text-white shadow-sm'
                              : 'text-slate-600 hover:bg-white hover:text-slate-900'
                          }`}
                        >
                          Every {mi} mi
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {analysis && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setFormExpanded(false)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B3A4A] hover:underline"
                        >
                          Hide Trip Form
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <TripForm
                      originText={originText}
                      destinationText={destinationText}
                      originCoords={originCoords}
                      destinationCoords={destinationCoords}
                      departureDate={departureDate}
                      departureTime={departureTime}
                      loadWeightLb={loadWeightLb}
                      sampleInterval={sampleInterval}
                      loading={loading}
                      onOriginChange={(txt, coords) => {
                        setOriginText(txt);
                        if (coords !== undefined) setOriginCoords(coords);
                      }}
                      onDestinationChange={(txt, coords) => {
                        setDestinationText(txt);
                        if (coords !== undefined) setDestinationCoords(coords);
                      }}
                      onSwapEndpoints={handleSwapEndpoints}
                      onDepartureDateChange={setDepartureDate}
                      onDepartureTimeChange={setDepartureTime}
                      onLoadWeightChange={setLoadWeightLb}
                      onSampleIntervalChange={setSampleInterval}
                      onApplyPreset={handleApplyPreset}
                      onSubmit={handleSubmit}
                    />
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                {analysis && (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setSidebarTab('routes')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                          sidebarTab === 'routes'
                            ? 'bg-[#0B3A4A] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Route className="h-3.5 w-3.5" />
                        Routes ({analysis.routes.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSidebarTab('checkpoints')}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                          sidebarTab === 'checkpoints'
                            ? 'bg-[#0B3A4A] text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        Checkpoints ({selectedRoute?.checkpoints.length ?? 0})
                      </button>
                    </div>

                    {sidebarTab === 'routes' ? (
                      <div className="space-y-2.5">
                        {analysis.routes.map((route) => (
                          <RouteCard
                            key={route.route_id}
                            route={route}
                            selected={route.route_id === selectedRoute?.route_id}
                            onSelect={() => {
                              setSelectedRouteId(route.route_id);
                              setSelectedCheckpoint(null);
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      selectedRoute && (
                        <CheckpointList
                          checkpoints={selectedRoute.checkpoints}
                          selectedCheckpointIndex={selectedCheckpoint?.index ?? null}
                          onSelectCheckpoint={(cp) => setSelectedCheckpoint(cp)}
                        />
                      )
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Main Map Viewport */}
          <main className="relative flex-1 overflow-hidden">
            <RouteMap
              analysis={analysis}
              selectedRouteId={selectedRouteId}
              selectedCheckpoint={selectedCheckpoint}
              sliderHour={sliderHour}
              showHeatmap={showHeatmap}
              heatmapMetric={heatmapMetric}
              onSelectRoute={(rid) => {
                setSelectedRouteId(rid);
                setSelectedCheckpoint(null);
              }}
              onSelectCheckpoint={(cp) => setSelectedCheckpoint(cp)}
            />

            {analysis && analysis.heatmap.frames.length > 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex justify-center px-4">
                <ForecastSlider
                  heatmap={analysis.heatmap}
                  sliderHour={sliderHour}
                  isPlaying={isPlaying}
                  showHeatmap={showHeatmap}
                  metric={heatmapMetric}
                  tripDurationHours={(selectedRoute?.summary.duration_seconds ?? 0) / 3600}
                  onSliderChange={(h) => {
                    setIsPlaying(false);
                    setSliderHour(h);
                  }}
                  onTogglePlay={() => setIsPlaying((p) => !p)}
                  onToggleHeatmap={() => setShowHeatmap((s) => !s)}
                  onMetricChange={setHeatmapMetric}
                />
              </div>
            )}
          </main>
        </div>
      )}

      <RiskLegendModal open={legendOpen} onClose={() => setLegendOpen(false)} />
    </div>
  );
}

export default App;
