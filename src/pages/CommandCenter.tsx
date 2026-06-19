import { useEffect, useMemo, useState } from 'react';
import { AreaChart, Area, ResponsiveContainer, PieChart, Pie } from 'recharts';
import KPIBar from '../components/KPIBar';
import AgentsPanel from '../components/AgentsPanel';
import OperationalMap from '../components/OperationalMap';
import BandFeed from '../components/BandFeed';
import IncidentsPanel from '../components/IncidentsPanel';
import { useTOCStore, AGENT_COUNT } from '../store/tocStore';
import { calculateRiskScore } from '../agents/analytics';
import { fetchMissionSchedule } from '../services/missionFixtures';
import { fetchWeatherForCity, prefetchHostWeather } from '../services/weather';
import { fotmobTeamLogoUrl } from '../services/fotmob';
import CountryLogo from '../components/CountryLogo';
import type { MissionFixture } from '../types';
import type { WeatherSnapshot } from '../services/weather';

const C = {
  bg: '#091321',
  card: '#0e1a2e',
  line: '#18263d',
  primary: '#2979ff',
  success: '#00e676',
  gold: '#f0b429',
  alert: '#ff8b2d',
  critical: '#e5382b',
  text: '#edf3ff',
  muted: '#7f90ab',
};

const RISK_COLORS: Record<string, string> = {
  Météo: '#2979ff',
  Sécurité: '#00e676',
  Transport: '#f0b429',
  Cyber: '#ff8b2d',
  Médical: '#7f90ab',
};

function buildRiskPie(breakdown: ReturnType<typeof calculateRiskScore>['breakdown']) {
  const raw = [
    { name: 'Météo', value: breakdown.weather },
    { name: 'Sécurité', value: breakdown.security },
    { name: 'Transport', value: breakdown.transport },
    { name: 'Cyber', value: breakdown.cyber },
    { name: 'Médical', value: breakdown.medical },
  ];
  const total = raw.reduce((s, e) => s + e.value, 0) || 1;
  return raw.map(e => ({
    name: e.name,
    value: total === 0 ? 20 : Math.max(1, Math.round((e.value / total) * 100)),
    fill: RISK_COLORS[e.name] ?? '#7f90ab',
  }));
}

function pickNextFixture(fixtures: MissionFixture[]): MissionFixture | null {
  const live = fixtures.find(f => f.scheduleStatus === 'live');
  if (live) return live;
  const upcoming = fixtures
    .filter(f => f.scheduleStatus === 'upcoming' && f.kickoffMs >= Date.now())
    .sort((a, b) => a.kickoffMs - b.kickoffMs);
  return upcoming[0] ?? fixtures.find(f => f.scheduleStatus === 'upcoming') ?? fixtures[0] ?? null;
}

const SPARKLINE = [
  { v: 3 }, { v: 5 }, { v: 2 }, { v: 8 }, { v: 6 }, { v: 10 }, { v: 12 }, { v: 8 },
];

function useCountdown(targetMs: number) {
  const [rem, setRem] = useState(Math.max(0, targetMs - Date.now()));
  useEffect(() => {
    const t = setInterval(() => setRem(Math.max(0, targetMs - Date.now())), 1000);
    return () => clearInterval(t);
  }, [targetMs]);
  const h = Math.floor(rem / 3_600_000);
  const m = Math.floor((rem % 3_600_000) / 60_000);
  const s = Math.floor((rem % 60_000) / 1_000);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

function AgentRing({ active, total }: { active: number; total: number }) {
  const pct = total > 0 ? Math.round((active / total) * 100) : 0;
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div style={{ position: 'relative', width: '64px', height: '64px', flexShrink: 0 }}>
      <svg width="64" height="64" viewBox="0 0 70 70">
        <circle cx="35" cy="35" r={r} fill="none" stroke="#162035" strokeWidth="6" />
        <circle cx="35" cy="35" r={r} fill="none" stroke={C.success}
          strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          transform="rotate(-90 35 35)"
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: C.success, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '14px', lineHeight: 1 }}>{pct}%</span>
      </div>
    </div>
  );
}

