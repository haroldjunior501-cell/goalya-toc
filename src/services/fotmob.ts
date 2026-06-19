import type { Match } from '../types';

const FOTMOB_BASE = 'https://www.fotmob.com/api/data';
const FOTMOB_LEGACY = 'https://www.fotmob.com/api';
const WC2026_COMPETITION_ID = 362;
const WC2026_LEAGUE_ID = 77;
const WC2026_SEASON = '2026';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const HEADERS = { 'User-Agent': UA };
const POOL_CACHE_KEY = 'goalya-toc-fotmob-pool-v2';
const POOL_CACHE_TTL = 12 * 60 * 60 * 1000;

export type MatchBadge = 'LIVE' | 'UPCOMING' | 'DEMO';

export function fotmobPlayerImageUrl(id: number | string): string {
  return `https://images.fotmob.com/image_resources/playerimages/${id}.png`;
}

export function fotmobTeamLogoUrl(teamId: number | string): string {
  return `https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`;
}

const WC_TEAMS = [
  { teamId: 6723, country: 'France' }, { teamId: 8256, country: 'Brazil' },
  { teamId: 6706, country: 'Argentina' }, { teamId: 8491, country: 'England' },
  { teamId: 8570, country: 'Germany' }, { teamId: 6720, country: 'Spain' },
  { teamId: 8361, country: 'Portugal' }, { teamId: 6262, country: 'Morocco' },
  { teamId: 6708, country: 'Netherlands' }, { teamId: 8263, country: 'Belgium' },
  { teamId: 10155, country: 'Croatia' }, { teamId: 5796, country: 'Uruguay' },
  { teamId: 6713, country: 'USA' }, { teamId: 6710, country: 'Mexico' },
  { teamId: 6715, country: 'Japan' }, { teamId: 6395, country: 'Senegal' },
  { teamId: 8258, country: 'Colombia' }, { teamId: 8496, country: 'Czechia' },
  { teamId: 6717, country: 'Switzerland' }, { teamId: 6707, country: 'Ecuador' },
  { teamId: 6716, country: 'Australia' }, { teamId: 5810, country: 'Canada' },
  { teamId: 8255, country: 'Austria' }, { teamId: 6317, country: 'Algeria' },
  { teamId: 6714, country: 'Ghana' }, { teamId: 6711, country: 'Iran' },
  { teamId: 8492, country: 'Norway' }, { teamId: 8520, country: 'Sweden' },
  { teamId: 7804, country: 'South Korea' },
];

const TEAM_FLAGS: Record<string, string> = {
  France: '🇫🇷', Argentina: '🇦🇷', Brazil: '🇧🇷', England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  Germany: '🇩🇪', Spain: '🇪🇸', Portugal: '🇵🇹', Morocco: '🇲🇦',
  USA: '🇺🇸', Mexico: '🇲🇽', Japan: '🇯🇵', Netherlands: '🇳🇱',
  Croatia: '🇭🇷', Belgium: '🇧🇪', Uruguay: '🇺🇾', Senegal: '🇸🇳',
  Colombia: '🇨🇴', Ecuador: '🇪🇨', Canada: '🇨🇦', Switzerland: '🇨🇭',
  Australia: '🇦🇺', Ghana: '🇬🇭', Iran: '🇮🇷', Norway: '🇳🇴', Sweden: '🇸🇪',
  'South Korea': '🇰🇷', Czechia: '🇨🇿', Austria: '🇦🇹', Algeria: '🇩🇿',
};

function flagOf(team: string): string { return TEAM_FLAGS[team] ?? '🏳'; }

export function resolveTeamLogo(teamName: string, teamId?: number | string): string | undefined {
  const id = Number(teamId);
  if (id > 0) return fotmobTeamLogoUrl(id);
  const found = WC_TEAMS.find(t => t.country === teamName);
  return found ? fotmobTeamLogoUrl(found.teamId) : undefined;
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(',', '.'));
    return Number.isFinite(n) ? n : fallback;
  }
  if (v && typeof v === 'object') {
    if ('value' in v) return toNum((v as { value: unknown }).value, fallback);
    if ('stat' in v) return toNum((v as { stat: unknown }).stat, fallback);
  }
  return fallback;
}

