import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Route as RouteIcon,
  Send,
  Trash2,
} from 'lucide-react';
import { COPY, type Lang } from './lib/i18n';
import {
  PAKISTAN_CITIES,
  haversineDistanceMeters,
  parsePakistaniMobileClient,
} from './lib/pakistanPhone';
import type { LatLngPoint, RouteResult, TrackingSession } from './types/tracking';
import { LiveMap } from './components/LiveMap';
import { ShareConsentView } from './components/ShareConsentView';

interface StoredSessionRef {
  id: string;
  requesterToken: string;
}

const STORAGE_KEY = 'rastalink_pk_sessions_v1';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatStepLabel(type: string, modifier: string, name: string): string {
  const action = [type, modifier].filter(Boolean).join(' ').replace(/_/g, ' ');
  return name ? `${action} → ${name}` : action;
}

export default function App() {
  const shareParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  }, []);

  const [lang, setLang] = useState<Lang>('ur');
  const t = COPY[lang];
  const isRtl = lang === 'ur';

  if (shareParam) {
    return (
      <ShareConsentView
        sessionId={shareParam}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
      />
    );
  }

  return (
    <TrackerWorkspace
      lang={lang}
      t={t}
      isRtl={isRtl}
      onToggleLang={() => setLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
    />
  );
}

interface TrackerWorkspaceProps {
  lang: Lang;
  t: (typeof COPY)['ur'];
  isRtl: boolean;
  onToggleLang: () => void;
}

