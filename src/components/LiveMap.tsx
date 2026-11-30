import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { LatLngPoint, LocationPoint } from '../types/tracking';

interface LiveMapProps {
  origin: LatLngPoint | null;
  target: LocationPoint | null;
  trail?: Array<{ lat: number; lng: number }>;
  routePath?: Array<[number, number]> | null;
  pickOriginMode?: boolean;
  onMapClick?: (point: LatLngPoint) => void;
  focusTrigger?: { mode: 'target' | 'origin' | 'both'; seq: number } | null;
  targetLabel?: string;
  originLabel?: string;
  className?: string;
}

function createPinIcon(color: string, ringColor: string, innerText: string): L.DivIcon {
  return L.divIcon({
    className: 'rastalink-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 0 0 2px ${ringColor}, 0 4px 10px rgba(15,23,42,0.25);color:#ffffff;font-family:'Plus Jakarta Sans',sans-serif;font-size:12px;font-weight:700;">${innerText}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

export function LiveMap({
  origin,
  target,
  trail = [],
  routePath = null,
  pickOriginMode = false,
  onMapClick,
  focusTrigger = null,
  targetLabel = 'Target',
  originLabel = 'Origin',
  className = '',
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const originMarkerRef = useRef<L.Marker | null>(null);
  const targetMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const trailLineRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const pickOriginModeRef = useRef(pickOriginMode);

  onMapClickRef.current = onMapClick;
  pickOriginModeRef.current = pickOriginMode;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Center initially on Pakistan
    const map = L.map(containerRef.current, {
      center: [30.3753, 69.3451],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickOriginModeRef.current && onMapClickRef.current) {
        onMapClickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      originMarkerRef.current = null;
      targetMarkerRef.current = null;
      accuracyCircleRef.current = null;
      trailLineRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = pickOriginMode ? 'crosshair' : '';
  }, [pickOriginMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (origin) {
      const icon = createPinIcon('#0F172A', 'rgba(15,23,42,0.25)', 'A');
      if (!originMarkerRef.current) {
        originMarkerRef.current = L.marker([origin.lat, origin.lng], { icon })
          .bindPopup(originLabel)
          .addTo(map);
      } else {
        originMarkerRef.current.setLatLng([origin.lat, origin.lng]);
        originMarkerRef.current.setPopupContent(originLabel);
      }
    } else if (originMarkerRef.current) {
      originMarkerRef.current.remove();
      originMarkerRef.current = null;
    }
  }, [origin, originLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (target) {
      const icon = createPinIcon('#059669', 'rgba(5,150,105,0.3)', 'B');
      if (!targetMarkerRef.current) {
        targetMarkerRef.current = L.marker([target.lat, target.lng], { icon })
          .bindPopup(targetLabel)
          .addTo(map);
        map.setView([target.lat, target.lng], 15);
      } else {
        targetMarkerRef.current.setLatLng([target.lat, target.lng]);
        targetMarkerRef.current.setPopupContent(targetLabel);
      }

      if (target.accuracy && target.accuracy > 0) {
        if (!accuracyCircleRef.current) {
          accuracyCircleRef.current = L.circle([target.lat, target.lng], {
            radius: target.accuracy,
            color: '#059669',
            fillColor: '#10B981',
            fillOpacity: 0.12,
            weight: 1,
          }).addTo(map);
        } else {
          accuracyCircleRef.current.setLatLng([target.lat, target.lng]);
          accuracyCircleRef.current.setRadius(target.accuracy);
        }
      } else if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }
    } else {
      if (targetMarkerRef.current) {
        targetMarkerRef.current.remove();
        targetMarkerRef.current = null;
      }
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }
    }
  }, [target, targetLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (trail.length > 1) {
      const latlngs = trail.map((p) => [p.lat, p.lng] as [number, number]);
      if (!trailLineRef.current) {
        trailLineRef.current = L.polyline(latlngs, {
          color: '#10B981',
          weight: 3,
          dashArray: '5, 7',
          opacity: 0.75,
        }).addTo(map);
      } else {
        trailLineRef.current.setLatLngs(latlngs);
      }
    } else if (trailLineRef.current) {
      trailLineRef.current.remove();
      trailLineRef.current = null;
    }
  }, [trail]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routePath && routePath.length > 1) {
      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(routePath, {
          color: '#0F766E',
          weight: 5,
          opacity: 0.9,
        }).addTo(map);
      } else {
        routeLineRef.current.setLatLngs(routePath);
      }
      map.fitBounds(routeLineRef.current.getBounds(), { padding: [48, 48] });
    } else if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }
  }, [routePath]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTrigger) return;

    if (focusTrigger.mode === 'target' && target) {
      map.setView([target.lat, target.lng], 15, { animate: true });
    } else if (focusTrigger.mode === 'origin' && origin) {
      map.setView([origin.lat, origin.lng], 15, { animate: true });
    } else if (focusTrigger.mode === 'both') {
      if (origin && target) {
        const bounds = L.latLngBounds(
          [origin.lat, origin.lng],
          [target.lat, target.lng]
        );
        map.fitBounds(bounds, { padding: [56, 56], maxZoom: 15 });
      } else if (target) {
        map.setView([target.lat, target.lng], 15, { animate: true });
      } else if (origin) {
        map.setView([origin.lat, origin.lng], 14, { animate: true });
      }
    }
  }, [focusTrigger, origin, target]);

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`w-full h-full min-h-[420px] bg-slate-100 ${className}`}
    />
  );
}