function Analytics4() {
  const agents = useTOCStore(s => s.agents);
  const incidents = useTOCStore(s => s.incidents);
  const risk = useMemo(() => calculateRiskScore({ agents, incidents }), [agents, incidents]);
  const riskPie = useMemo(() => buildRiskPie(risk.breakdown), [risk.breakdown]);
  const activeAgents = agents.filter(a => a.status !== 'IDLE').length;
  const activeIncidents = incidents.filter(i => i.status === 'ACTIVE').length;
  const [nextMatch, setNextMatch] = useState<MissionFixture | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [scheduleSource, setScheduleSource] = useState<string>('');

  const fallbackMs = useMemo(() => {
    const d = new Date();
    d.setHours(20, 0, 0, 0);
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }, []);
  const nextMatchMs = nextMatch?.kickoffMs ?? fallbackMs;

  const countdown = useCountdown(nextMatchMs);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchMissionSchedule();
        if (cancelled) return;
        const next = pickNextFixture(data.fixtures);
        setNextMatch(next);
        setScheduleSource(data.source);
        prefetchHostWeather().catch(() => {});
        if (next?.city) {
          const w = await fetchWeatherForCity(next.city);
          if (!cancelled) setWeather(w);
        }
      } catch { /* */ }
    })();
    const t = setInterval(async () => {
      try {
        const data = await fetchMissionSchedule(true);
        const next = pickNextFixture(data.fixtures);
        setNextMatch(next);
        if (next?.city) {
          const w = await fetchWeatherForCity(next.city, true);
          setWeather(w);
        }
      } catch { /* */ }
    }, 5 * 60_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const nm: MissionFixture = nextMatch ?? {
    id: 'demo-fallback',
    homeTeam: 'France', awayTeam: 'Argentina', homeFlag: '🇫🇷', awayFlag: '🇦🇷',
    homeTeamId: 6723, awayTeamId: 6706,
    homeLogo: fotmobTeamLogoUrl(6723), awayLogo: fotmobTeamLogoUrl(6706),
    score: { home: 0, away: 0 }, minute: null,
    stadium: 'MetLife Stadium', city: 'New York', stage: 'Group Stage',
    dateKey: '2026-06-13', dateLabel: '13 juin 2026', time: '21:00 UTC', group: '—',
    kickoffMs: fallbackMs, scheduleStatus: 'upcoming',
  };
  const riskColor = ({ FAIBLE: C.success, MOYEN: C.gold, ELEVE: C.alert, CRITIQUE: C.critical } as Record<string, string>)[risk.level] ?? C.alert;
  const matchStatusLabel = nm.scheduleStatus === 'live' ? '● EN DIRECT'
    : nm.scheduleStatus === 'finished' ? 'TERMINÉ' : scheduleSource === 'fotmob' ? 'FotMob' : 'Calendrier';

  const card: React.CSSProperties = { background: C.card, borderRadius: '8px', padding: '10px 12px', border: `1px solid ${C.line}` };
  const label: React.CSSProperties = { color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', whiteSpace: 'nowrap', marginBottom: '6px' };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px', height: '160px', flexShrink: 0 }}>

      {/* 1 — Répartition des risques */}
      <div style={card}>
        <div style={label}>RÉPARTITION DES RISQUES</div>
        <div style={{ display: 'flex', alignItems: 'center', height: '130px', gap: '6px' }}>
          <div style={{ position: 'relative', width: '90px', height: '90px', flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={riskPie} cx="50%" cy="50%" innerRadius={30} outerRadius={42} paddingAngle={2} dataKey="value" startAngle={90} endAngle={-270} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
              <span style={{ color: riskColor, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '18px', lineHeight: 1 }}>{risk.score}</span>
              <span style={{ color: riskColor, fontFamily: 'Rajdhani, sans-serif', fontSize: '8px', fontWeight: 700, letterSpacing: '0.1em' }}>{risk.level}</span>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {riskPie.map(e => (
              <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: e.fill, flexShrink: 0, display: 'inline-block' }} />
                <span style={{ color: C.muted, fontSize: '9px', fontFamily: 'Rajdhani, sans-serif', whiteSpace: 'nowrap' }}>{e.name} {e.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2 — Agents actifs */}
      <div style={card}>
        <div style={label}>AGENTS ACTIFS</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <AgentRing active={activeAgents} total={AGENT_COUNT} />
          <div>
            <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '20px', lineHeight: 1 }}>
              {activeAgents}<span style={{ color: C.muted, fontSize: '11px' }}>/{AGENT_COUNT}</span>
            </div>
            <div style={{ color: C.success, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 600, marginTop: '2px' }}>
              {Math.round((activeAgents / AGENT_COUNT) * 100)}% opérationnels
            </div>
          </div>
        </div>
        <div style={{ height: '40px', marginTop: '8px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={SPARKLINE} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gSpark" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00e676" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#00e676" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="v" stroke="#00e676" strokeWidth={1.2} fill="url(#gSpark)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', marginTop: '3px' }}>
          {activeIncidents} incidents aujourd&apos;hui
        </div>
      </div>

      {/* 3 — Prochain match */}
      <div style={card}>
        <div style={label}>PROCHAIN MATCH</div>
        <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', marginBottom: '8px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {nm.stadium}, {nm.city} · {matchStatusLabel}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
              <CountryLogo logoUrl={nm.homeLogo ?? ''} flag={nm.homeFlag} name={nm.homeTeam} size={30} />
            </div>
            <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {nm.homeTeam.toUpperCase()}
            </div>
            {nm.scheduleStatus !== 'upcoming' && (
              <div style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>{nm.score.home}-{nm.score.away}</div>
            )}
          </div>
          <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '14px', flexShrink: 0 }}>vs</div>
          <div style={{ textAlign: 'center', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
              <CountryLogo logoUrl={nm.awayLogo ?? ''} flag={nm.awayFlag} name={nm.awayTeam} size={30} />
            </div>
            <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {nm.awayTeam.toUpperCase()}
            </div>
          </div>
        </div>
        <div style={{ marginTop: '8px', textAlign: 'center' }}>
          <div style={{ color: C.primary, fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, fontSize: '15px', letterSpacing: '0.04em' }}>
            {nm.scheduleStatus === 'live' ? '● LIVE' : countdown}
          </div>
          {nm.scheduleStatus !== 'live' && (
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', marginTop: '2px' }}>{nm.time}</div>
          )}
        </div>
      </div>

      {/* 4 — Météo (Open-Meteo) */}
      <div style={card}>
        <div style={label}>MÉTÉO · {weather?.source === 'open-meteo' ? 'LIVE' : weather?.source === 'cache' ? 'CACHE' : '…'}</div>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
          <div style={{ fontSize: '38px', lineHeight: 1 }}>{weather?.emoji ?? '🌤️'}</div>
          <div>
            <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '28px', lineHeight: 1 }}>
              {weather ? `${weather.tempC}°C` : '—'}
            </div>
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', marginTop: '3px' }}>
              {weather?.condition ?? 'Chargement...'}
            </div>
            <div style={{ color: '#a8b5cb', fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 600, letterSpacing: '0.06em', marginTop: '2px' }}>
              {weather?.city ?? nm.city}
            </div>
          </div>
        </div>
        <div style={{ marginTop: '10px', display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
          <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px' }}>
            Humidité {weather?.humidity ?? '—'}%
          </span>
          <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px' }}>
            Vent {weather?.windKmh ?? '—'} km/h
          </span>
          {weather && weather.stormProbability >= 35 && (
            <span style={{ color: C.alert, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 700 }}>
              Orage {weather.stormProbability}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <div style={{
      height: '32px', borderTop: `1px solid ${C.line}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: '16px', color: C.muted, background: 'rgba(9,19,33,0.94)', flexShrink: 0,
    }}>
      <button style={{ border: 'none', background: 'none', color: C.muted, cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1, padding: '0 4px' }}>‹</button>
      <span style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', letterSpacing: '0.28em', fontWeight: 700 }}>
        FLUX D&apos;INFORMATION EN TEMPS RÉEL
      </span>
      <button style={{ border: 'none', background: 'none', color: C.muted, cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1, padding: '0 4px' }}>›</button>
    </div>
  );
}

export default function CommandCenter() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)', overflow: 'hidden', background: C.bg }}>
      <KPIBar />

      {/* Zone principale : AgentsPanel pleine hauteur | (map+right + analytics) */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: '8px', padding: '8px', overflow: 'hidden' }}>

        {/* Colonne gauche : AgentsPanel — rectangle pleine hauteur */}
        <AgentsPanel />

        {/* Colonne droite : carte+right-col en haut, analytics en bas */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>

          {/* Ligne du haut : carte + BandFeed/Incidents */}
          <div style={{ display: 'flex', gap: '8px', flex: 1, minHeight: 0 }}>
            {/* Carte opérationnelle — flex-[3] = ~75% */}
            <div style={{ flex: 3, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <OperationalMap />
            </div>

            {/* Colonne droite : 2 cards séparées — réduite à 300px */}
            <div style={{ width: '300px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
              <BandFeed />
              <IncidentsPanel />
            </div>
          </div>

          {/* Ligne du bas : 4 analytics cards */}
          <Analytics4 />
        </div>
      </div>

      <Footer />
    </div>
  );
}
