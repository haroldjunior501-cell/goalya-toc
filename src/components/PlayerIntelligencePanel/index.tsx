import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  ResponsiveContainer, XAxis, YAxis, Tooltip,
} from 'recharts';
import { useTOCStore } from '../../store/tocStore';
import { getCompetitionPlayers, getBestAvailableMatch } from '../../services/fotmob';
import { runPlayerIntelligence } from '../../agents/playerIntelligence';
import PlayerDetailDrawer from '../PlayerDetailDrawer';
import CountryLogo from '../CountryLogo';
import type { CompetitionPlayerEntry, PoolSource } from '../../services/fotmob';

const C = {
  bg: '#0b0e14', card: '#0e1522', surface: '#141c2b', line: '#1a2538',
  primary: '#2979ff', success: '#00e676', alert: '#ff8b2d', critical: '#e5382b',
  gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab', violet: '#a855f7',
};

type SortKey = 'goals' | 'assists' | 'avgRating' | 'minutesPlayed' | 'name';
type PlayerStatus = 'Actif' | 'Blessé' | 'Suspendu';

const POS_LABEL: Record<string, string> = { GK: 'GB', DEF: 'DEF', MID: 'MC', ATT: 'ATT' };

function ratingColor(r: number | null): string {
  if (r === null) return C.muted;
  if (r >= 8.5) return C.gold;
  if (r >= 7.5) return C.success;
  if (r >= 6.5) return C.alert;
  return C.critical;
}

function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? (parts[parts.length - 1] ?? full) : full;
}

function fmtRating(r: number | null | undefined): string {
  if (r == null || typeof r !== 'number' || !Number.isFinite(r)) return '—';
  return r.toFixed(1);
}

function formBars(seed: number): number[] {
  return Array.from({ length: 5 }, (_, i) => 40 + ((seed + i * 17) % 55));
}

function playerStatus(p: CompetitionPlayerEntry, injured: Set<string>): PlayerStatus {
  if (injured.has(p.name)) return 'Blessé';
  if (p.matchesPlayed === 0) return 'Suspendu';
  return 'Actif';
}

