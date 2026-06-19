import type { MissionFixture, ScheduleStatus } from '../types';
import { stadiumForMatchId } from '../constants/wc2026Stadiums';
import { fotmobTeamLogoUrl, resolveTeamLogo } from './fotmob';

const FOTMOB_BASE = 'https://www.fotmob.com/api/data';
const WC_LEAGUE_ID = 77;
const WC_SEASON = '2026';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA };
const CACHE_KEY = 'goalya-toc-mission-fixtures-v1';
const CACHE_TTL = 5 * 60 * 1000;

export type MissionDataSource = 'fotmob' | 'cache' | 'demo';

export interface TournamentSnapshot {
  programmed: number;
  live: number;
  finished: number;
  upcoming: number;
  hostStadiums: number;
  qualifiedNations: number;
  goals: number;
  assists: number;
  redCards: number;
  avgRating: number;
}

export interface MissionSchedulePayload {
  fixtures: MissionFixture[];
  stats: TournamentSnapshot;
  source: MissionDataSource;
  syncedAt: number;
}

type FotmobSide = { id?: string | number; name?: string; shortName?: string };
type FotmobFixture = {
  id: string | number;
  home?: FotmobSide;
  away?: FotmobSide;
  group?: string;
  round?: string;
  roundName?: string | number;
  status?: {
    utcTime?: string;
    started?: boolean;
    finished?: boolean;
    cancelled?: boolean;
    scoreStr?: string;
    liveTime?: { short?: number };
  };
};

const TEAM_FLAGS: Record<string, string> = {
  France: '🇫🇷', Argentina: '🇦🇷', Brazil: '🇧🇷', England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  Germany: '🇩🇪', Spain: '🇪🇸', Portugal: '🇵🇹', Morocco: '🇲🇦',
  USA: '🇺🇸', Mexico: '🇲🇽', Japan: '🇯🇵', Netherlands: '🇳🇱',
  Croatia: '🇭🇷', Belgium: '🇧🇪', Uruguay: '🇺🇾', Senegal: '🇸🇳',
  Colombia: '🇨🇴', Ecuador: '🇪🇨', Canada: '🇨🇦', Switzerland: '🇨🇭',
  Australia: '🇦🇺', Ghana: '🇬🇭', Iran: '🇮🇷', Norway: '🇳🇴', Sweden: '🇸🇪',
  'South Korea': '🇰🇷', Czechia: '🇨🇿', Austria: '🇦🇹', Algeria: '🇩🇿',
  'South Africa': '🇿🇦', Paraguay: '🇵🇾', Qatar: '🇶🇦', Haiti: '🇭🇹',
  Scotland: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', Turkey: '🇹🇷', Tunisia: '🇹🇳', 'Ivory Coast': '🇨🇮',
  'Curaçao': '🇨🇼', Egypt: '🇪🇬', 'New Zealand': '🇳🇿', Jordan: '🇯🇴',
  Iraq: '🇮🇶', Panama: '🇵🇦', Uzbekistan: '🇺🇿', 'Costa Rica': '🇨🇷',
};

function flagOf(team: string): string { return TEAM_FLAGS[team] ?? '🏳'; }

function parseScore(scoreStr: string | undefined): { home: number; away: number } {
  const m = scoreStr?.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (!m) return { home: 0, away: 0 };
  return { home: Number(m[1]), away: Number(m[2]) };
}

function scheduleStatus(f: FotmobFixture): ScheduleStatus {
  const st = f.status;
  if (!st) return 'upcoming';
  if (st.cancelled) return 'finished';
  if (st.finished) return 'finished';
  if (st.started) return 'live';
  return 'upcoming';
}

function stageLabel(f: FotmobFixture): string {
  if (f.group) return 'Group Stage';
  const rn = String(f.roundName ?? f.round ?? '');
  if (/final/i.test(rn) && !/semi/i.test(rn)) return 'Final';
  if (/semi/i.test(rn)) return 'Semi-Final';
  if (/quarter|qf/i.test(rn)) return 'Quarter-Final';
  if (/16|round of 16/i.test(rn)) return 'Round of 16';
  return 'Knockout';
}

