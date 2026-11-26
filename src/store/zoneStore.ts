import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { getCurrentDeviceLocation, geocodeAddress, ipLocation } from '@/lib/location';
import { useAuthStore } from '@/store/authStore';

// The "zone active" shown in Découvrir/Carte: the device position when allowed, otherwise
// a zone typed by the user (geocoded, persisted).
type Zone = { latitude: number; longitude: number; label: string; source: 'device' | 'manual' };

type ZoneState = {
  zone: Zone | null;
  status: 'idle' | 'loading' | 'denied' | 'ready';
  error: string | null;
  init: () => Promise<void>;
  useDevice: () => Promise<void>;
  setManual: (query: string) => Promise<boolean>;
};

const STORAGE_KEY = 'crew.zone.manual';

export const useZoneStore = create<ZoneState>((set, get) => ({
  zone: null,
  status: 'idle',
  error: null,

  init: async () => {
    if (get().status !== 'idle') return;
    set({ status: 'loading' });
    try {
      const location = await getCurrentDeviceLocation();
      set({
        zone: { latitude: location.latitude, longitude: location.longitude, label: location.city ?? 'Ma position', source: 'device' },
        status: 'ready',
        error: null,
      });
      return;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Position indisponible.';
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          set({ zone: { ...(JSON.parse(saved) as Omit<Zone, 'source'>), source: 'manual' }, status: 'ready', error: null });
          return;
        }
      } catch {
        // ignore storage problems
      }
      // No device position and nothing saved: fall back to the city of the profile so a zone is always active.
      const city = useAuthStore.getState().profile?.city;
      if (city && (await get().setManual(city))) return;
      // Last resort: a city-level estimate from the IP so the map is never empty (phone, tablet or PC).
      const approx = await ipLocation();
      if (approx) {
        set({ zone: { latitude: approx.latitude, longitude: approx.longitude, label: approx.city ?? 'Ma région', source: 'manual' }, status: 'ready', error: null });
        return;
      }
      set({ status: 'denied', error: message });
    }
  },

  useDevice: async () => {
    set({ status: 'loading' });
    try {
      const location = await getCurrentDeviceLocation();
      set({
        zone: { latitude: location.latitude, longitude: location.longitude, label: location.city ?? 'Ma position', source: 'device' },
        status: 'ready',
        error: null,
      });
    } catch (e) {
      const approx = get().zone ? null : await ipLocation();
      if (approx) {
        set({ zone: { latitude: approx.latitude, longitude: approx.longitude, label: approx.city ?? 'Ma région', source: 'manual' }, status: 'ready', error: null });
        return;
      }
      set({ status: get().zone ? 'ready' : 'denied', error: e instanceof Error ? e.message : 'Position indisponible.' });
    }
  },

  setManual: async (query) => {
    const result = await geocodeAddress(query);
    if (!result) return false;
    const zone = { latitude: result.latitude, longitude: result.longitude, label: query.trim() };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(zone)).catch(() => undefined);
    set({ zone: { ...zone, source: 'manual' }, status: 'ready', error: null });
    return true;
  },
}));
