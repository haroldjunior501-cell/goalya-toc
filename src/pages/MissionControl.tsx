import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Check, CloudRain, ShieldAlert, RefreshCw } from 'lucide-react';
import { initBand } from '../services/band';
import { runWeatherScenario, runNormalScenario, runSecurityScenario } from '../agents/orchestrator';
import { useTOCStore } from '../store/tocStore';
import {
  fetchMissionSchedule,
  groupFixturesByDate,
  calendarDaysForMonth,
  uniqueFilterOptions,
  type MissionSchedulePayload,
  type TournamentSnapshot,
} from '../services/missionFixtures';
import type { MissionFixture, Scenario } from '../types';
import ApiHealthPill from '../components/ApiHealthPill';

const C = {
  bg: '#0b0e14', card: '#0e1522', surface: '#141c2b', line: '#1a2538',
  primary: '#2979ff', alert: '#ff8b2d', critical: '#e5382b',
  success: '#00e676', gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab',
};

const SCENARIO_META: Record<Scenario, { label: string; desc: string; color: string; Icon: React.ComponentType<{ size?: number; color?: string }> }> = {
  NORMAL:   { label: 'MATCH NORMAL',   desc: 'Supervision standard — tous agents en veille active', color: C.success, Icon: Check },
  WEATHER:  { label: 'INCIDENT MÉTÉO', desc: 'Orage imminent — activation protocole storm response', color: C.alert,   Icon: CloudRain },
  SECURITY: { label: 'CRISE SÉCURITÉ', desc: 'Intrusion zone sensible — escalade sécurité niveau 4', color: C.critical, Icon: ShieldAlert },
};

const card: React.CSSProperties = {
  background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden',
};

