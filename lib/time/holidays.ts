import { addDays, keyFromParts } from "./tz";

/**
 * Jours fériés français, calculés (aucune table à maintenir).
 * Ce sont des dates du calendrier, pas des taux : elles ne relèvent pas du profil de paie.
 */
export type HolidayRegion = "STANDARD" | "ALSACE_MOSELLE";

/** Dimanche de Pâques (algorithme grégorien anonyme / Meeus-Jones-Butcher). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return keyFromParts(year, month, day);
}

const cache = new Map<string, Map<string, string>>();

export function frenchHolidays(year: number, region: HolidayRegion = "STANDARD"): Map<string, string> {
  const ck = `${year}:${region}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const easter = easterSunday(year);
  const list: [string, string][] = [
    [keyFromParts(year, 1, 1), "Jour de l'an"],
    [addDays(easter, 1), "Lundi de Pâques"],
    [keyFromParts(year, 5, 1), "Fête du Travail"],
    [keyFromParts(year, 5, 8), "Victoire 1945"],
    [addDays(easter, 39), "Ascension"],
    [addDays(easter, 50), "Lundi de Pentecôte"],
    [keyFromParts(year, 7, 14), "Fête nationale"],
    [keyFromParts(year, 8, 15), "Assomption"],
    [keyFromParts(year, 11, 1), "Toussaint"],
    [keyFromParts(year, 11, 11), "Armistice 1918"],
    [keyFromParts(year, 12, 25), "Noël"],
  ];
  if (region === "ALSACE_MOSELLE") {
    list.push([addDays(easter, -2), "Vendredi saint"], [keyFromParts(year, 12, 26), "Saint-Étienne"]);
  }
  const map = new Map(list.sort(([a], [b]) => (a < b ? -1 : 1)));
  cache.set(ck, map);
  return map;
}

export function holidayName(key: string, region: HolidayRegion = "STANDARD"): string | undefined {
  return frenchHolidays(Number(key.slice(0, 4)), region).get(key);
}
