import { deviceLocation, type GeoLocation } from '@/lib/geo';
import { usePreference } from '@/lib/preferences';

/** Where the sky is drawn from, following the city chosen in Settings as it changes. */
export function usePlace(): GeoLocation {
  const city = usePreference('city');
  const { lat, lon } = city ?? deviceLocation();
  return { lat, lon };
}