function toRating(v: unknown): number | null {
  const n = toNum(v, NaN);
  return Number.isFinite(n) ? n : null;
}

function sanitizePlayer(p: CompetitionPlayerEntry): CompetitionPlayerEntry {
  return {
    ...p,
    goals: toNum(p.goals),
    assists: toNum(p.assists),
    avgRating: toRating(p.avgRating),
    matchesPlayed: toNum(p.matchesPlayed),
    minutesPlayed: toNum(p.minutesPlayed),
  };
}

export function isDemo(match: Match): boolean { return match.id.startsWith('demo-'); }

export function getMatchBadge(match: Match): MatchBadge {
  if (isDemo(match)) return 'DEMO';
  if (match.minute !== null) return 'LIVE';
  return 'UPCOMING';
}

const DEMO_MATCH: Match = {
  id: 'demo-final-2026', homeTeam: 'France', awayTeam: 'Argentina',
  homeFlag: '🇫🇷', awayFlag: '🇦🇷',
  homeTeamId: 6723, awayTeamId: 6706,
  homeLogo: fotmobTeamLogoUrl(6723), awayLogo: fotmobTeamLogoUrl(6706),
  score: { home: 0, away: 0 }, minute: null,
  stadium: 'AT&T Stadium', city: 'Dallas', stage: 'Final',
};

function parseMinute(status: Record<string, unknown> | undefined): number | null {
  if (!status?.started || status?.finished) return null;
  const lt = status.liveTime as Record<string, unknown> | undefined;
  if (lt && typeof lt.short === 'number') return lt.short;
  return null;
}

function parseScore(status: Record<string, unknown> | undefined): { home: number; away: number } {
  const s = status?.scoreStr as string | undefined;
  if (s?.includes('-')) { const [h, a] = s.split('-').map(Number); return { home: h || 0, away: a || 0 }; }
  return { home: 0, away: 0 };
}

function extractAllMatches(data: Record<string, unknown>): Record<string, unknown>[] {
  const mb = data.matches;
  if (Array.isArray(mb)) return mb as Record<string, unknown>[];
  if (mb && typeof mb === 'object') {
    for (const key of ['allMatches', 'fixtures', 'events']) {
      const arr = (mb as Record<string, unknown>)[key];
      if (Array.isArray(arr)) return arr as Record<string, unknown>[];
    }
  }
  return [];
}

function mapFixture(fixture: Record<string, unknown>): Match | null {
  const home = fixture.home as Record<string, unknown> | undefined;
  const away = fixture.away as Record<string, unknown> | undefined;
  if (!home || !away) return null;
  const homeTeam = (home.name ?? '') as string;
  const awayTeam = (away.name ?? '') as string;
  if (!homeTeam || !awayTeam) return null;
  const status = fixture.status as Record<string, unknown> | undefined;
  const homeId = Number(home.id ?? 0);
  const awayId = Number(away.id ?? 0);
  return {
    id: String(fixture.id), homeTeam, awayTeam,
    homeFlag: flagOf(homeTeam), awayFlag: flagOf(awayTeam),
    homeTeamId: homeId || undefined,
    awayTeamId: awayId || undefined,
    homeLogo: resolveTeamLogo(homeTeam, homeId),
    awayLogo: resolveTeamLogo(awayTeam, awayId),
    score: parseScore(status), minute: parseMinute(status),
    stadium: 'FIFA Stadium', city: 'WC2026',
    stage: (fixture.tournamentStage ?? fixture.roundName ?? 'Group Stage') as string,
  };
}

let leagueCache: { data: Record<string, unknown>; ts: number } | null = null;

