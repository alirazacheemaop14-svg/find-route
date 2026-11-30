export interface LocationPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  updatedAt: number;
}

export interface TrackingSession {
  id: string;
  phoneE164: string;
  phoneLocal: string;
  carrier: string;
  label: string;
  requesterName: string;
  status: 'waiting' | 'active' | 'stopped';
  location: LocationPoint | null;
  trail: Array<{ lat: number; lng: number; updatedAt: number }>;
  address: string | null;
  sharerConnected: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface RouteStep {
  distance: number;
  duration: number;
  name: string;
  type: string;
  modifier: string;
}

export interface RouteResult {
  distanceMeters: number;
  durationSeconds: number;
  path: Array<[number, number]>;
  steps: RouteStep[];
  isFallbackStraightLine?: boolean;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}
