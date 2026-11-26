export function isAvailableNow(flag?: boolean | null, until?: string | null): boolean {
  if (!flag) return false;
  return !until || new Date(until).getTime() > Date.now();
}

export function formatDistance(km?: number | null): string | null {
  if (km == null) return null;
  return km < 1 ? `~${Math.max(100, Math.round((km * 1000) / 100) * 100)} m` : `~${km.toFixed(1)} km`;
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

export function formatWhen(date?: string | null, time?: string | null): string {
  if (!date) return 'Date à définir';
  const d = new Date(`${date}T00:00:00`);
  const label = `${DAYS[d.getDay()]} ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return time ? `${label} · ${time.slice(0, 5).replace(':', 'h')}` : label;
}

const DAYS_CAP = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

// Compact slot used in cards: "Samedi 18h00" within the coming week, "29/11 18h00" later, "Date à définir" if unknown.
export function formatSlot(date?: string | null, time?: string | null): string {
  if (!date) return 'Date à définir';
  const d = new Date(`${date}T00:00:00`);
  const days = Math.round((d.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  const hm = time ? ` ${time.slice(0, 5).replace(':', 'h')}` : '';
  if (days === 0) return `Aujourd'hui${hm}`;
  if (days === 1) return `Demain${hm}`;
  if (days > 1 && days < 7) return `${DAYS_CAP[d.getDay()]}${hm}`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}${hm}`;
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

export function haversineKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) * Math.cos((b.latitude * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
