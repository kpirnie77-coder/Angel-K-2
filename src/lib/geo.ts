/** Distance and nearest places from Census coordinates (src/data/census-idaho.ts via Region rows). */

type Point = { latitude: number | null; longitude: number | null };

/** Great-circle distance in kilometres (haversine). */
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * The closest places to `origin`, nearest first, within `maxKm`, leaving out the origin itself.
 * Returns null when the origin has no coordinates, so callers can fall back to another list.
 */
export function nearest<T extends Point & { id: string }>(origin: T, candidates: T[], { limit = 8, maxKm = 80 } = {}): T[] | null {
  if (origin.latitude == null || origin.longitude == null) return null;
  const o = { latitude: origin.latitude, longitude: origin.longitude };
  return candidates
    .filter((c) => c.id !== origin.id && c.latitude != null && c.longitude != null)
    .map((c) => ({ c, d: distanceKm(o, { latitude: c.latitude!, longitude: c.longitude! }) }))
    .filter((x) => x.d <= maxKm)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map((x) => x.c);
}