async function fetchLeagueData(): Promise<Record<string, unknown> | null> {
  if (leagueCache && Date.now() - leagueCache.ts < 30_000) return leagueCache.data;
  try {
    const res = await fetch(`${FOTMOB_LEGACY}/leagues?id=${WC2026_COMPETITION_ID}`, { headers: HEADERS });
    if (res.ok) {
      const data = await res.json() as Record<string, unknown>;
      leagueCache = { data, ts: Date.now() };
      return data;
    }
  } catch { /* */ }
  return null;
}

export async function getLiveMatches(): Promise<Match[]> {
  const data = await fetchLeagueData();
  if (!data) return [];
  return extractAllMatches(data).filter(m => {
    const s = m.status as Record<string, unknown> | undefined;
    return s?.started && !s?.finished;
  }).map(mapFixture).filter(Boolean) as Match[];
}

export async function getUpcomingMatches(): Promise<Match[]> {
  const data = await fetchLeagueData();
  if (!data) return [DEMO_MATCH];
  const mapped = extractAllMatches(data).filter(m => {
    const s = m.status as Record<string, unknown> | undefined;
    return !s?.started && !s?.finished;
  }).slice(0, 6).map(mapFixture).filter(Boolean) as Match[];
  return mapped.length ? mapped : [DEMO_MATCH];
}

export async function getMatchDetails(matchId: string): Promise<Match> {
  if (isDemo({ id: matchId } as Match)) return DEMO_MATCH;
  try {
    const res = await fetch(`${FOTMOB_LEGACY}/matchDetails?matchId=${matchId}`, { headers: HEADERS });
    if (!res.ok) return DEMO_MATCH;
    const data = await res.json() as Record<string, unknown>;
    const g = data.general as Record<string, unknown> | undefined;
    if (!g) return DEMO_MATCH;
    const homeTeam = ((g.homeTeam as Record<string, unknown>)?.name ?? 'Home') as string;
    const awayTeam = ((g.awayTeam as Record<string, unknown>)?.name ?? 'Away') as string;
    const scoreStr = (g.matchScore ?? '0-0') as string;
    const [hs, as_] = scoreStr.split('-').map(Number);
    return {
      id: matchId, homeTeam, awayTeam, homeFlag: flagOf(homeTeam), awayFlag: flagOf(awayTeam),
      score: { home: hs || 0, away: as_ || 0 }, minute: parseMinute(data.status as Record<string, unknown> ?? g),
      stadium: 'FIFA Stadium', city: 'USA', stage: 'WC2026',
    };
  } catch { return DEMO_MATCH; }
}

export async function getBestAvailableMatch(): Promise<Match> {
  const live = await getLiveMatches();
  if (live.length) return live[0];
  const up = await getUpcomingMatches();
  return up[0] ?? DEMO_MATCH;
}

export { DEMO_MATCH };

export type MatchEventCategory = 'BUT' | 'CARTON' | 'VAR' | 'SUB' | 'INFO';

export interface MatchLiveEvent {
  id: string;
  minute: string;
  label: string;
  team: string;
  category: MatchEventCategory;
  isLive: boolean;
}

export interface MatchLiveEventsResult {
  events: MatchLiveEvent[];
  source: 'live' | 'finished' | 'demo' | 'empty';
  homeTeam: string;
  awayTeam: string;
}

function formatMinute(timeStr: unknown, time: unknown): string {
  if (typeof timeStr === 'string' && timeStr.trim()) return `${timeStr.trim()}'`;
  const n = Number(time);
  if (Number.isFinite(n) && n >= 0) return `${n}'`;
  return '—';
}

function mapFotmobEventCategory(type: string, card?: string): MatchEventCategory {
  const t = type.toLowerCase();
  const c = (card ?? '').toLowerCase();
  if (t.includes('var') || t.includes('review')) return 'VAR';
  if (t.includes('subst') || t.includes('sub')) return 'SUB';
  if (t.includes('card') || c.includes('yellow') || c.includes('red')) return 'CARTON';
  if (t.includes('goal') || (t.includes('penalty') && !t.includes('miss'))) return 'BUT';
  if (t.includes('half') || t.includes('kick') || t.includes('start')) return 'INFO';
  return 'INFO';
}

