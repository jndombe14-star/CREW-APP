// XP ladder (client-side display only; XP itself is awarded by the server).
export const LEVELS = [
  { level: 1, name: 'Curieux', min: 0 },
  { level: 2, name: 'Explorateur', min: 300 },
  { level: 3, name: 'Passionné', min: 1000 },
  { level: 4, name: 'Rang Fire', min: 2500 },
  { level: 5, name: 'Rang Émeraude', min: 5000 },
  { level: 6, name: 'Légende', min: 10000 },
] as const;

export function levelFor(xp: number) {
  let current: (typeof LEVELS)[number] = LEVELS[0];
  for (const l of LEVELS) if (xp >= l.min) current = l;
  const next = LEVELS.find((l) => l.min > xp) ?? null;
  const span = next ? next.min - current.min : 1;
  return {
    ...current,
    next,
    progress: next ? (xp - current.min) / span : 1,
    toNext: next ? next.min - xp : 0,
  };
}
