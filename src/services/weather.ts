import { WC2026_STADIUMS } from '../constants/wc2026Stadiums';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const CACHE_KEY = 'goalya-toc-weather-v1';
const CACHE_TTL = 10 * 60 * 1000;

export interface WeatherSnapshot {
  city: string;
  country: 'USA' | 'MEX' | 'CAN';
  condition: string;
  emoji: string;
  tempC: number;
  tempF: number;
  humidity: number;
  windKmh: number;
  windMph: number;
  stormProbability: number;
  thunderstormEta: number | null;
  lightningRisk: boolean;
  source: 'open-meteo' | 'cache' | 'demo';
  fetchedAt: number;
}

const CITY_COORDS: Record<string, { lat: number; lon: number; country: 'USA' | 'MEX' | 'CAN' }> = {
  'New York':       { lat: 40.8136, lon: -74.0745, country: 'USA' },
  'Dallas':         { lat: 32.7473, lon: -97.0945, country: 'USA' },
  'Los Angeles':    { lat: 33.9535, lon: -118.3392, country: 'USA' },
  'Miami':          { lat: 25.9580, lon: -80.2389, country: 'USA' },
  'Atlanta':        { lat: 33.7554, lon: -84.4008, country: 'USA' },
  'Houston':        { lat: 29.6847, lon: -95.4107, country: 'USA' },
  'Seattle':        { lat: 47.5952, lon: -122.3316, country: 'USA' },
  'Boston':         { lat: 42.0909, lon: -71.2643, country: 'USA' },
  'San Francisco':  { lat: 37.4032, lon: -121.9698, country: 'USA' },
  'Kansas City':    { lat: 39.0489, lon: -94.4839, country: 'USA' },
  'Philadelphia':   { lat: 39.9008, lon: -75.1675, country: 'USA' },
  'Mexico City':    { lat: 19.3029, lon: -99.1504, country: 'MEX' },
  'Monterrey':      { lat: 25.6691, lon: -100.2443, country: 'MEX' },
  'Guadalajara':    { lat: 20.6819, lon: -103.3496, country: 'MEX' },
  'Toronto':        { lat: 43.6332, lon: -79.4186, country: 'CAN' },
  'Vancouver':      { lat: 49.2768, lon: -123.1120, country: 'CAN' },
};

for (const s of WC2026_STADIUMS) {
  if (!CITY_COORDS[s.city]) {
    CITY_COORDS[s.city] = { lat: 0, lon: 0, country: s.country };
  }
}

type MeteoResponse = {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    precipitation_probability?: number;
  };
  hourly?: {
    time?: string[];
    precipitation_probability?: number[];
    weather_code?: number[];
  };
};

let memoryCache: WeatherSnapshot[] | null = null;

function cToF(c: number): number { return Math.round(c * 9 / 5 + 32); }
function kmhToMph(k: number): number { return Math.round(k * 0.621371); }

function labelFromCode(code: number): string {
  if (code === 0) return 'Ciel dégagé';
  if (code <= 3) return 'Partiellement nuageux';
  if (code <= 48) return 'Brouillard';
  if (code <= 57) return 'Bruine';
  if (code <= 67) return 'Pluie';
  if (code <= 77) return 'Neige';
  if (code <= 82) return 'Averses';
  if (code <= 86) return 'Averses de neige';
  if (code === 95) return 'Orage';
  if (code >= 96) return 'Orage violent';
  return 'Conditions variables';
}

function emojiFromCode(code: number): string {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 67) return '🌧️';
  if (code <= 77) return '❄️';
  if (code <= 82) return '🌦️';
  if (code <= 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '🌤️';
}

function isThunderCode(code: number): boolean { return code >= 95; }

function stormMetrics(hourly: MeteoResponse['hourly'], currentCode: number): { prob: number; etaMin: number | null } {
  const probs = hourly?.precipitation_probability ?? [];
  const codes = hourly?.weather_code ?? [];
  const times = hourly?.time ?? [];
  const now = Date.now();

  let maxProb = 0;
  let etaMin: number | null = null;

  for (let i = 0; i < Math.min(probs.length, 12); i++) {
    const p = probs[i] ?? 0;
    const code = codes[i] ?? 0;
    if (p > maxProb) maxProb = p;
    if (etaMin == null && (isThunderCode(code) || p >= 60)) {
      const t = times[i] ? new Date(times[i]).getTime() : now + i * 3_600_000;
      const diff = Math.max(0, Math.round((t - now) / 60_000));
      etaMin = diff;
    }
  }

  if (isThunderCode(currentCode)) {
    maxProb = Math.max(maxProb, 75);
    if (etaMin == null) etaMin = 15;
  }

  return { prob: maxProb, etaMin };
}