function labelFromFotmobEvent(ev: Record<string, unknown>): string {
  const type = String(ev.type ?? 'Event');
  const player = ev.player as Record<string, unknown> | undefined;
  const playerName = String(player?.name ?? ev.playerName ?? '').trim();
  const card = String(ev.card ?? ev.cardType ?? '').trim();
  const assist = ev.assist as Record<string, unknown> | undefined;
  const assistName = String(assist?.name ?? '').trim();

  if (type.toLowerCase().includes('goal')) {
    return assistName ? `But — ${playerName} (assist ${assistName})` : `But — ${playerName || 'Joueur'}`;
  }
  if (card) return `Carton ${card} — ${playerName || 'Joueur'}`;
  if (type.toLowerCase().includes('subst')) {
    const inP = ev.playerIn as Record<string, unknown> | undefined;
    const outP = ev.playerOut as Record<string, unknown> | undefined;
    return `Changement — ${String(outP?.name ?? '?')} → ${String(inP?.name ?? (playerName || '?'))}`;
  }
  if (type.toLowerCase().includes('var')) return `VAR — ${playerName || type}`;
  if (playerName) return `${type} — ${playerName}`;
  return type;
}

function extractFotmobEventList(data: Record<string, unknown>): Record<string, unknown>[] {
  const buckets: unknown[] = [
    (data.header as Record<string, unknown> | undefined)?.events,
    (data.content as Record<string, unknown> | undefined)?.matchFacts,
    data.events,
  ];

  for (const bucket of buckets) {
    if (Array.isArray(bucket)) return bucket as Record<string, unknown>[];
    const rec = bucket as Record<string, unknown> | undefined;
    if (rec && Array.isArray(rec.events)) return rec.events as Record<string, unknown>[];
  }
  return [];
}

function eventsFromLineupStats(
  lineup: Record<string, unknown> | undefined,
  homeName: string,
  awayName: string
): MatchLiveEvent[] {
  if (!lineup) return [];
  const out: MatchLiveEvent[] = [];
  const walk = (players: Record<string, unknown>[] | undefined, teamName: string) => {
    for (const p of players ?? []) {
      const name = String(p.name ?? '');
      const stats = (p.stats ?? {}) as Record<string, unknown>;
      const goals = Number(stats.goals ?? 0);
      const yc = Number(stats.yellowCards ?? 0);
      const rc = Number(stats.redCards ?? 0);
      const id = String(p.id ?? name);
      if (goals > 0) {
        out.push({ id: `lg-${id}-g`, minute: '—', label: `But — ${name}`, team: teamName, category: 'BUT', isLive: false });
      }
      if (yc > 0) {
        out.push({ id: `lg-${id}-y`, minute: '—', label: `Carton Yellow — ${name}`, team: teamName, category: 'CARTON', isLive: false });
      }
      if (rc > 0) {
        out.push({ id: `lg-${id}-r`, minute: '—', label: `Carton Red — ${name}`, team: teamName, category: 'CARTON', isLive: false });
      }
    }
  };
  walk((lineup.homeTeam as Record<string, unknown> | undefined)?.players as Record<string, unknown>[] | undefined, homeName);
  walk((lineup.awayTeam as Record<string, unknown> | undefined)?.players as Record<string, unknown>[] | undefined, awayName);
  return out;
}

function demoMatchEvents(match: Match): MatchLiveEvent[] {
  return [
    { id: 'demo-ko', minute: "0'", label: 'Coup d\'envoi', team: match.homeTeam, category: 'INFO', isLive: false },
    { id: 'demo-g1', minute: "23'", label: 'But — Mbappé', team: match.homeTeam, category: 'BUT', isLive: false },
    { id: 'demo-y1', minute: "44'", label: 'Carton Yellow — Romero', team: match.awayTeam, category: 'CARTON', isLive: false },
  ];
}

