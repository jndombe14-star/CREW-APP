import { Platform } from 'react-native';
import * as Location from 'expo-location';

export type DeviceLocation = {
  latitude: number;
  longitude: number;
  city: string | null;
};

const TOMTOM_KEY = process.env.EXPO_PUBLIC_TOMTOM_API_KEY;

// TomTom's geocoder works on every platform (expo-location's geocoding is not available on
// web) and uses the same free key as the map.
async function tomtomGeocode(query: string): Promise<GeocodedAddress | null> {
  if (!TOMTOM_KEY) return null;
  try {
    const res = await fetch(
      `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(query)}.json?key=${TOMTOM_KEY}&limit=1&language=fr-FR`
    );
    const json = await res.json();
    const hit = json?.results?.[0];
    if (!hit) return null;
    return {
      latitude: hit.position.lat,
      longitude: hit.position.lon,
      formattedAddress: hit.address?.freeformAddress ?? query,
    };
  } catch {
    return null;
  }
}

// Key-less fallback (OpenStreetMap Nominatim) so place search and "use my position" still work without
// a TomTom key, including on web. Public instance = light use only (1 req/s): swap for a paid
// geocoder or set EXPO_PUBLIC_TOMTOM_API_KEY before a real launch.
// Nominatim's usage policy allows at most 1 request per second: serialize our calls with a small gap.
let osmChain: Promise<unknown> = Promise.resolve();
function osmThrottled<T>(fn: () => Promise<T>): Promise<T> {
  const run = osmChain.then(fn, fn);
  osmChain = run.then(() => new Promise((r) => setTimeout(r, 1100)), () => new Promise((r) => setTimeout(r, 1100)));
  return run;
}

async function osmSearch(query: string): Promise<GeocodedAddress | null> {
  try {
    const res = await osmThrottled(() =>
      fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&accept-language=fr&q=${encodeURIComponent(query)}`)
    );
    const hit = (await res.json())?.[0];
    if (!hit) return null;
    // Compact "name, street, postcode city" instead of Nominatim's 9-level display_name.
    const a = hit.address ?? {};
    const street = [a.house_number, a.road].filter(Boolean).join(' ');
    const city = a.city || a.town || a.village || a.municipality;
    const parts = [
      hit.name && hit.name !== a.road && hit.name !== street ? hit.name : null,
      street || null,
      [a.postcode, city].filter(Boolean).join(' ') || null,
    ].filter(Boolean) as string[];
    const formattedAddress = parts.length ? parts.join(', ') : String(hit.display_name ?? query).split(', ').slice(0, 3).join(', ');
    return { latitude: Number(hit.lat), longitude: Number(hit.lon), formattedAddress };
  } catch {
    return null;
  }
}

// Nominatim is strict with "place, city" free text: retry with looser variants before giving up.
async function osmGeocode(query: string): Promise<GeocodedAddress | null> {
  const segments = query.split(',').map((x) => x.trim()).filter(Boolean);
  const attempts = [query, ...(segments.length > 1 ? [segments.join(' '), segments.slice(0, -1).join(', ')] : [])];
  for (const q of attempts) {
    const hit = await osmSearch(q);
    if (hit) return hit;
  }
  return null;
}

async function osmReverseCity(latitude: number, longitude: number): Promise<string | null> {
  try {
    const res = await osmThrottled(() =>
      fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=fr&lat=${latitude}&lon=${longitude}`)
    );
    const a = (await res.json())?.address;
    return a?.suburb || a?.city || a?.town || a?.village || a?.municipality || null;
  } catch {
    return null;
  }
}

export async function reverseCity(latitude: number, longitude: number): Promise<string | null> {
  if (TOMTOM_KEY) {
    try {
      const res = await fetch(
        `https://api.tomtom.com/search/2/reverseGeocode/${latitude},${longitude}.json?key=${TOMTOM_KEY}&language=fr-FR`
      );
      const json = await res.json();
      const address = json?.addresses?.[0]?.address;
      const city = address?.municipalitySubdivision || address?.municipality;
      if (city) return city;
    } catch {
      // fall through to the OS geocoder
    }
  }
  const viaOsm = await osmReverseCity(latitude, longitude);
  if (viaOsm) return viaOsm;
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
    return place?.city ?? place?.subregion ?? null;
  } catch {
    return null;
  }
}

export type ApproxLocation = { latitude: number; longitude: number; city: string | null };

let ipCache: ApproxLocation | null | undefined;

async function fetchJson(url: string, ms = 4000): Promise<Record<string, unknown> | null> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// City-level estimate from the public IP (no permission, no API key; works on phone, tablet and PC).
// It tells a third-party service (GeoJS, fallback ipwho.is) the user's IP, so callers must present
// the result as an estimate the user can change; it is cached for the session. VPNs give a wrong city.
export async function ipLocation(): Promise<ApproxLocation | null> {
  if (ipCache !== undefined) return ipCache;
  const num = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? Number(v) : NaN);
  const geojs = await fetchJson('https://get.geojs.io/v1/ip/geo.json');
  let loc: ApproxLocation | null = null;
  if (geojs && Number.isFinite(num(geojs.latitude)) && Number.isFinite(num(geojs.longitude))) {
    loc = { latitude: num(geojs.latitude), longitude: num(geojs.longitude), city: typeof geojs.city === 'string' && geojs.city ? geojs.city : null };
  } else {
    const who = await fetchJson('https://ipwho.is/');
    if (who && who.success !== false && Number.isFinite(num(who.latitude)) && Number.isFinite(num(who.longitude))) {
      loc = { latitude: num(who.latitude), longitude: num(who.longitude), city: typeof who.city === 'string' && who.city ? who.city : null };
    }
  }
  ipCache = loc;
  return loc;
}

export async function getCurrentDeviceLocation(): Promise<DeviceLocation> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Localisation refusée. Active-la dans les réglages pour continuer.');
  }

  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    city: await reverseCity(position.coords.latitude, position.coords.longitude),
  };
}

export function toGeographyPoint(latitude: number, longitude: number): string {
  return `SRID=4326;POINT(${longitude} ${latitude})`;
}

export type GeocodedAddress = {
  latitude: number;
  longitude: number;
  formattedAddress: string;
};

// Real geocoding via the device's OS-level service (Apple Maps on iOS, Google on
// Android) — no external API key needed, unlike the Google Places API.
export async function geocodeAddress(address: string): Promise<GeocodedAddress | null> {
  const viaTomTom = await tomtomGeocode(address);
  if (viaTomTom) return viaTomTom;
  const viaOsm = await osmGeocode(address);
  if (viaOsm) return viaOsm;

  const results = await Location.geocodeAsync(address).catch(() => []);
  if (results.length === 0) return null;

  const { latitude, longitude } = results[0];
  const [place] = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => [null]);

  const formattedAddress = place
    ? [place.street, place.postalCode, place.city].filter(Boolean).join(', ')
    : address;

  return { latitude, longitude, formattedAddress };
}

export function mapsUrl(latitude: number, longitude: number, label?: string): string {
  const query = label ? encodeURIComponent(label) : `${latitude},${longitude}`;
  return Platform.OS === 'ios'
    ? `https://maps.apple.com/?ll=${latitude},${longitude}&q=${query}`
    : `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}