function demoWeather(city: string): WeatherSnapshot {
  const country = CITY_COORDS[city]?.country ?? 'USA';
  return {
    city,
    country,
    condition: 'Données indisponibles',
    emoji: '🌤️',
    tempC: 22,
    tempF: 72,
    humidity: 60,
    windKmh: 12,
    windMph: 7,
    stormProbability: 10,
    thunderstormEta: null,
    lightningRisk: false,
    source: 'demo',
    fetchedAt: Date.now(),
  };
}

async function fetchCityWeather(city: string): Promise<WeatherSnapshot> {
  const coords = CITY_COORDS[city];
  if (!coords || (coords.lat === 0 && coords.lon === 0)) return demoWeather(city);

  const params = new URLSearchParams({
    latitude: String(coords.lat),
    longitude: String(coords.lon),
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,precipitation_probability',
    hourly: 'precipitation_probability,weather_code',
    forecast_days: '1',
    timezone: 'auto',
  });

  const res = await fetch(`${OPEN_METEO}?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);

  const data = await res.json() as MeteoResponse;
  const cur = data.current ?? {};
  const code = cur.weather_code ?? 0;
  const tempC = Math.round(cur.temperature_2m ?? 20);
  const { prob, etaMin } = stormMetrics(data.hourly, code);

  return {
    city,
    country: coords.country,
    condition: labelFromCode(code),
    emoji: emojiFromCode(code),
    tempC,
    tempF: cToF(tempC),
    humidity: Math.round(cur.relative_humidity_2m ?? 50),
    windKmh: Math.round(cur.wind_speed_10m ?? 0),
    windMph: kmhToMph(cur.wind_speed_10m ?? 0),
    stormProbability: prob,
    thunderstormEta: etaMin,
    lightningRisk: isThunderCode(code) || prob >= 70,
    source: 'open-meteo',
    fetchedAt: Date.now(),
  };
}

function readStorageCache(): WeatherSnapshot[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { items: WeatherSnapshot[]; syncedAt: number };
    if (Date.now() - parsed.syncedAt > CACHE_TTL) return null;
    return parsed.items.map(w => ({ ...w, source: 'cache' as const }));
  } catch {
    return null;
  }
}

function writeStorageCache(items: WeatherSnapshot[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ items, syncedAt: Date.now() }));
  } catch { /* */ }
}

export function getWeatherCache(): WeatherSnapshot[] | null {
  return memoryCache;
}

export function getCachedWeatherForCity(city: string): WeatherSnapshot | null {
  return memoryCache?.find(w => w.city === city) ?? null;
}

export async function fetchWeatherForCity(city: string, force = false): Promise<WeatherSnapshot> {
  if (!force) {
    const cached = getCachedWeatherForCity(city);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) return cached;
  }

  try {
    const snap = await fetchCityWeather(city);
    memoryCache = [...(memoryCache ?? []).filter(w => w.city !== city), snap];
    return snap;
  } catch {
    return demoWeather(city);
  }
}

export async function prefetchHostWeather(force = false): Promise<WeatherSnapshot[]> {
  if (!force) {
    const stored = readStorageCache();
    if (stored?.length) {
      memoryCache = stored;
      return stored;
    }
    if (memoryCache && Date.now() - memoryCache[0]!.fetchedAt < CACHE_TTL) {
      return memoryCache;
    }
  }

  const cities = WC2026_STADIUMS.map(s => s.city);
  const results = await Promise.allSettled(cities.map(c => fetchCityWeather(c)));
  const items = results.map((r, i) =>
    r.status === 'fulfilled' ? r.value : demoWeather(cities[i]!)
  );

  memoryCache = items;
  writeStorageCache(items);
  return items;
}

export function weatherToAgentData(w: WeatherSnapshot) {
  return {
    city: w.city,
    condition: w.condition,
    tempF: w.tempF,
    humidity: w.humidity,
    windMph: w.windMph,
    stormProbability: w.stormProbability,
    thunderstormEta: w.thunderstormEta,
    lightningRisk: w.lightningRisk,
  };
}

export function formatWeatherRow(w: WeatherSnapshot): Record<string, string> {
  const risk = w.stormProbability >= 60 ? '● ÉLEVÉ'
    : w.stormProbability >= 35 ? 'Modéré'
    : 'Faible';
  return {
    city: w.city,
    cond: w.condition,
    temp: `${w.tempC}°C`,
    storm: `${w.stormProbability}%`,
    risk,
    eta: w.thunderstormEta != null ? `${w.thunderstormEta} min` : '—',
  };
}

export function riskLevelLabel(prob: number): string {
  if (prob >= 60) return 'ÉLEVÉ';
  if (prob >= 35) return 'Modéré';
  return 'Faible';
}