function TrackerWorkspace({ lang, t, isRtl, onToggleLang }: TrackerWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'tracker' | 'how'>('tracker');

  // Form state
  const [phoneInput, setPhoneInput] = useState('');
  const [personLabel, setPersonLabel] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Tracked sessions
  const [sessionsMap, setSessionsMap] = useState<Record<string, TrackingSession>>({});
  const [tokenMap, setTokenMap] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Origin & Routing
  const [myGps, setMyGps] = useState<LatLngPoint | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [originMode, setOriginMode] = useState<'gps' | 'city' | 'map'>('city');
  const [selectedCityId, setSelectedCityId] = useState<string>('lahore');
  const [customOrigin, setCustomOrigin] = useState<LatLngPoint | null>(null);
  const [pickOriginMode, setPickOriginMode] = useState(false);

  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [focusTrigger, setFocusTrigger] = useState<{
    mode: 'target' | 'origin' | 'both';
    seq: number;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);

  const parsedPreview = useMemo(() => {
    if (!phoneInput.trim()) return null;
    return parsePakistaniMobileClient(phoneInput);
  }, [phoneInput]);

  // Restore saved sessions from localStorage on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as StoredSessionRef[];
      if (!Array.isArray(saved) || saved.length === 0) return;

      const tokens: Record<string, string> = {};
      for (const item of saved) {
        if (item?.id && item?.requesterToken) {
          tokens[item.id] = item.requesterToken;
        }
      }
      setTokenMap(tokens);

      void Promise.all(
        saved.map(async (item) => {
          const res = await fetch(`/api/sessions/${encodeURIComponent(item.id)}`);
          if (!res.ok) return null;
          const data = (await res.json()) as { session: TrackingSession };
          return data.session;
        })
      ).then((results) => {
        const valid = results.filter((s): s is TrackingSession => s !== null);
        if (valid.length > 0) {
          const nextMap: Record<string, TrackingSession> = {};
          for (const s of valid) {
            nextMap[s.id] = s;
          }
          setSessionsMap(nextMap);
          setSelectedId(valid[0].id);
        }
      });
    } catch {
      // ignore storage errors
    }
  }, []);

  // Persist session refs
  useEffect(() => {
    const refs: StoredSessionRef[] = Object.keys(sessionsMap)
      .filter((id) => tokenMap[id])
      .map((id) => ({ id, requesterToken: tokenMap[id] }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(refs));
    } catch {
      // ignore storage quota errors
    }
  }, [sessionsMap, tokenMap]);

  // WebSocket subscription for the selected session
  useEffect(() => {
    if (!selectedId) return;
    let closed = false;
    let reconnectTimer: number | null = null;

    function connect() {
      if (closed || !selectedId) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'join', sessionId: selectedId, role: 'tracker' }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            session?: TrackingSession;
          };
          if (msg.session) {
            const updated = msg.session;
            setSessionsMap((prev) => ({
              ...prev,
              [updated.id]: updated,
            }));
          }
        } catch {
          // ignore invalid JSON
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [selectedId]);

  const selectedSession = selectedId ? sessionsMap[selectedId] ?? null : null;

  const activeOrigin = useMemo<LatLngPoint | null>(() => {
    if (originMode === 'gps') return myGps;
    if (originMode === 'map') return customOrigin;
    const city = PAKISTAN_CITIES.find((c) => c.id === selectedCityId);
    return city ? { lat: city.lat, lng: city.lng } : null;
  }, [originMode, myGps, customOrigin, selectedCityId]);

  const handleAcquireMyGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsError(t.shareGeoUnsupported);
      return;
    }
    setGpsError(null);
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyGps(pt);
        setOriginMode('gps');
        setPickOriginMode(false);
        setFocusTrigger((prev) => ({ mode: 'origin', seq: (prev?.seq ?? 0) + 1 }));
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(err.code === err.PERMISSION_DENIED ? t.shareGeoDenied : err.message);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = parsePakistaniMobileClient(phoneInput);
    if (!parsed.valid) {
      setFormError(t.invalidPhoneErr);
      return;
    }

    setCreating(true);
    try {
      const resp = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phoneInput,
          label: personLabel,
          requesterName,
        }),
      });
      const data = (await resp.json()) as {
        error?: string;
        session?: TrackingSession;
        requesterToken?: string;
      };
      if (!resp.ok || !data.session || !data.requesterToken) {
        setFormError(data.error || t.invalidPhoneErr);
        return;
      }

      const created = data.session;
      setSessionsMap((prev) => ({ ...prev, [created.id]: created }));
      setTokenMap((prev) => ({ ...prev, [created.id]: data.requesterToken! }));
      setSelectedId(created.id);
      setRouteResult(null);
      setPhoneInput('');
      setPersonLabel('');
    } catch {
      setFormError('Network error creating tracking session.');
    } finally {
      setCreating(false);
    }
  };

  const getShareUrl = (id: string) => `${window.location.origin}/?share=${id}`;

  const handleCopyShareLink = async (id: string) => {
    const url = getShareUrl(id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  const handleDeleteSession = async (id: string) => {
    const token = tokenMap[id];
    if (token) {
      await fetch(`/api/sessions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-requester-token': token },
      });
    }
    setSessionsMap((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setTokenMap((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    if (selectedId === id) {
      const remaining = Object.keys(sessionsMap).filter((k) => k !== id);
      setSelectedId(remaining[0] ?? null);
      setRouteResult(null);
    }
  };

  const handleFindRoute = async () => {
    if (!activeOrigin || !selectedSession?.location) return;
    setRouteError(null);
    setRouteLoading(true);

    try {
      const params = new URLSearchParams({
        fromLat: String(activeOrigin.lat),
        fromLng: String(activeOrigin.lng),
        toLat: String(selectedSession.location.lat),
        toLng: String(selectedSession.location.lng),
      });
      const resp = await fetch(`/api/route?${params.toString()}`);
      if (!resp.ok) {
        throw new Error('Route server unavailable');
      }
      const data = (await resp.json()) as RouteResult;
      setRouteResult(data);
    } catch {
      const directMeters = Math.round(
        haversineDistanceMeters(
          activeOrigin.lat,
          activeOrigin.lng,
          selectedSession.location.lat,
          selectedSession.location.lng
        )
      );
      setRouteResult({
        distanceMeters: directMeters,
        durationSeconds: Math.round((directMeters / 1000 / 40) * 3600),
        path: [
          [activeOrigin.lat, activeOrigin.lng],
          [selectedSession.location.lat, selectedSession.location.lng],
        ],
        steps: [],
        isFallbackStraightLine: true,
      });
      setRouteError(t.straightLineFallback);
    } finally {
      setRouteLoading(false);
    }
  };

  const sessionList = Object.values(sessionsMap).sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8">
        <a
          href="/"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {t.brand}
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('tracker')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'tracker'
                ? 'text-slate-900 underline underline-offset-8 decoration-emerald-700 decoration-2'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navTracker}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('how')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'how'
                ? 'text-slate-900 underline underline-offset-8 decoration-emerald-700 decoration-2'
                : 'hover:text-slate-900'
            }`}
          >
            {t.navHowItWorks}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.langToggle}
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="md:hidden text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            {t.langToggle}
          </button>
          <button
            type="button"
            onClick={handleAcquireMyGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span>{myGps ? t.gpsActive : t.useMyGps}</span>
          </button>
        </div>
      </header>

      {activeTab === 'how' ? (
        <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-10 space-y-8">
          <div className="space-y-3">
            <h1 className="text-3xl font-bold text-slate-900 text-balance">{t.howTitle}</h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">{t.honestyBody}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <h2 className="text-base font-bold text-slate-900">{t.howStep1Title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{t.howStep1Body}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <h2 className="text-base font-bold text-slate-900">{t.howStep2Title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{t.howStep2Body}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
              <h2 className="text-base font-bold text-slate-900">{t.howStep3Title}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">{t.howStep3Body}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('tracker')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
          >
            {t.backToTracker}
          </button>
        </main>
      ) : (
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-[430px_1fr] min-h-0">
          {/* Left Workspace Column */}
          <aside className="bg-white border-b lg:border-b-0 lg:border-e border-slate-200 p-5 sm:p-6 overflow-y-auto space-y-6">
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-slate-900 text-balance">{t.heroTitle}</h1>
              <p className="text-sm text-slate-600 leading-relaxed">{t.heroSubtitle}</p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-xs font-semibold text-slate-800">{t.honestyTitle}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{t.honestyBody}</p>
            </div>

            {/* Pakistani Phone Number Form */}
            <form onSubmit={handleCreateSession} className="space-y-3.5 pt-1">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {t.phoneLabel}
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    dir="ltr"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setFormError(null);
                    }}
                    placeholder={t.phonePlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                  />
                </div>
                {parsedPreview && parsedPreview.valid && (
                  <div className="flex items-center gap-2 text-xs text-emerald-700">
                    <span dir="ltr" className="font-mono font-medium">
                      {parsedPreview.e164}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{parsedPreview.carrier}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">{t.carrierNote}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600">
                    {t.personLabel}
                  </label>
                  <input
                    type="text"
                    value={personLabel}
                    onChange={(e) => setPersonLabel(e.target.value)}
                    placeholder={t.personPlaceholder}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-600">
                    {t.requesterLabel}
                  </label>
                  <input
                    type="text"
                    value={requesterName}
                    onChange={(e) => setRequesterName(e.target.value)}
                    placeholder={t.requesterPlaceholder}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-red-600">{formError}</p>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>{creating ? t.creatingBtn : t.createLinkBtn}</span>
              </button>
            </form>

            {/* Tracked Numbers & Live Session Detail */}
            <div className="border-t border-slate-200 pt-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">{t.activeSessionsTitle}</h2>

              {sessionList.length === 0 ? (
                <div className="p-5 rounded-lg border border-dashed border-slate-200 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-slate-800">{t.emptySessionsTitle}</p>
                  <p className="text-xs text-slate-500 leading-relaxed">{t.emptySessionsBody}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sessionList.map((s) => {
                    const isSelected = s.id === selectedId;
                    const statusText =
                      s.status === 'active'
                        ? t.statusActive
                        : s.status === 'stopped'
                        ? t.statusStopped
                        : t.statusWaiting;

                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          setSelectedId(s.id);
                          setRouteResult(null);
                          setRouteError(null);
                        }}
                        className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/40'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                dir="ltr"
                                className="font-mono text-sm font-bold text-slate-900"
                              >
                                {s.phoneLocal}
                              </span>
                              {s.label && (
                                <>
                                  <span className="text-slate-300" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-xs font-medium text-slate-700 truncate">
                                    {s.label}
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                              <span>{s.carrier}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  s.status === 'active'
                                    ? 'text-emerald-700 font-semibold'
                                    : s.status === 'stopped'
                                    ? 'text-red-600'
                                    : 'text-amber-700'
                                }
                              >
                                {statusText}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              void handleDeleteSession(s.id);
                            }}
                            aria-label={t.removeSession}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Selected Session Actions & Telemetry */}
              {selectedSession && (
                <div className="pt-2 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={`https://wa.me/${selectedSession.phoneE164.replace('+', '')}?text=${encodeURIComponent(
                        `Please share your live location with me via RastaLink PK:\n${getShareUrl(
                          selectedSession.id
                        )}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.sendWhatsapp}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(selectedSession.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === selectedSession.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {copiedId === selectedSession.id ? t.copied : t.copyLink}
                      </span>
                    </button>
                  </div>

                  <a
                    href={getShareUrl(selectedSession.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.testShareTab}</span>
                  </a>

                  {selectedSession.location && (
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      {selectedSession.address && (
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-slate-500 shrink-0">{t.areaLabel}</span>
                          <span className="font-semibold text-slate-900 text-end">
                            {selectedSession.address}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">{t.coordinatesLabel}</span>
                        <span dir="ltr" className="font-mono text-slate-900">
                          {selectedSession.location.lat.toFixed(5)},{' '}
                          {selectedSession.location.lng.toFixed(5)}
                        </span>
                      </div>
                      {selectedSession.location.accuracy !== null && (
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-slate-500">{t.accuracyLabel}</span>
                          <span dir="ltr" className="font-mono text-slate-800">
                            ±{selectedSession.location.accuracy} {t.mUnit}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-slate-500">{t.lastUpdated}</span>
                        <span dir="ltr" className="font-mono text-slate-800">
                          {formatTime(selectedSession.location.updatedAt)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Origin & Find Route Controls */}
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="text-xs font-bold text-slate-800">{t.originTitle}</div>

                    <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setPickOriginMode(false);
                          if (!myGps) {
                            handleAcquireMyGps();
                          } else {
                            setOriginMode('gps');
                          }
                        }}
                        className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          originMode === 'gps'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.originFromMyGps}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOriginMode('city');
                          setPickOriginMode(false);
                        }}
                        className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          originMode === 'city'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.originSelectCity}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOriginMode('map');
                          setPickOriginMode(true);
                        }}
                        className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          originMode === 'map'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.originClickMap}
                      </button>
                    </div>

                    {gpsError && <p className="text-xs text-red-600">{gpsError}</p>}

                    {originMode === 'city' && (
                      <select
                        value={selectedCityId}
                        onChange={(e) => setSelectedCityId(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {PAKISTAN_CITIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {lang === 'ur' ? `${c.nameUr} (${c.nameEn})` : c.nameEn}
                          </option>
                        ))}
                      </select>
                    )}

                    {originMode === 'map' && (
                      <p className="text-xs text-slate-600">
                        {customOrigin ? (
                          <span dir="ltr" className="font-mono">
                            {customOrigin.lat.toFixed(5)}, {customOrigin.lng.toFixed(5)}
                          </span>
                        ) : (
                          t.originClickHint
                        )}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleFindRoute()}
                      disabled={!activeOrigin || !selectedSession.location || routeLoading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                    >
                      <RouteIcon className="w-4 h-4 shrink-0" />
                      <span>{routeLoading ? t.findingRoute : t.findRoute}</span>
                    </button>

                    {routeError && (
                      <p className="text-xs text-amber-700">{routeError}</p>
                    )}
                  </div>

                  {/* Route Result */}
                  {routeResult && (
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                      <div className="text-xs font-bold text-slate-900">
                        {t.routeSummaryTitle}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-white border border-slate-200 rounded-lg p-3">
                          <div className="text-xs text-slate-500">{t.distanceLabel}</div>
                          <div dir="ltr" className="text-lg font-mono font-bold text-slate-900 mt-0.5">
                            {(routeResult.distanceMeters / 1000).toFixed(1)} {t.kmUnit}
                          </div>
                        </div>
                        <div className="bg-white border border-slate-200 rounded-lg p-3">
                          <div className="text-xs text-slate-500">{t.durationLabel}</div>
                          <div dir="ltr" className="text-lg font-mono font-bold text-emerald-700 mt-0.5">
                            {Math.max(1, Math.round(routeResult.durationSeconds / 60))}{' '}
                            {t.minUnit}
                          </div>
                        </div>
                      </div>

                      {routeResult.steps.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-700">
                            {t.stepsTitle}
                          </div>
                          <ol
                            dir="ltr"
                            className="max-h-44 overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white text-xs"
                          >
                            {routeResult.steps.map((st, idx) => (
                              <li
                                key={`${idx}-${st.name}`}
                                className="px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <span className="text-slate-700 capitalize">
                                  {formatStepLabel(st.type, st.modifier, st.name)}
                                </span>
                                <span className="font-mono text-slate-500 shrink-0">
                                  {st.distance}m
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Right Map Canvas */}
          <section className="relative min-h-[480px] lg:min-h-[calc(100vh-57px)] bg-slate-100">
            <LiveMap
              origin={activeOrigin}
              target={selectedSession?.location ?? null}
              trail={selectedSession?.trail ?? []}
              routePath={routeResult?.path ?? null}
              pickOriginMode={pickOriginMode}
              onMapClick={(pt) => {
                setCustomOrigin(pt);
                setPickOriginMode(false);
              }}
              focusTrigger={focusTrigger}
              originLabel={t.originTitle}
              targetLabel={
                selectedSession
                  ? `${selectedSession.phoneLocal}${
                      selectedSession.label ? ` (${selectedSession.label})` : ''
                    }`
                  : 'Target'
              }
            />

            {/* Map Focus Controls */}
            <div className="absolute top-4 end-4 z-[400] flex items-center gap-1.5 bg-white/95 backdrop-blur border border-slate-200 rounded-lg p-1 shadow-sm">
              {selectedSession?.location && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusTrigger((prev) => ({
                      mode: 'target',
                      seq: (prev?.seq ?? 0) + 1,
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{t.centerOnTarget}</span>
                </button>
              )}
              {activeOrigin && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusTrigger((prev) => ({
                      mode: 'origin',
                      seq: (prev?.seq ?? 0) + 1,
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{t.centerOnMe}</span>
                </button>
              )}
              {(activeOrigin || selectedSession?.location) && (
                <button
                  type="button"
                  onClick={() =>
                    setFocusTrigger((prev) => ({
                      mode: 'both',
                      seq: (prev?.seq ?? 0) + 1,
                    }))
                  }
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.fitBoth}
                </button>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
