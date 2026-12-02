import type { Landmark } from '../types';

export type DirectionKey = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export function getDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export const VISIT_MIN = 10;
export const WALK_SPEED_METERS_PER_MIN = 80;
export const MAX_SINGLE_WALK_MIN = 20;

export function estimateWalkMinutes(meters: number, warnContext?: string): number {
  const raw = Math.max(1, Math.round(meters / WALK_SPEED_METERS_PER_MIN));
  if (raw > MAX_SINGLE_WALK_MIN) {
    console.warn(
      `[Al-Balad Geo] Single walk of ${raw} min (${Math.round(meters)} m) exceeds ${MAX_SINGLE_WALK_MIN} min${warnContext ? ` (${warnContext})` : ''}; capping at ${MAX_SINGLE_WALK_MIN} min.`
    );
    return MAX_SINGLE_WALK_MIN;
  }
  return raw;
}

export function getCompassDirectionKey(fromLat: number, fromLng: number, toLat: number, toLng: number): DirectionKey {
  const dLng = ((toLng - fromLng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos((toLat * Math.PI) / 180);
  const x =
    Math.cos((fromLat * Math.PI) / 180) * Math.sin((toLat * Math.PI) / 180) -
    Math.sin((fromLat * Math.PI) / 180) * Math.cos((toLat * Math.PI) / 180) * Math.cos(dLng);
  let bearing = (Math.atan2(y, x) * 180) / Math.PI;
  bearing = (bearing + 360) % 360;
  const dirs: DirectionKey[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(bearing / 45) % 8];
}

export function getGoogleMapsWalkingUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${lat},${lng}`;
}

export function getFirstSentence(text: string): string {
  const match = text.match(/^.*?[.!؟](?:\s|$)/);
  if (match && match[0].trim().length > 15) {
    return match[0].trim();
  }
  if (text.length <= 130) return text;
  return text.slice(0, 127).trim() + '...';
}

export interface RouteStop {
  landmark: Landmark;
  walkFromPrevMinutes: number;
  distanceFromPrevMeters: number;
}

export function planSuggestedRoute(
  allLandmarks: Landmark[],
  mode: 'beginning' | 'nearest',
  originCoords: { lat: number; lng: number } | null,
  budgetMinutes: number
): { stops: RouteStop[]; totalMinutes: number; count: number } {
  const ordered = [...allLandmarks];
  let sequence: Landmark[] = [];

  if (mode === 'beginning' || !originCoords) {
    sequence = ordered.sort((a, b) => a.order - b.order);
  } else {
    const remaining = [...ordered];
    let curLat = originCoords.lat;
    let curLng = originCoords.lng;
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = getDistanceMeters(curLat, curLng, remaining[i].lat, remaining[i].lng);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const [chosen] = remaining.splice(bestIdx, 1);
      sequence.push(chosen);
      curLat = chosen.lat;
      curLng = chosen.lng;
    }
  }

  const stops: RouteStop[] = [];
  let elapsed = 0;
  let prevCoords = mode === 'nearest' && originCoords ? originCoords : null;

  for (const lm of sequence) {
    const dist = prevCoords ? getDistanceMeters(prevCoords.lat, prevCoords.lng, lm.lat, lm.lng) : 0;
    const walkMin = prevCoords ? estimateWalkMinutes(dist, lm.id) : 0;
    const visitCost = VISIT_MIN + walkMin;
    if (elapsed + visitCost > budgetMinutes) {
      break;
    }
    stops.push({
      landmark: lm,
      walkFromPrevMinutes: walkMin,
      distanceFromPrevMeters: dist,
    });
    elapsed += visitCost;
    prevCoords = { lat: lm.lat, lng: lm.lng };
  }

  return {
    stops,
    totalMinutes: elapsed,
    count: stops.length,
  };
}