function TeamLogo({ url, flag, size = 22 }: { url?: string; flag: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (err || !url) return <span style={{ fontSize: size * 0.85 }}>{flag}</span>;
  return (
    <img src={url} alt="" onError={() => setErr(true)} style={{
      width: size, height: size, objectFit: 'contain', flexShrink: 0,
    }} />
  );
}

function statusBadge(s: MissionFixture['scheduleStatus']) {
  if (s === 'live') return { text: 'EN DIRECT', color: C.critical };
  if (s === 'finished') return { text: 'TERMINÉ', color: C.muted };
  return { text: 'À VENIR', color: C.primary };
}

function sourceLabel(source: MissionSchedulePayload['source']): { text: string; color: string } {
  if (source === 'fotmob') return { text: 'FotMob · LIVE', color: C.success };
  if (source === 'cache') return { text: 'FotMob · CACHE', color: C.gold };
  return { text: 'Mode démo', color: C.muted };
}

function SelectFilter({ label, value, options, onChange }: {
  label: string; value: string; options: string[]; onChange: (v: string) => void;
}) {
  return (
    <div style={{ marginBottom: '8px' }}>
      <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.12em', marginBottom: '4px' }}>{label}</div>
      <select value={value} onChange={e => onChange(e.target.value)} style={{
        width: '100%', background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px',
        padding: '6px 8px', color: C.text, fontSize: '0.68rem',
      }}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

const EMPTY_FIXTURES: MissionFixture[] = [];

export default function MissionControl() {
  const navigate = useNavigate();
  const { setTOCStatus } = useTOCStore();

  const [payload, setPayload] = useState<MissionSchedulePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<MissionFixture | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [scenario, setScenario] = useState<Scenario>('NORMAL');
  const [activating, setActivating] = useState(false);

  const [phaseF, setPhaseF] = useState('Toutes');
  const [groupF, setGroupF] = useState('Tous');
  const [stadiumF, setStadiumF] = useState('Tous');
  const [statusF, setStatusF] = useState('Tous');

  const fixtures = useMemo(() => payload?.fixtures ?? EMPTY_FIXTURES, [payload?.fixtures]);
  const stats: TournamentSnapshot = payload?.stats ?? {
    programmed: 0, live: 0, finished: 0, upcoming: 0,
    hostStadiums: 16, qualifiedNations: 48, goals: 0, assists: 0, redCards: 0, avgRating: 0,
  };

  const load = useCallback(async (force = false) => {
    if (force) setRefreshing(true); else setLoading(true);
    try {
      await initBand();
      const data = await fetchMissionSchedule(force);
      setPayload(data);
      setSelected(prev => {
        if (prev && data.fixtures.some(f => f.id === prev.id)) return data.fixtures.find(f => f.id === prev.id)!;
        const featured = data.fixtures.find(f => f.homeTeam === 'France' && f.awayTeam === 'Argentina')
          ?? data.fixtures.find(f => f.scheduleStatus === 'live')
          ?? data.fixtures.find(f => f.scheduleStatus === 'upcoming')
          ?? data.fixtures[0] ?? null;
        return featured;
      });
      setSelectedDate(prev => {
        if (prev) return prev;
        if (!data.fixtures.length) return prev;
        const first = data.fixtures.find(f => f.scheduleStatus === 'upcoming') ?? data.fixtures[0];
        return first.dateKey;
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filterOpts = useMemo(() => uniqueFilterOptions(fixtures), [fixtures]);
  const datesWithMatches = useMemo(() => new Set(fixtures.map(f => f.dateKey)), [fixtures]);
  const liveDates = useMemo(() => new Set(fixtures.filter(f => f.scheduleStatus === 'live').map(f => f.dateKey)), [fixtures]);

  const filtered = useMemo(() => {
    let list = [...fixtures];
    if (selectedDate) list = list.filter(f => f.dateKey === selectedDate);
    if (phaseF !== 'Toutes') list = list.filter(f => f.stage === phaseF);
    if (groupF !== 'Tous') list = list.filter(f => f.group === groupF);
    if (stadiumF !== 'Tous') list = list.filter(f => f.stadium === stadiumF);
    if (statusF === 'EN DIRECT') list = list.filter(f => f.scheduleStatus === 'live');
    else if (statusF === 'À VENIR') list = list.filter(f => f.scheduleStatus === 'upcoming');
    else if (statusF === 'TERMINÉ') list = list.filter(f => f.scheduleStatus === 'finished');
    return list;
  }, [fixtures, selectedDate, phaseF, groupF, stadiumF, statusF]);

  const grouped = useMemo(() => groupFixturesByDate(filtered), [filtered]);
  const calendarCells = useMemo(() => calendarDaysForMonth(2026, 6), []);
  const src = payload ? sourceLabel(payload.source) : { text: '…', color: C.muted };

  function resetFilters() {
    setPhaseF('Toutes'); setGroupF('Tous'); setStadiumF('Tous'); setStatusF('Tous');
    if (fixtures.length) setSelectedDate(fixtures[0].dateKey);
  }

  async function handleLaunch() {
    if (activating || !selected) return;
    setActivating(true);
    setTOCStatus('STANDBY');
    try {
      await initBand(true);
      if (scenario === 'WEATHER') runWeatherScenario(selected).catch(console.error);
      else if (scenario === 'SECURITY') runSecurityScenario(selected).catch(console.error);
      else runNormalScenario(selected).catch(console.error);
      navigate('/agents');
    } catch (e) {
      console.error(e);
      setActivating(false);
    }
  }

  return (
    <div style={{
      background: C.bg, height: 'calc(100vh - 48px)', overflowY: 'auto', overflowX: 'hidden',
      padding: '12px 16px 24px',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.35rem', fontWeight: 700, color: C.text, letterSpacing: '0.08em', margin: 0 }}>
              SÉLECTION DE MISSION
            </h1>
            <span style={{
              padding: '2px 8px', borderRadius: '4px', background: `${src.color}18`, border: `1px solid ${src.color}40`,
              color: src.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.1em',
            }}>● {src.text}</span>
            {stats.live > 0 && (
              <span style={{ color: C.critical, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700 }}>
                {stats.live} EN DIRECT
              </span>
            )}
          </div>
          <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', margin: '4px 0 0' }}>
            Calendrier CDM 2026 synchronisé — {stats.programmed} matchs · {stats.qualifiedNations} nations
            {payload && (
              <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.62rem', marginLeft: '8px' }}>
                sync {new Date(payload.syncedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </p>
          <ApiHealthPill />
        </div>
        <button onClick={() => load(true)} disabled={refreshing} style={{
          background: C.surface, border: `1px solid ${C.line}`, borderRadius: '6px',
          padding: '7px 12px', cursor: refreshing ? 'wait' : 'pointer', color: C.text,
          fontFamily: 'Rajdhani, sans-serif', fontSize: '0.65rem', fontWeight: 700,
          display: 'flex', alignItems: 'center', gap: '6px',
        }}>
          <RefreshCw size={14} color={C.primary} /> {refreshing ? 'SYNC...' : 'ACTUALISER'}
        </button>
      </div>

      {/* KPIs — données réelles FotMob */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px', marginBottom: '12px' }}>
        {[
          { label: 'Matchs programmés', value: String(stats.programmed), sub: 'CDM 2026', color: C.primary },
          { label: 'Matchs en cours', value: String(stats.live), sub: stats.live ? '● live' : 'aucun', color: stats.live ? C.critical : C.muted },
          { label: 'Terminés', value: String(stats.finished), sub: 'résultats', color: C.muted },
          { label: 'À venir', value: String(stats.upcoming), sub: 'calendrier', color: C.text },
          { label: 'Stades hôtes', value: String(stats.hostStadiums), sub: 'USA/CAN/MEX', color: C.gold },
          { label: 'Pays qualifiés', value: String(stats.qualifiedNations), sub: 'équipes', color: C.success },
        ].map(k => (
          <div key={k.label} style={{ ...card, padding: '10px 12px' }}>
            <div style={{ color: k.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.2rem', fontWeight: 700, lineHeight: 1 }}>{k.value}</div>
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em', marginTop: '4px', textTransform: 'uppercase' }}>{k.label}</div>
            <div style={{ color: C.muted, fontSize: '0.58rem', marginTop: '2px' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div style={{ ...card, padding: '60px', textAlign: 'center', color: C.muted, fontSize: '0.8rem' }}>
          Synchronisation FotMob WC2026...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 320px', gap: '10px', alignItems: 'start' }}>

          {/* Filtres + Calendrier */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={card}>
              <PanelTitle>FILTRES RAPIDES</PanelTitle>
              <div style={{ padding: '10px 12px' }}>
                <SelectFilter label="PHASE" value={phaseF} options={filterOpts.phases} onChange={setPhaseF} />
                <SelectFilter label="GROUPE" value={groupF} options={filterOpts.groups} onChange={setGroupF} />
                <SelectFilter label="STADE" value={stadiumF} options={filterOpts.stadiums} onChange={setStadiumF} />
                <SelectFilter label="STATUT" value={statusF} options={['Tous', 'EN DIRECT', 'À VENIR', 'TERMINÉ']} onChange={setStatusF} />
                <button onClick={resetFilters} style={{
                  width: '100%', marginTop: '4px', padding: '6px', background: C.surface,
                  border: `1px solid ${C.line}`, borderRadius: '4px', color: C.muted, cursor: 'pointer',
                  fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.1em',
                }}>RÉINITIALISER</button>
              </div>
            </div>

            <div style={card}>
              <PanelTitle>CALENDRIER — JUIN 2026</PanelTitle>
              <div style={{ padding: '10px 12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '6px' }}>
                  {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                    <div key={`${d}-${i}`} style={{ textAlign: 'center', color: C.muted, fontSize: '9px', fontFamily: 'Rajdhani, sans-serif', fontWeight: 700 }}>{d}</div>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px' }}>
                  {calendarCells.map((day, i) => {
                    if (day === null) return <div key={`e-${i}`} />;
                    const dk = `2026-06-${String(day).padStart(2, '0')}`;
                    const hasMatch = datesWithMatches.has(dk);
                    const isLive = liveDates.has(dk);
                    const isSelected = selectedDate === dk;
                    return (
                      <button key={dk} onClick={() => hasMatch && setSelectedDate(dk)} disabled={!hasMatch} style={{
                        aspectRatio: '1', border: 'none', borderRadius: '4px', cursor: hasMatch ? 'pointer' : 'default',
                        background: isSelected ? C.primary : isLive ? `${C.critical}35` : hasMatch ? `${C.primary}12` : 'transparent',
                        color: isSelected ? '#fff' : isLive ? C.critical : hasMatch ? C.primary : `${C.muted}33`,
                        fontFamily: 'JetBrains Mono, monospace', fontSize: '10px', fontWeight: isSelected ? 700 : 400,
                      }}>{day}</button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Tableau matchs */}
          <div style={card}>
            <div style={{ padding: '10px 14px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.12em' }}>MATCHS PROGRAMMÉS</span>
              <span style={{ color: C.muted, fontSize: '0.62rem' }}>{filtered.length} / {fixtures.length}</span>
            </div>
            <div style={{ maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
              {grouped.length === 0 ? (
                <div style={{ padding: '48px', textAlign: 'center', color: C.muted, fontSize: '0.72rem' }}>Aucun match pour ces filtres</div>
              ) : grouped.map(group => (
                <div key={group.dateKey}>
                  <div style={{
                    padding: '8px 14px', background: C.surface, color: C.muted,
                    fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.14em',
                    position: 'sticky', top: 0, zIndex: 2,
                  }}>{group.dateLabel.toUpperCase()}</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
                    <thead>
                      <tr style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em' }}>
                        {['HEURE', 'MATCH', 'GROUPE', 'STADE', 'VILLE', 'STATUT', ''].map(h => (
                          <th key={h} style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 700 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {group.matches.map(m => {
                        const st = statusBadge(m.scheduleStatus);
                        const isSel = selected?.id === m.id;
                        return (
                          <tr key={m.id} onClick={() => setSelected(m)} style={{
                            borderBottom: `1px solid ${C.line}`, cursor: 'pointer',
                            background: isSel ? `${C.primary}10` : 'transparent',
                          }}>
                            <td style={{ padding: '8px 10px', color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.62rem', whiteSpace: 'nowrap' }}>{m.time.replace(' UTC', '')}</td>
                            <td style={{ padding: '8px 10px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <TeamLogo url={m.homeLogo} flag={m.homeFlag} size={18} />
                                <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 600, fontSize: '0.68rem' }}>{m.homeTeam.toUpperCase()}</span>
                                <span style={{ color: C.muted, fontSize: '0.62rem' }}>vs</span>
                                <TeamLogo url={m.awayLogo} flag={m.awayFlag} size={18} />
                                <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 600, fontSize: '0.68rem' }}>{m.awayTeam.toUpperCase()}</span>
                                {m.scheduleStatus === 'live' && (
                                  <span style={{ color: C.critical, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.62rem', fontWeight: 700, marginLeft: '4px' }}>
                                    {m.score.home}-{m.score.away} {m.minute != null ? `${m.minute}'` : ''}
                                  </span>
                                )}
                                {m.scheduleStatus === 'finished' && (
                                  <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.62rem', marginLeft: '4px' }}>
                                    {m.score.home}-{m.score.away}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '8px 10px', color: C.primary, fontSize: '0.62rem', fontWeight: 700 }}>{m.group}</td>
                            <td style={{ padding: '8px 10px', color: C.muted, fontSize: '0.62rem', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.stadium}</td>
                            <td style={{ padding: '8px 10px', color: C.muted, fontSize: '0.62rem' }}>{m.city}</td>
                            <td style={{ padding: '8px 10px' }}>
                              <span style={{
                                color: st.color, background: `${st.color}18`, padding: '2px 7px', borderRadius: '3px',
                                fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', fontWeight: 700,
                              }}>{st.text}</span>
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <button onClick={e => { e.stopPropagation(); setSelected(m); }} style={{
                                width: '26px', height: '26px', borderRadius: '50%', border: 'none', cursor: 'pointer',
                                background: isSel ? C.primary : `${C.primary}20`, color: isSel ? '#fff' : C.primary,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                              }}><Play size={11} fill={isSel ? '#fff' : C.primary} /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </div>

          {/* Panneau lancement */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={card}>
              <PanelTitle>SÉLECTIONNER UN SCÉNARIO</PanelTitle>
              <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(Object.entries(SCENARIO_META) as [Scenario, typeof SCENARIO_META[Scenario]][]).map(([key, meta]) => {
                  const active = scenario === key;
                  const Icon = meta.Icon;
                  return (
                    <button key={key} onClick={() => setScenario(key)} style={{
                      background: active ? `${meta.color}10` : C.surface,
                      border: `1px solid ${active ? meta.color : C.line}`,
                      borderRadius: '6px', padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                      display: 'flex', gap: '10px', alignItems: 'flex-start',
                    }}>
                      <div style={{
                        width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                        background: active ? `${meta.color}22` : C.card,
                        border: `1px solid ${active ? meta.color : C.line}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}><Icon size={14} color={active ? meta.color : C.muted} /></div>
                      <div>
                        <div style={{ color: active ? meta.color : C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem', fontWeight: 700 }}>{meta.label}</div>
                        <div style={{ color: C.muted, fontSize: '0.62rem', marginTop: '2px', lineHeight: 1.35 }}>{meta.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {selected && (
              <div style={card}>
                <PanelTitle>RÉSUMÉ DE MISSION</PanelTitle>
                <div style={{ padding: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', marginBottom: '12px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <TeamLogo url={selected.homeLogo} flag={selected.homeFlag} size={36} />
                      <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.72rem', marginTop: '4px' }}>{selected.homeTeam.toUpperCase()}</div>
                    </div>
                    <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700 }}>VS</div>
                    <div style={{ textAlign: 'center' }}>
                      <TeamLogo url={selected.awayLogo} flag={selected.awayFlag} size={36} />
                      <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.72rem', marginTop: '4px' }}>{selected.awayTeam.toUpperCase()}</div>
                    </div>
                  </div>

                  <div style={{
                    borderRadius: '6px', marginBottom: '12px', padding: '10px 12px',
                    background: `linear-gradient(135deg, ${C.surface} 0%, ${C.primary}18 100%)`,
                    border: `1px solid ${C.line}`,
                  }}>
                    <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.78rem' }}>{selected.stadium}</div>
                    <div style={{ color: C.muted, fontSize: '0.62rem', marginTop: '2px' }}>{selected.city} · Cap. {selected.capacity ?? '—'}</div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
                    {[
                      { l: 'PHASE', v: selected.group },
                      { l: 'DATE', v: selected.dateLabel },
                      { l: 'HEURE', v: selected.time },
                      { l: 'STADE', v: selected.stadium.split(' ')[0] },
                      { l: 'SCÉNARIO', v: SCENARIO_META[scenario].label, c: SCENARIO_META[scenario].color },
                      { l: 'SOURCE', v: selected.source === 'fotmob' ? 'FotMob' : 'Démo', c: C.success },
                    ].map(row => (
                      <div key={row.l}>
                        <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', letterSpacing: '0.1em' }}>{row.l}</div>
                        <div style={{ color: row.c ?? C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 600, marginTop: '2px' }}>{row.v}</div>
                      </div>
                    ))}
                  </div>

                  <button onClick={handleLaunch} disabled={activating} style={{
                    width: '100%', padding: '12px', border: 'none', borderRadius: '6px', cursor: activating ? 'wait' : 'pointer',
                    background: activating ? C.surface : C.primary, color: activating ? C.muted : '#fff',
                    fontFamily: 'Rajdhani, sans-serif', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.14em',
                    boxShadow: activating ? 'none' : `0 0 24px ${C.primary}44`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  }}>
                    <Play size={16} fill="#fff" />
                    {activating ? 'LANCEMENT...' : 'LANCER LA MISSION'}
                  </button>
                  <p style={{ color: C.muted, fontSize: '0.58rem', textAlign: 'center', marginTop: '8px' }}>
                    16 agents · flux visible sur le réseau
                  </p>
                </div>
              </div>
            )}

            <div style={card}>
              <PanelTitle>STATISTIQUES TOURNOI</PanelTitle>
              <div style={{ padding: '10px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                {[
                  { l: 'Buts marqués', v: String(stats.goals), c: C.success },
                  { l: 'Passes D.', v: String(stats.assists), c: C.primary },
                  { l: 'Cartons rouges', v: String(stats.redCards || '—'), c: C.critical },
                  { l: 'Note moy.', v: String(stats.avgRating), c: C.gold },
                ].map(s => (
                  <div key={s.l} style={{ background: C.surface, borderRadius: '6px', padding: '10px', textAlign: 'center', border: `1px solid ${C.line}` }}>
                    <div style={{ color: s.c, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.1rem', fontWeight: 700 }}>{s.v}</div>
                    <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em', marginTop: '2px' }}>{s.l.toUpperCase()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      padding: '8px 12px', borderBottom: `1px solid ${C.line}`,
      color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.14em',
    }}>{children}</div>
  );
}
