import { useEffect } from 'react';
import * as Location from 'expo-location';
import { useOwnCreatorProfile } from '@/features/home/useOwnCreatorProfile';
import { useOwnProProfile } from '@/features/home/useOwnProProfile';
import { isAvailableNow } from '@/lib/format';
import { supabase } from '@/lib/supabase';

// Near-real-time position for "Dispo maintenant": while the user is available (and the app is open),
// the device position is sent every ~30 s / 75 m. The server throttles it and only ever publishes a
// grid-snapped, offset point (blurred_point), so other members see a coarse marker that moves by steps.
// Nothing is sent when the user is not available, in ghost mode's absence of consent, or if the OS
// permission is refused.
export function useLivePosition() {
  const { data: creator } = useOwnCreatorProfile();
  const { data: pro } = useOwnProProfile();
  const active = isAvailableNow(creator?.is_available, creator?.available_until) || isAvailableNow(pro?.is_available, pro?.available_until);

  useEffect(() => {
    if (!active) return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;

    (async () => {
      try {
        let perm = await Location.getForegroundPermissionsAsync();
        if (!perm.granted && perm.canAskAgain) perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted || cancelled) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 30_000, distanceInterval: 75 },
          (p) => {
            supabase.rpc('update_my_position', { p_lat: p.coords.latitude, p_lng: p.coords.longitude }).then(
              () => undefined,
              () => undefined
            );
          }
        );
        if (cancelled) sub.remove();
      } catch {
        // location unavailable: the last known (blurred) position stays in place
      }
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active]);
}