export async function getMatchLiveEvents(matchId: string): Promise<MatchLiveEventsResult> {
  if (matchId.startsWith('demo-')) {
    const m = DEMO_MATCH;
    return { events: demoMatchEvents(m), source: 'demo', homeTeam: m.homeTeam, awayTeam: m.awayTeam };
  }

  try {
    const res = await fetch(`${FOTMOB_LEGACY}/matchDetails?matchId=${matchId}`, { headers: HEADERS });
    if (!res.ok) {
      return { events: [], source: 'empty', homeTeam: '—', awayTeam: '—' };
    }

    const data = await res.json() as Record<string, unknown>;
    const g = data.general as Record<string, unknown> | undefined;
    const homeTeam = String((g?.homeTeam as Record<string, unknown> | undefined)?.name ?? 'Home');
    const awayTeam = String((g?.awayTeam as Record<string, unknown> | undefined)?.name ?? 'Away');
    const status = (data.status ?? g) as Record<string, unknown> | undefined;
    const isLive = !!(status?.started && !status?.finished);

    const rawEvents = extractFotmobEventList(data);
    let events: MatchLiveEvent[] = rawEvents.map((ev, idx) => {
      const type = String(ev.type ?? 'Event');
      const card = String(ev.card ?? ev.cardType ?? '');
      const isHome = ev.isHome === true || ev.teamId === (g?.homeTeam as Record<string, unknown> | undefined)?.id;
      return {
        id: String(ev.reactKey ?? ev.id ?? `ev-${idx}`),
        minute: formatMinute(ev.timeStr ?? ev.time, ev.time),
        label: labelFromFotmobEvent(ev),
        team: isHome ? homeTeam : awayTeam,
        category: mapFotmobEventCategory(type, card),
        isLive,
      };
    });

    if (!events.length) {
      events = eventsFromLineupStats(data.lineup as Record<string, unknown> | undefined, homeTeam, awayTeam);
    }

    return {
      events,
      source: isLive ? 'live' : events.length ? 'finished' : 'empty',
      homeTeam,
      awayTeam,
    };
  } catch {
    return { events: [], source: 'empty', homeTeam: '—', awayTeam: '—' };
  }
}

export interface PlayerLineupEntry {
  id: string; name: string; shirtNumber: number | null; position: string; positionKey: string;
  team: 'home' | 'away'; teamName: string; isStarter: boolean;
  goals: number; assists: number; yellowCards: number; redCards: number; minutesPlayed: number;
  status: 'PLAYING' | 'SUBSTITUTED' | 'NOT_USED' | 'INJURED' | 'RED_CARD';
  rating: number | null; photoUrl: string | null;
}

export interface TopScorerEntry {
  id: string; name: string; team: string; teamFlag: string;
  goals: number; assists: number; photoUrl: string | null;
}

export interface CompetitionPlayerEntry {
  id: string; fotmobId: number; name: string; team: string; teamId: number;
  teamFlag: string; teamLogo: string; position: string;
  goals: number; assists: number; avgRating: number | null;
  matchesPlayed: number; minutesPlayed: number; photoUrl: string;
  club?: string; shirtNumber?: number | null;
}

export interface PlayerProfileDetail extends CompetitionPlayerEntry {
  age?: number | null;
  nationality?: string;
  height?: string;
  marketValue?: string;
  yellowCards?: number;
  redCards?: number;
  bio?: string;
}

export interface SuspendedPlayer {
  name: string; team: string; teamFlag: string; reason: string; nextMatch: string;
}

export type PoolSource = 'cache' | 'network' | 'demo';

const POS_MAP: Record<string, string> = {
  keeper: 'GK', goalkeeper: 'GK', defender: 'DEF', midfielder: 'MID', attacker: 'ATT', forward: 'ATT',
};

function mapPos(k?: string): string {
  if (!k) return 'MID';
  for (const [key, val] of Object.entries(POS_MAP)) if (k.includes(key)) return val;
  return 'MID';
}