function dateParts(utc: string): { dateKey: string; dateLabel: string; time: string; kickoffMs: number } {
  const d = new Date(utc);
  const y = d.getUTCFullYear();
  const mo = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    dateKey: `${y}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    dateLabel: `${day} ${months[mo - 1]} ${y}`,
    time: `${hh}:${mm} UTC`,
    kickoffMs: d.getTime(),
  };
}

function mapFixture(f: FotmobFixture): MissionFixture | null {
  const homeTeam = f.home?.name ?? f.home?.shortName;
  const awayTeam = f.away?.name ?? f.away?.shortName;
  if (!homeTeam || !awayTeam) return null;

  const id = String(f.id);
  const st = scheduleStatus(f);
  const score = parseScore(f.status?.scoreStr);
  const utc = f.status?.utcTime ?? new Date().toISOString();
  const { dateKey, dateLabel, time, kickoffMs } = dateParts(utc);
  const stadiumInfo = stadiumForMatchId(id, homeTeam);
  const homeId = Number(f.home?.id ?? 0);
  const awayId = Number(f.away?.id ?? 0);

  return {
    id,
    homeTeam,
    awayTeam,
    homeFlag: flagOf(homeTeam),
    awayFlag: flagOf(awayTeam),
    homeTeamId: homeId,
    awayTeamId: awayId,
    homeLogo: resolveTeamLogo(homeTeam, homeId),
    awayLogo: resolveTeamLogo(awayTeam, awayId),
    score,
    minute: st === 'live' ? (f.status?.liveTime?.short ?? null) : null,
    stadium: stadiumInfo.name,
    city: stadiumInfo.city,
    capacity: stadiumInfo.capacity,
    stage: stageLabel(f),
    dateKey,
    dateLabel,
    time,
    group: f.group ? `Groupe ${f.group}` : '—',
    kickoffMs,
    scheduleStatus: st,
    source: 'fotmob',
  };
}

function extractFixtures(payload: Record<string, unknown>): FotmobFixture[] {
  const fixtures = payload.fixtures as { allMatches?: FotmobFixture[] } | undefined;
  return fixtures?.allMatches ?? [];
}

function countTeams(payload: Record<string, unknown>): number {
  const tables = (payload.table as { data?: { tables?: { table?: { all?: { name: string }[] } }[] } }[] | undefined)?.[0]?.data?.tables ?? [];
  const names = new Set<string>();
  for (const g of tables) {
    for (const row of g.table?.all ?? []) names.add(row.name);
  }
  return names.size || 48;
}

function sumGoals(fixtures: FotmobFixture[]): number {
  let total = 0;
  for (const f of fixtures) {
    if (!f.status?.finished) continue;
    const s = parseScore(f.status.scoreStr);
    total += s.home + s.away;
  }
  return total;
}

async function fetchOverviewStats(): Promise<{ assists: number; redCards: number; avgRating: number }> {
  try {
    const res = await fetch(`${FOTMOB_BASE}/leagues?id=${WC_LEAGUE_ID}&tab=overview&season=${WC_SEASON}`, { headers: HEADERS });
    if (!res.ok) return { assists: 0, redCards: 0, avgRating: 0 };
    const data = await res.json() as {
      overview?: {
        topPlayers?: {
          byAssists?: { players?: { stat?: { value?: number } }[] };
          byRating?: { players?: { rating?: number; stat?: number }[] };
        };
      };
    };
    const top = data.overview?.topPlayers;
    const assistTotal = (top?.byAssists?.players ?? []).reduce((s, p) => s + Number(p.stat?.value ?? 0), 0);
    const ratings = (top?.byRating?.players ?? []).map(p => Number(p.rating ?? p.stat ?? 0)).filter(n => n > 0);
    const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 7.2;
    return { assists: assistTotal || 0, redCards: 0, avgRating: Math.round(avgRating * 10) / 10 };
  } catch {
    return { assists: 0, redCards: 0, avgRating: 7.2 };
  }
}

function buildStats(fixtures: FotmobFixture[], teams: number, overview: { assists: number; redCards: number; avgRating: number }): TournamentSnapshot {
  const live = fixtures.filter(f => f.status?.started && !f.status?.finished).length;
  const finished = fixtures.filter(f => f.status?.finished).length;
  const upcoming = fixtures.filter(f => !f.status?.started && !f.status?.finished).length;
  return {
    programmed: fixtures.length,
    live,
    finished,
    upcoming,
    hostStadiums: 16,
    qualifiedNations: teams,
    goals: sumGoals(fixtures),
    assists: overview.assists,
    redCards: overview.redCards,
    avgRating: overview.avgRating,
  };
}

const DEMO_FIXTURES: MissionFixture[] = [
  {
    id: 'demo-001', homeTeam: 'France', awayTeam: 'Argentina',
    homeFlag: '🇫🇷', awayFlag: '🇦🇷', homeTeamId: 6723, awayTeamId: 6706,
    homeLogo: fotmobTeamLogoUrl(6723), awayLogo: fotmobTeamLogoUrl(6706),
    score: { home: 0, away: 0 }, minute: null,
    stadium: 'MetLife Stadium', city: 'New York', capacity: '82,500',
    stage: 'Group Stage', dateKey: '2026-06-13', dateLabel: '13 juin 2026',
    time: '21:00 UTC', group: 'Groupe D', kickoffMs: Date.now(), scheduleStatus: 'upcoming', source: 'demo',
  },
];

export async function fetchMissionSchedule(force = false): Promise<MissionSchedulePayload> {
  if (!force) {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const c = JSON.parse(raw) as MissionSchedulePayload;
        if (Date.now() - c.syncedAt < CACHE_TTL && c.fixtures.length >= 10) {
          return { ...c, source: 'cache' };
        }
      }
    } catch { /* */ }
  }

  try {
    const [fixturesRes, overview] = await Promise.all([
      fetch(`${FOTMOB_BASE}/leagues?id=${WC_LEAGUE_ID}&tab=fixtures&season=${WC_SEASON}`, { headers: HEADERS }),
      fetchOverviewStats(),
    ]);

    if (!fixturesRes.ok) throw new Error(`FotMob ${fixturesRes.status}`);

    const payload = await fixturesRes.json() as Record<string, unknown>;
    const rawFixtures = extractFixtures(payload);
    if (!rawFixtures.length) throw new Error('Empty fixtures');

    const fixtures = rawFixtures.map(mapFixture).filter(Boolean) as MissionFixture[];
    fixtures.sort((a, b) => a.kickoffMs - b.kickoffMs);

    const teams = countTeams(payload);
    const stats = buildStats(rawFixtures, teams, overview);

    const result: MissionSchedulePayload = {
      fixtures,
      stats,
      source: 'fotmob',
      syncedAt: Date.now(),
    };

    try { localStorage.setItem(CACHE_KEY, JSON.stringify(result)); } catch { /* */ }
    return result;
  } catch {
    const fallback: MissionSchedulePayload = {
      fixtures: DEMO_FIXTURES,
      stats: {
        programmed: 104, live: 0, finished: 15, upcoming: 89,
        hostStadiums: 16, qualifiedNations: 48,
        goals: 42, assists: 28, redCards: 5, avgRating: 7.2,
      },
      source: 'demo',
      syncedAt: Date.now(),
    };
    return fallback;
  }
}

export function groupFixturesByDate(fixtures: MissionFixture[]): { dateKey: string; dateLabel: string; matches: MissionFixture[] }[] {
  const map = new Map<string, { dateLabel: string; matches: MissionFixture[] }>();
  for (const f of fixtures) {
    if (!map.has(f.dateKey)) map.set(f.dateKey, { dateLabel: f.dateLabel, matches: [] });
    map.get(f.dateKey)!.matches.push(f);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, v]) => ({ dateKey, dateLabel: v.dateLabel, matches: v.matches }));
}

export function calendarDaysForMonth(year: number, month: number): (number | null)[] {
  const first = new Date(year, month - 1, 1).getDay();
  const offset = first === 0 ? 6 : first - 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function uniqueFilterOptions(fixtures: MissionFixture[]) {
  return {
    phases: ['Toutes', ...Array.from(new Set(fixtures.map(f => f.stage))).sort()],
    groups: ['Tous', ...Array.from(new Set(fixtures.map(f => f.group).filter(g => g !== '—'))).sort()],
    stadiums: ['Tous', ...Array.from(new Set(fixtures.map(f => f.stadium))).sort()],
  };
}