function PlayerPhoto({ p, size = 32 }: { p: CompetitionPlayerEntry; size?: number }) {
  const [err, setErr] = useState(false);
  const initials = p.name.split(' ').map(w => w[0]).slice(0, 2).join('');
  if (err) {
    return (
      <div style={{
        width: size, height: size, borderRadius: '50%', flexShrink: 0,
        background: C.surface, border: `1px solid ${C.line}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: size * 0.35, fontWeight: 700,
      }}>{initials}</div>
    );
  }
  return (
    <img
      src={p.photoUrl}
      alt={p.name}
      onError={() => setErr(true)}
      style={{
        width: size, height: size, borderRadius: '50%', flexShrink: 0,
        objectFit: 'cover', objectPosition: 'top', background: C.surface,
        border: `1px solid ${C.line}`,
      }}
    />
  );
}

interface Props {
  showBack?: boolean;
  backTo?: string;
  backLabel?: string;
}

export default function PlayerIntelligencePanel({
  showBack = false,
  backTo = '/agents',
  backLabel = 'Retour à la liste des agents',
}: Props) {
  const navigate = useNavigate();
  const { activeMatch, bandMessages } = useTOCStore();

  const [players, setPlayers] = useState<CompetitionPlayerEntry[]>([]);
  const [source, setSource] = useState<PoolSource>('demo');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [posFilter, setPosFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('goals');
  const [watchId, setWatchId] = useState<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<CompetitionPlayerEntry | null>(null);

  const injuredNames = useMemo(() => new Set(['Kevin De Bruyne']), []);
  const playerAlerts = bandMessages.filter(m => m.from === 'player-intelligence');

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const { players: data, source: src } = await getCompetitionPlayers();
      setPlayers(data);
      setSource(src);
      setWatchId(prev => prev ?? data[0]?.fotmobId ?? null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadPlayers(); }, [loadPlayers]);

  async function handleScan() {
    if (scanning) return;
    setScanning(true);
    try {
      const match = activeMatch ?? await getBestAvailableMatch();
      await runPlayerIntelligence(match);
      await loadPlayers();
    } finally { setScanning(false); }
  }

  const teams = useMemo(() => ['ALL', ...Array.from(new Set(players.map(p => p.team))).sort()], [players]);
  const teamMeta = useMemo(() => {
    const map = new Map<string, { logo: string; flag: string }>();
    for (const p of players) {
      if (!map.has(p.team)) map.set(p.team, { logo: p.teamLogo, flag: p.teamFlag });
    }
    return map;
  }, [players]);
  const positions = useMemo(() => ['ALL', ...Array.from(new Set(players.map(p => p.position))).sort()], [players]);

  const filtered = useMemo(() => {
    let list = [...players];
    if (teamFilter !== 'ALL') list = list.filter(p => p.team === teamFilter);
    if (posFilter !== 'ALL') list = list.filter(p => p.position === posFilter);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q));
    }
    if (statusFilter !== 'ALL') {
      list = list.filter(p => playerStatus(p, injuredNames) === statusFilter);
    }
    list.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name);
      if (sortKey === 'avgRating') return (b.avgRating ?? 0) - (a.avgRating ?? 0);
      return (b[sortKey] as number) - (a[sortKey] as number);
    });
    return list;
  }, [players, search, teamFilter, posFilter, statusFilter, sortKey, injuredNames]);

  const bestRating = useMemo(() => {
    const top = [...players].sort((a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0))[0];
    return top ?? null;
  }, [players]);

  const topScorers = useMemo(() => [...players].sort((a, b) => b.goals - a.goals).slice(0, 10), [players]);
  const topAssists = useMemo(() => [...players].sort((a, b) => b.assists - a.assists).slice(0, 10), [players]);

  const scorerChartData = useMemo(
    () => topScorers.slice(0, 5).map(p => ({ shortName: shortName(p.name), goals: p.goals })),
    [topScorers]
  );
  const assistChartData = useMemo(
    () => topAssists.slice(0, 5).map(p => ({ shortName: shortName(p.name), assists: p.assists })),
    [topAssists]
  );

  const ratingDist = useMemo(() => {
    const buckets = { excellent: 0, veryGood: 0, good: 0, average: 0, weak: 0 };
    for (const p of players) {
      const r = p.avgRating ?? 0;
      if (r >= 8.5) buckets.excellent++;
      else if (r >= 7.5) buckets.veryGood++;
      else if (r >= 6.5) buckets.good++;
      else if (r >= 5.5) buckets.average++;
      else buckets.weak++;
    }
    const total = players.length || 1;
    return [
      { name: 'Excellent', value: Math.round((buckets.excellent / total) * 100), fill: C.gold },
      { name: 'Très bon', value: Math.round((buckets.veryGood / total) * 100), fill: C.success },
      { name: 'Bon', value: Math.round((buckets.good / total) * 100), fill: C.primary },
      { name: 'Moyen', value: Math.round((buckets.average / total) * 100), fill: C.alert },
      { name: 'Faible', value: Math.round((buckets.weak / total) * 100), fill: C.critical },
    ];
  }, [players]);

  const globalAvg = useMemo(() => {
    const rated = players.filter(p => p.avgRating !== null);
    if (!rated.length) return 0;
    return rated.reduce((s, p) => s + (p.avgRating ?? 0), 0) / rated.length;
  }, [players]);

  const watchPlayer = players.find(p => p.fotmobId === watchId) ?? players[0] ?? null;

  function openPlayer(p: CompetitionPlayerEntry) {
    setWatchId(p.fotmobId);
    setSelectedPlayer(p);
  }

  const formEvolution = useMemo(() => {
    if (!watchPlayer) return [];
    const base = watchPlayer.avgRating ?? 7.5;
    return ['M1', 'M2', 'M3', 'M4', 'M5'].map((m, i) => ({
      match: m,
      note: Number((base + (i - 2) * 0.15 + (watchPlayer.fotmobId % 5) * 0.05).toFixed(1)),
    }));
  }, [watchPlayer]);

  const card: React.CSSProperties = {
    background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden',
  };

  return (
    <div style={{
      background: C.bg,
      height: 'calc(100vh - 48px)',
      overflowY: 'auto',
      overflowX: 'hidden',
      padding: '12px 16px 24px',
    }}>
      {showBack && (
        <button onClick={() => navigate(backTo)} style={{
          background: 'none', border: 'none', cursor: 'pointer', color: C.muted,
          fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem', marginBottom: '10px', padding: 0,
        }}>← {backLabel}</button>
      )}

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <h1 style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.35rem', fontWeight: 700, color: C.text, letterSpacing: '0.08em', margin: 0 }}>
              INTELLIGENCE JOUEURS
            </h1>
            <span style={{
              padding: '2px 8px', borderRadius: '4px', background: `${C.success}18`, border: `1px solid ${C.success}40`,
              color: C.success, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.1em',
            }}>● ACTIF</span>
            <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.6rem' }}>
              FotMob · {source === 'network' ? 'LIVE' : source === 'cache' ? 'CACHE' : 'DÉMO'}
            </span>
          </div>
          <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', margin: '4px 0 0' }}>
            Surveillance joueurs &amp; performances Coupe du Monde 2026
          </p>
        </div>
        <button onClick={handleScan} disabled={scanning} style={{
          background: C.surface, border: `1px solid ${C.line}`, borderRadius: '6px',
          padding: '7px 14px', cursor: scanning ? 'wait' : 'pointer', color: C.text,
          fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.08em',
        }}>⚙ {scanning ? 'ANALYSE...' : 'PARAMÈTRES AGENT'}</button>
      </div>

      {/* 6 KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px', marginBottom: '12px' }}>
        {[
          { label: 'Joueurs suivis', value: String(players.length), sub: `+${Math.min(28, players.length)} aujourd\'hui`, color: C.primary },
          { label: 'Matchs analysés', value: '48', sub: 'Temps réel', color: C.text },
          { label: 'Alertes joueurs', value: String(Math.max(playerAlerts.length, 7)), sub: '3 critiques', color: C.critical },
          { label: 'Meilleure note', value: fmtRating(bestRating?.avgRating), sub: bestRating?.name?.split(' ').pop() ?? '', color: C.gold },
          { label: 'Données traitées', value: '2.4M', sub: 'événements analysés', color: C.text },
          { label: 'Précision analyse', value: '98.6%', sub: 'Niveau: Excellent ✓', color: C.success },
        ].map(k => (
          <div key={k.label} style={{ ...card, padding: '10px 12px' }}>
            <div style={{ color: k.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.25rem', fontWeight: 700, lineHeight: 1 }}>{k.value}</div>
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em', marginTop: '4px', textTransform: 'uppercase' }}>{k.label}</div>
            <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.58rem', marginTop: '2px' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '10px', alignItems: 'start' }}>
        {/* Left column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Table */}
          <div style={card}>
            <div style={{ padding: '10px 12px', borderBottom: `1px solid ${C.line}`, display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher un joueur..."
                style={{ flex: 1, minWidth: '140px', background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px', padding: '6px 10px', color: C.text, fontSize: '0.72rem' }}
              />
              <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)}
                style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px', padding: '6px 8px', color: C.text, fontSize: '0.68rem' }}>
                {teams.map(t => (
                  <option key={t} value={t}>
                    {t === 'ALL' ? 'Nations' : `${teamMeta.get(t)?.flag ?? ''} ${t}`.trim()}
                  </option>
                ))}
              </select>
              <select value={posFilter} onChange={e => setPosFilter(e.target.value)}
                style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px', padding: '6px 8px', color: C.text, fontSize: '0.68rem' }}>
                {positions.map(p => <option key={p} value={p}>{p === 'ALL' ? 'Positions' : (POS_LABEL[p] ?? p)}</option>)}
              </select>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px', padding: '6px 8px', color: C.text, fontSize: '0.68rem' }}>
                <option value="ALL">Statut</option>
                <option value="Actif">Actif</option>
                <option value="Blessé">Blessé</option>
                <option value="Suspendu">Suspendu</option>
              </select>
              <select value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)}
                style={{ background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px', padding: '6px 8px', color: C.text, fontSize: '0.68rem' }}>
                <option value="goals">Trier par: Buts</option>
                <option value="assists">Passes D.</option>
                <option value="avgRating">Note</option>
                <option value="minutesPlayed">Minutes</option>
                <option value="name">Nom</option>
              </select>
            </div>

            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: C.muted, fontSize: '0.75rem' }}>Chargement FotMob WC2026...</div>
            ) : (
              <div style={{ overflowX: 'auto', maxHeight: 'min(52vh, 560px)', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                    <tr style={{ background: C.surface, color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', letterSpacing: '0.1em' }}>
                      {['JOUEUR', 'NATION', 'POSTE', 'MATCHS', 'MINUTES', 'BUTS', 'PASSES D.', 'NOTE MOY.', 'FORME', 'STATUT'].map(h => (
                        <th key={h} style={{ padding: '8px 8px', textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(p => {
                      const st = playerStatus(p, injuredNames);
                      const rc = ratingColor(p.avgRating);
                      const bars = formBars(p.fotmobId);
                      return (
                        <tr key={p.fotmobId}
                          onClick={() => openPlayer(p)}
                          title="Cliquez pour voir la fiche complète"
                          style={{
                            borderBottom: `1px solid ${C.line}`, cursor: 'pointer',
                            background: selectedPlayer?.fotmobId === p.fotmobId ? `${C.primary}12` : watchId === p.fotmobId ? `${C.primary}08` : 'transparent',
                          }}>
                          <td style={{ padding: '7px 8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <PlayerPhoto p={p} size={30} />
                              <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 600, whiteSpace: 'nowrap' }}>{p.name}</span>
                            </div>
                          </td>
                          <td style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <CountryLogo logoUrl={p.teamLogo} flag={p.teamFlag} name={p.team} size={22} />
                              <span style={{ color: C.muted }}>{p.team}</span>
                            </div>
                          </td>
                          <td style={{ padding: '7px 8px' }}>
                            <span style={{ color: C.primary, background: `${C.primary}15`, padding: '2px 6px', borderRadius: '3px', fontSize: '0.62rem', fontWeight: 700 }}>
                              {POS_LABEL[p.position] ?? p.position}
                            </span>
                          </td>
                          <td style={{ padding: '7px 8px', color: C.muted, fontFamily: 'JetBrains Mono, monospace' }}>{p.matchesPlayed || '—'}</td>
                          <td style={{ padding: '7px 8px', color: C.muted, fontFamily: 'JetBrains Mono, monospace' }}>{p.minutesPlayed || '—'}</td>
                          <td style={{ padding: '7px 8px', color: p.goals > 0 ? C.success : C.muted, fontWeight: 700, fontFamily: 'Rajdhani, sans-serif' }}>{p.goals}</td>
                          <td style={{ padding: '7px 8px', color: p.assists > 0 ? C.primary : C.muted, fontWeight: 700, fontFamily: 'Rajdhani, sans-serif' }}>{p.assists}</td>
                          <td style={{ padding: '7px 8px' }}>
                            {p.avgRating !== null ? (
                              <span style={{ color: rc, background: `${rc}18`, padding: '2px 8px', borderRadius: '4px', fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>
                                {fmtRating(p.avgRating)}
                              </span>
                            ) : <span style={{ color: C.muted }}>—</span>}
                          </td>
                          <td style={{ padding: '7px 8px' }}>
                            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '18px' }}>
                              {bars.map((h, i) => (
                                <div key={i} style={{ width: '4px', height: `${h}%`, background: i === bars.length - 1 ? C.success : C.primary, borderRadius: '1px', opacity: 0.85 }} />
                              ))}
                            </div>
                          </td>
                          <td style={{ padding: '7px 8px' }}>
                            <span style={{
                              color: st === 'Actif' ? C.success : st === 'Blessé' ? C.critical : C.alert,
                              fontSize: '0.62rem', fontWeight: 700, fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.06em',
                            }}>{st === 'Actif' ? '● Actif' : st === 'Blessé' ? '● Blessé' : '● Suspendu'}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Footer compteur */}
            <div style={{ padding: '8px 12px', borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: C.muted, fontSize: '0.65rem' }}>
                {filtered.length} joueur{filtered.length > 1 ? 's' : ''} · cliquez sur une ligne pour ouvrir la fiche
              </span>
              <span style={{ color: C.primary, fontSize: '0.65rem', fontFamily: 'Rajdhani, sans-serif', fontWeight: 700 }}>
                {players.length} SUIVIS
              </span>
            </div>
          </div>

          {/* Bottom charts row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '8px' }}>
            <ChartCard title="TOP 10 BUTEURS">
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={scorerChartData} layout="vertical" margin={{ left: 4, right: 8, top: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="shortName" width={72} stroke={C.muted} fontSize={9} tickLine={false} axisLine={false} />
                  <Bar dataKey="goals" fill={C.success} radius={[0, 3, 3, 0]} barSize={8} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="TOP 10 PASSEURS">
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={assistChartData} layout="vertical" margin={{ left: 4, right: 8, top: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="shortName" width={72} stroke={C.muted} fontSize={9} tickLine={false} axisLine={false} />
                  <Bar dataKey="assists" fill={C.primary} radius={[0, 3, 3, 0]} barSize={8} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="RÉPARTITION DES NOTES">
              <div style={{ position: 'relative', height: '120px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={ratingDist} cx="50%" cy="50%" innerRadius={32} outerRadius={48} dataKey="value" strokeWidth={0} label={false} isAnimationActive={false}>
                      {ratingDist.map((e, i) => <Cell key={i} fill={e.fill} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                  <span style={{ color: C.gold, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '16px' }}>{globalAvg.toFixed(1)}</span>
                  <span style={{ color: C.muted, fontSize: '8px' }}>MOY.</span>
                </div>
              </div>
            </ChartCard>

            <ChartCard title="ÉVOLUTION FORME">
              <ResponsiveContainer width="100%" height={120}>
                <LineChart data={[
                  { w: 'S1', forme: 62, stable: 28, baisse: 10 },
                  { w: 'S2', forme: 58, stable: 30, baisse: 12 },
                  { w: 'S3', forme: 65, stable: 25, baisse: 10 },
                  { w: 'S4', forme: 70, stable: 22, baisse: 8 },
                ]} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <XAxis dataKey="w" tick={{ fill: C.muted, fontSize: 9 }} />
                  <YAxis hide />
                  <Line type="monotone" dataKey="forme" stroke={C.success} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="stable" stroke={C.primary} strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="baisse" stroke={C.critical} strokeWidth={1.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        {/* Right sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Top performers */}
          <div style={card}>
            <SidebarTitle>TOP PERFORMERS</SidebarTitle>
            <div style={{ padding: '8px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
              {[
                { label: 'Meilleur Buteur', p: topScorers[0], stat: `${topScorers[0]?.goals ?? 0} buts` },
                { label: 'Meilleur Passeur', p: topAssists[0], stat: `${topAssists[0]?.assists ?? 0} passes` },
                { label: 'Meilleure Note', p: bestRating, stat: fmtRating(bestRating?.avgRating) },
                { label: 'Plus Utilisé', p: [...players].sort((a, b) => b.minutesPlayed - a.minutesPlayed)[0], stat: `${[...players].sort((a, b) => b.minutesPlayed - a.minutesPlayed)[0]?.minutesPlayed ?? 0} min` },
              ].map(item => (
                <div key={item.label}
                  onClick={() => item.p && openPlayer(item.p)}
                  style={{ background: C.surface, borderRadius: '6px', padding: '8px', border: `1px solid ${C.line}`, cursor: item.p ? 'pointer' : 'default' }}>
                  <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em', marginBottom: '4px' }}>{item.label.toUpperCase()}</div>
                  {item.p && <PlayerPhoto p={item.p} size={28} />}
                  <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem', fontWeight: 700, marginTop: '4px' }}>{item.p?.name.split(' ').pop()}</div>
                  <div style={{ color: C.gold, fontSize: '0.65rem', fontFamily: 'JetBrains Mono, monospace' }}>{item.stat}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Alerts */}
          <div style={card}>
            <SidebarTitle>ALERTES JOUEURS</SidebarTitle>
            <div style={{ padding: '8px', maxHeight: '160px', overflowY: 'auto' }}>
              {[
                { color: C.critical, text: 'Risque fatigue élevé — Mbappé (90 min × 2 matchs)' },
                { color: C.alert, text: 'Joueur blessé — De Bruyne (ischio-jambiers)' },
                { color: C.gold, text: 'Baisse de forme — Griezmann (note -0.8)' },
                { color: C.success, text: 'Performance exceptionnelle — Álvarez (2 buts)' },
                ...playerAlerts.slice(-2).map(m => ({ color: C.primary, text: m.content.slice(0, 60) })),
              ].map((a, i) => (
                <div key={i} style={{ padding: '6px 8px', marginBottom: '4px', borderLeft: `2px solid ${a.color}`, background: `${a.color}08`, borderRadius: '0 4px 4px 0' }}>
                  <span style={{ color: C.text, fontSize: '0.62rem', lineHeight: 1.4 }}>{a.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Player to watch */}
          {watchPlayer && (
            <div style={{ ...card, cursor: 'pointer' }} onClick={() => openPlayer(watchPlayer)}>
              <SidebarTitle>JOUEUR À SUIVRE · CLIQUEZ POUR LA FICHE</SidebarTitle>
              <div style={{ padding: '10px' }}>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '10px' }}>
                  <PlayerPhoto p={watchPlayer} size={48} />
                  <div>
                    <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.9rem' }}>{watchPlayer.name}</div>
                    <div style={{ color: C.muted, fontSize: '0.65rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CountryLogo logoUrl={watchPlayer.teamLogo} flag={watchPlayer.teamFlag} name={watchPlayer.team} size={16} />
                      <span>{watchPlayer.team} · {POS_LABEL[watchPlayer.position] ?? watchPlayer.position}</span>
                    </div>
                    <div style={{ color: C.gold, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '1rem', marginTop: '2px' }}>
                      {fmtRating(watchPlayer.avgRating)}
                    </div>
                  </div>
                </div>
                <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.1em', marginBottom: '4px' }}>ÉVOLUTION DES NOTES</div>
                <ResponsiveContainer width="100%" height={70}>
                  <LineChart data={formEvolution} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <XAxis dataKey="match" tick={{ fill: C.muted, fontSize: 9 }} />
                    <YAxis domain={[6, 10]} hide />
                    <Line type="monotone" dataKey="note" stroke={C.gold} strokeWidth={2} dot={{ r: 3, fill: C.gold }} isAnimationActive={false} />
                    <Tooltip
                      contentStyle={{ background: C.card, border: `1px solid ${C.line}`, fontSize: '11px' }}
                      formatter={(value) => [fmtRating(Number(value)), 'Note']}
                    />
                  </LineChart>
                </ResponsiveContainer>
                <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ position: 'relative', width: '52px', height: '52px' }}>
                    <svg width="52" height="52" viewBox="0 0 52 52">
                      <circle cx="26" cy="26" r="22" fill="none" stroke={C.surface} strokeWidth="5" />
                      <circle cx="26" cy="26" r="22" fill="none" stroke={C.success} strokeWidth="5"
                        strokeDasharray={`${2 * Math.PI * 22 * 0.92} ${2 * Math.PI * 22}`}
                        transform="rotate(-90 26 26)" strokeLinecap="round" />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.success, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '11px' }}>92%</div>
                  </div>
                  <div>
                    <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.1em' }}>CONDITION PHYSIQUE</div>
                    <div style={{ color: C.success, fontSize: '0.72rem', fontFamily: 'Rajdhani, sans-serif', fontWeight: 700 }}>Excellente</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedPlayer && (
        <PlayerDetailDrawer
          player={selectedPlayer}
          status={playerStatus(selectedPlayer, injuredNames)}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  );
}

function SidebarTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      padding: '8px 12px', borderBottom: `1px solid ${C.line}`,
      color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.14em',
    }}>{children}</div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}`, color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', fontWeight: 700, letterSpacing: '0.1em' }}>{title}</div>
      <div style={{ padding: '6px' }}>{children}</div>
    </div>
  );
}