function demoPlayers(): CompetitionPlayerEntry[] {
  const rows = [
    { id: 763547, name: 'Kylian Mbappé', team: 'France', tid: 6723, pos: 'ATT', g: 6, a: 2, r: 8.7, m: 5 },
    { id: 447183, name: 'Lionel Messi', team: 'Argentina', tid: 6706, pos: 'ATT', g: 5, a: 4, r: 8.5, m: 5 },
    { id: 789456, name: 'Antoine Griezmann', team: 'France', tid: 6723, pos: 'MC', g: 3, a: 3, r: 7.8, m: 5 },
    { id: 763210, name: 'Pedri', team: 'Spain', tid: 6720, pos: 'MC', g: 2, a: 4, r: 7.9, m: 4 },
    { id: 800123, name: 'Erling Haaland', team: 'Norway', tid: 8492, pos: 'ATT', g: 5, a: 1, r: 7.5, m: 4 },
    { id: 821456, name: 'Lamine Yamal', team: 'Spain', tid: 6720, pos: 'ATT', g: 3, a: 5, r: 8.2, m: 4 },
    { id: 812001, name: 'Jude Bellingham', team: 'England', tid: 8491, pos: 'MC', g: 4, a: 2, r: 7.9, m: 5 },
    { id: 977400, name: 'Julián Álvarez', team: 'Argentina', tid: 6706, pos: 'ATT', g: 4, a: 1, r: 7.6, m: 5 },
    { id: 887234, name: 'Vinicius Jr.', team: 'Brazil', tid: 8256, pos: 'ATT', g: 4, a: 3, r: 8.0, m: 4 },
    { id: 812345, name: 'Harry Kane', team: 'England', tid: 8491, pos: 'ATT', g: 4, a: 1, r: 7.4, m: 4 },
  ];
  return rows.map(r => ({
    id: String(r.id), fotmobId: r.id, name: r.name, team: r.team, teamId: r.tid,
    teamFlag: flagOf(r.team), teamLogo: fotmobTeamLogoUrl(r.tid), position: r.pos,
    goals: r.g, assists: r.a, avgRating: r.r, matchesPlayed: r.m,
    minutesPlayed: r.m * 82, photoUrl: fotmobPlayerImageUrl(r.id),
  }));
}

async function fetchTeamSquad(teamId: number, country: string): Promise<CompetitionPlayerEntry[]> {
  try {
    const res = await fetch(`${FOTMOB_BASE}/teams?id=${teamId}&tab=squad`, { headers: HEADERS });
    if (!res.ok) return [];
    const data = await res.json() as { squad?: { squad?: { title: string; members?: Record<string, unknown>[] }[] } };
    const out: CompetitionPlayerEntry[] = [];
    for (const cat of data.squad?.squad ?? []) {
      if (cat.title === 'coach') continue;
      for (const m of cat.members ?? []) {
        const id = Number(m.id);
        const name = m.name as string | undefined;
        if (!id || !name) continue;
        const role = (m.role as Record<string, unknown> | undefined)?.key as string | undefined;
        out.push({
          id: String(id), fotmobId: id, name, team: country, teamId,
          teamFlag: flagOf(country), teamLogo: fotmobTeamLogoUrl(teamId),
          position: mapPos(role),
          goals: toNum(m.goals), assists: toNum(m.assists),
          avgRating: toRating(m.rating),
          matchesPlayed: toNum(m.played), minutesPlayed: toNum(m.played) > 0 ? toNum(m.played) * 82 : 0,
          photoUrl: fotmobPlayerImageUrl(id),
          club: typeof m.cname === 'string' ? m.cname : undefined,
          shirtNumber: typeof m.shirtNumber === 'number' ? m.shirtNumber : null,
        });
      }
    }
    return out;
  } catch { return []; }
}

