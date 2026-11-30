import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, ShieldCheck, Square, Radio } from 'lucide-react';
import { COPY, type Lang } from '../lib/i18n';
import type { TrackingSession } from '../types/tracking';
import { LiveMap } from './LiveMap';

interface ShareConsentViewProps {
  sessionId: string;
  lang: Lang;
  onToggleLang: () => void;
}

export function ShareConsentView({
  sessionId,
  lang,
  onToggleLang,
}: ShareConsentViewProps) {
  const t = COPY[lang];
  const isRtl = lang === 'ur';

  const [session, setSession] = useState<TrackingSession | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [acquiring, setAcquiring] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Session not found or expired');
        }
        return res.json() as Promise<{ session: TrackingSession }>;
      })
      .then((data) => {
        if (active) setSession(data.session);
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message);
      });

    return () => {
      active = false;
    };
  }, [sessionId]);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;

    function connectWs() {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'join', sessionId, role: 'sharer' }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            session?: TrackingSession;
          };
          if (msg.session) {
            setSession(msg.session);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connectWs, 2500);
        }
      };
    }

    connectWs();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      wsRef.current?.close();
    };
  }, [sessionId]);

  const sendCoordinates = async (pos: GeolocationPosition) => {
    const payload = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      speed: pos.coords.speed,
      heading: pos.coords.heading,
    };

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'location:push',
          sessionId,
          ...payload,
        })
      );
    } else {
      const resp = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { session: TrackingSession };
        setSession(data.session);
      }
    }
  };

  const handleStartSharing = () => {
    if (!('geolocation' in navigator)) {
      setGeoError(t.shareGeoUnsupported);
      return;
    }

    setGeoError(null);
    setAcquiring(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setAcquiring(false);
        setSharing(true);
        void sendCoordinates(pos);
      },
      (err) => {
        setAcquiring(false);
        setSharing(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(t.shareGeoDenied);
        } else {
          setGeoError(err.message);
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );
  };

  const handleStopSharing = async () => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
    setAcquiring(false);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'sharing:stop', sessionId }));
    }
    await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/stop`, {
      method: 'POST',
    });
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <MapPin className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-base font-semibold text-slate-900">{loadError}</p>
          <a
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors"
          >
            {t.backToTracker}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <a
          href="/"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {t.brand}
        </a>
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            {t.langToggle}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-stretch">
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center gap-2.5 text-emerald-700">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h1 className="text-lg font-bold text-slate-900">{t.shareTitle}</h1>
            </div>

            {session && (
              <div className="space-y-2 border-y border-slate-100 py-4 text-sm">
                {session.requesterName && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-500">{t.shareRequestedBy}</span>
                    <span className="font-semibold text-slate-900">{session.requesterName}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">{t.shareForNumber}</span>
                  <span dir="ltr" className="font-mono font-semibold text-slate-900">
                    {session.phoneLocal}
                  </span>
                </div>
                {session.label && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-500">{t.personLabel}</span>
                    <span className="font-medium text-slate-800">{session.label}</span>
                  </div>
                )}
              </div>
            )}

            <p className="text-sm text-slate-600 leading-relaxed">{t.sharePrivacyNote}</p>

            {geoError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {geoError}
              </div>
            )}

            {acquiring && (
              <div className="p-3 rounded-lg bg-slate-100 text-xs font-medium text-slate-700">
                {t.shareWaitingPermission}
              </div>
            )}

            {sharing && session?.location && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>{t.shareActiveStatus}</span>
                </div>
                <div className="text-xs text-emerald-900 space-y-1 font-mono" dir="ltr">
                  <div>
                    {session.location.lat.toFixed(6)}, {session.location.lng.toFixed(6)}
                  </div>
                  {session.location.accuracy !== null && (
                    <div>Accuracy: ±{session.location.accuracy}m</div>
                  )}
                </div>
                {session.address && (
                  <p className="text-xs text-emerald-800">{session.address}</p>
                )}
              </div>
            )}

            {!sharing && session?.status === 'stopped' && (
              <div className="p-3 rounded-lg bg-slate-100 text-xs font-medium text-slate-700">
                {t.shareStoppedStatus}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {!sharing ? (
              <button
                type="button"
                onClick={handleStartSharing}
                disabled={acquiring || !session}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
              >
                <Navigation className="w-4 h-4 shrink-0" />
                <span>{t.shareStartBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopSharing}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
              >
                <Square className="w-4 h-4 shrink-0" />
                <span>{t.shareStopBtn}</span>
              </button>
            )}

            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <span>{wsConnected ? 'WebSocket Connected' : 'Connecting...'}</span>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden min-h-[380px]">
          <LiveMap
            origin={null}
            target={session?.location ?? null}
            trail={session?.trail ?? []}
            targetLabel={session?.phoneLocal || 'My GPS'}
          />
        </section>
      </main>
    </div>
  );
}