async function fetchOverviewStats(): Promise<Map<number, Partial<CompetitionPlayerEntry>>> {
  const map = new Map<number, Partial<CompetitionPlayerEntry>>();
  try {
    const res = await fetch(`${FOTMOB_BASE}/leagues?id=${WC2026_LEAGUE_ID}&tab=overview&season=${WC2026_SEASON}`, { headers: HEADERS });
    if (!res.ok) return map;
    const data = await res.json() as {
      overview?: { topPlayers?: {
        byGoals?: { players?: { id?: number; stat?: number; rating?: number; played?: number }[] };
        byAssists?: { players?: { id?: number; stat?: number; played?: number }[] };
        byRating?: { players?: { id?: number; rating?: number; stat?: number; played?: number }[] };
      } };
    };
    const top = data.overview?.topPlayers;
    for (const p of top?.byGoals?.players ?? []) {
      if (!p.id) continue;
      map.set(p.id, { goals: toNum(p.stat), avgRating: toRating(p.rating), matchesPlayed: toNum(p.played), minutesPlayed: toNum(p.played) * 82 });
    }
    for (const p of top?.byAssists?.players ?? []) {
      if (!p.id) continue;
      const mp = toNum(p.played);
      map.set(p.id, { ...(map.get(p.id) ?? {}), assists: toNum(p.stat), matchesPlayed: mp, minutesPlayed: mp * 82 });
    }
    for (const p of top?.byRating?.players ?? []) {
      if (!p.id) continue;
      const mp = toNum(p.played);
      map.set(p.id, { ...(map.get(p.id) ?? {}), avgRating: toRating(p.rating ?? p.stat), matchesPlayed: mp, minutesPlayed: mp * 82 });
    }
  } catch { /* */ }
  return map;
}

export async function getCompetitionPlayers(): Promise<{ players: CompetitionPlayerEntry[]; source: PoolSource }> {
  try {
    const raw = localStorage.getItem(POOL_CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw) as { savedAt: number; players: CompetitionPlayerEntry[] };
      if (Date.now() - c.savedAt < POOL_CACHE_TTL && c.players?.length >= 40) {
        return { players: c.players.map(sanitizePlayer), source: 'cache' };
      }
    }
  } catch { /* */ }

  const [stats, ...squads] = await Promise.all([
    fetchOverviewStats(),
    ...WC_TEAMS.map(t => fetchTeamSquad(t.teamId, t.country)),
  ]);

  const byId = new Map<number, CompetitionPlayerEntry>();
  for (const squad of squads) {
    for (const p of squad) {
      const s = stats.get(p.fotmobId);
      const mp = s?.matchesPlayed ?? p.matchesPlayed;
      byId.set(p.fotmobId, {
        ...p,
        goals: s?.goals ?? p.goals,
        assists: s?.assists ?? p.assists,
        avgRating: s?.avgRating ?? p.avgRating,
        matchesPlayed: mp,
        minutesPlayed: s?.minutesPlayed ?? p.minutesPlayed ?? mp * 82,
      });
    }
  }

  const players = Array.from(byId.values()).map(sanitizePlayer)
    .sort((a, b) => b.goals - a.goals || (b.avgRating ?? 0) - (a.avgRating ?? 0));
  if (players.length >= 40) {
    try { localStorage.setItem(POOL_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), players })); } catch { /* */ }
    return { players, source: 'network' };
  }
  return { players: demoPlayers().map(sanitizePlayer), source: 'demo' };
}

export async function getMatchLineup(matchId: string): Promise<PlayerLineupEntry[]> {
  if (matchId.startsWith('demo-')) return [];
  try {
    const res = await fetch(`${FOTMOB_LEGACY}/matchDetails?matchId=${matchId}`, { headers: HEADERS });
    if (!res.ok) return [];
    const data = await res.json() as Record<string, unknown>;
    const lineup = data.lineup as Record<string, unknown> | undefined;
    if (!lineup) return [];
    const homeName = ((data.general as Record<string, unknown>)?.homeTeam as Record<string, unknown>)?.name as string ?? 'Home';
    const awayName = ((data.general as Record<string, unknown>)?.awayTeam as Record<string, unknown>)?.name as string ?? 'Away';
    const mapP = (p: Record<string, unknown>, team: 'home' | 'away', teamName: string): PlayerLineupEntry => {
      const id = String(p.id ?? '');
      const stats = (p.stats ?? {}) as Record<string, unknown>;
      return {
        id, name: (p.name ?? '') as string, shirtNumber: (p.shirtNumber ?? null) as number | null,
        position: mapPos((p.role as Record<string, unknown> | undefined)?.key as string),
        positionKey: ((p.role as Record<string, unknown> | undefined)?.key ?? 'midfielder') as string,
        team, teamName, isStarter: !(p.isSub ?? false),
        goals: Number(stats.goals ?? 0), assists: Number(stats.assists ?? 0),
        yellowCards: Number(stats.yellowCards ?? 0), redCards: Number(stats.redCards ?? 0),
        minutesPlayed: Number(stats.minutesPlayed ?? 0), rating: stats.rating ? Number(stats.rating) : null,
        status: 'PLAYING', photoUrl: id ? fotmobPlayerImageUrl(id) : null,
      };
    };
    const home = ((lineup.homeTeam as Record<string, unknown>)?.players ?? []) as Record<string, unknown>[];
    const away = ((lineup.awayTeam as Record<string, unknown>)?.players ?? []) as Record<string, unknown>[];
    return [...home.map(p => mapP(p, 'home', homeName)), ...away.map(p => mapP(p, 'away', awayName))];
  } catch { return []; }
}

export async function getTopScorers(): Promise<TopScorerEntry[]> {
  const { players } = await getCompetitionPlayers();
  return players.filter(p => p.goals > 0).slice(0, 10).map(p => ({
    id: p.id, name: p.name, team: p.team, teamFlag: p.teamFlag,
    goals: p.goals, assists: p.assists, photoUrl: p.photoUrl,
  }));
}

export async function getSuspendedPlayers(): Promise<SuspendedPlayer[]> {
  return [
    { name: 'Kevin De Bruyne', team: 'Belgium', teamFlag: '🇧🇪', reason: 'Blessure', nextMatch: 'Quart de finale' },
  ];
}

export async function fetchPlayerProfile(player: CompetitionPlayerEntry): Promise<PlayerProfileDetail> {
  const base: PlayerProfileDetail = { ...player };

  try {
    const res = await fetch(`${FOTMOB_BASE}/playerData?id=${player.fotmobId}`, { headers: HEADERS });
    if (!res.ok) return base;

    const data = await res.json() as {
      name?: string;
      age?: number;
      height?: string;
      marketValue?: string;
      playerInformation?: { value?: string; title?: string }[];
      primaryTeam?: { teamName?: string };
      positionDescription?: { primaryPosition?: { label?: string } };
      mainLeague?: { stats?: Record<string, unknown> };
    };

    const info = data.playerInformation ?? [];
    const nationality = info.find(i => i.title?.toLowerCase().includes('nationality'))?.value;
    const shirtInfo = info.find(i => i.title?.toLowerCase().includes('shirt'))?.value;
    const stats = data.mainLeague?.stats ?? {};

    const merged: PlayerProfileDetail = {
      ...sanitizePlayer(base),
      name: data.name ?? base.name,
      club: data.primaryTeam?.teamName ?? base.club,
      position: data.positionDescription?.primaryPosition?.label
        ? mapPos(data.positionDescription.primaryPosition.label.toLowerCase())
        : base.position,
      age: data.age ?? null,
      nationality: nationality ?? base.team,
      height: data.height,
      marketValue: data.marketValue,
      shirtNumber: shirtInfo ? parseInt(shirtInfo, 10) || base.shirtNumber : base.shirtNumber,
      yellowCards: toNum(stats.yellowCards),
      redCards: toNum(stats.redCards),
      goals: toNum(stats.goals) || base.goals,
      assists: toNum(stats.assists) || base.assists,
    };
    return merged;
  } catch {
    return base;
  }
}
