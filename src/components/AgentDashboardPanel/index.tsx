import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  ResponsiveContainer, XAxis, YAxis, Tooltip,
} from 'recharts';
import { getAgentIcon } from '../../constants/agentVisuals';
import { getDefaultDashboardConfig } from '../../constants/agentDashboards';
import type { ChartDef, DashboardContext } from '../../constants/agentDashboards';
import { AGENT_RUNNERS, needsIncident } from '../../agents/agentRunners';
import { useTOCStore } from '../../store/tocStore';
import { getBestAvailableMatch, getMatchLiveEvents, type MatchLiveEvent } from '../../services/fotmob';
import { isBandReceiving } from '../../services/band';
import { prefetchHostWeather } from '../../services/weather';
import { AGENT_META } from '../../constants/agentMeta';
import type { Agent, BandMessage } from '../../types';

const C = {
  bg: '#0b0e14', card: '#0e1522', surface: '#141c2b', line: '#1a2538',
  primary: '#2979ff', success: '#00e676', alert: '#ff8b2d', critical: '#e5382b',
  gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab', violet: '#a855f7',
};

const STATUS_META: Record<string, { label: string; color: string }> = {
  IDLE: { label: 'EN VEILLE', color: C.muted },
  ACTIVE: { label: '● ACTIF', color: C.success },
  ALERT: { label: '● ALERTE', color: C.alert },
  CRITICAL: { label: '● CRITIQUE', color: C.critical },
  DONE: { label: '● TERMINÉ', color: C.primary },
};

const TYPE_COLOR: Record<string, string> = {
  INFO: C.primary, ALERT: C.alert, CRITICAL: C.critical, DECISION: C.gold,
};

interface Props {
  agent: Agent;
  showBack?: boolean;
  backTo?: string;
  backLabel?: string;
}

function ChartBlock({ chart, accent }: { chart: ChartDef; accent: string }) {
  if (chart.type === 'bar-h') {
    return (
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={chart.data} layout="vertical" margin={{ left: 4, right: 8, top: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey={chart.categoryKey ?? 'name'} width={72} stroke={C.muted} fontSize={9} tickLine={false} axisLine={false} />
          <Bar dataKey={chart.dataKey} fill={accent} radius={[0, 3, 3, 0]} barSize={8} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  if (chart.type === 'line') {
    return (
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={chart.data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <XAxis dataKey={chart.categoryKey ?? 'h'} tick={{ fill: C.muted, fontSize: 9 }} />
          <YAxis hide />
          <Line type="monotone" dataKey={chart.dataKey} stroke={accent} strokeWidth={2} dot={false} isAnimationActive={false} />
          <Tooltip contentStyle={{ background: C.card, border: `1px solid ${C.line}`, fontSize: '11px' }} />
        </LineChart>
      </ResponsiveContainer>
    );
  }
  const colors = chart.colors ?? [C.primary, C.success, C.alert, C.gold, C.muted];
  return (
    <ResponsiveContainer width="100%" height={120}>
      <PieChart>
        <Pie data={chart.data} cx="50%" cy="50%" innerRadius={28} outerRadius={44} dataKey={chart.dataKey} strokeWidth={0} label={false} isAnimationActive={false}>
          {chart.data.map((e, i) => (
            <Cell key={i} fill={(e.fill as string) ?? colors[i % colors.length]} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}

function BandMsgRow({ msg }: { msg: BandMessage }) {
  const color = TYPE_COLOR[msg.type] ?? C.muted;
  const ts = new Date(msg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
        <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '9px' }}>{ts}</span>
        <span style={{ color, background: `${color}18`, padding: '1px 6px', borderRadius: '3px', fontSize: '8px', fontWeight: 700, fontFamily: 'Rajdhani, sans-serif' }}>{msg.type}</span>
      </div>
      <div style={{ color: C.muted, fontSize: '9px', marginBottom: '3px' }}>{msg.from} → {msg.to}</div>
      <div style={{ color: C.text, fontSize: '0.68rem', lineHeight: 1.4 }}>{msg.content}</div>
    </div>
  );
}

export default function AgentDashboardPanel({
  agent,
  showBack = false,
  backTo = '/agents',
  backLabel = 'Retour au réseau d\'agents',
}: Props) {
  const navigate = useNavigate();
  const { agents, bandMessages, incidents, activeMatch, tocStatus } = useTOCStore();
  const [scanning, setScanning] = useState(false);
  const [tab, setTab] = useState<'ops' | 'band'>('ops');
  const [weatherSync, setWeatherSync] = useState(0);
  const [matchEvents, setMatchEvents] = useState<MatchLiveEvent[]>([]);
  const [matchEventsSource, setMatchEventsSource] = useState<'live' | 'finished' | 'demo' | 'empty'>('empty');
  const [eventsTick, setEventsTick] = useState(0);
  const [bandListen, setBandListen] = useState(isBandReceiving());

  useEffect(() => {
    const id = window.setInterval(() => setBandListen(isBandReceiving()), 3000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const match = activeMatch;
    if (!match?.id) {
      setMatchEvents([]);
      setMatchEventsSource('empty');
      return;
    }

    let cancelled = false;
    const pollMs = match.minute != null ? 15000 : 45000;

    const load = async () => {
      try {
        const result = await getMatchLiveEvents(match.id);
        if (cancelled) return;
        setMatchEvents(result.events);
        setMatchEventsSource(result.source);
        setEventsTick(v => v + 1);
      } catch {
        if (!cancelled) setMatchEventsSource('empty');
      }
    };

    load();
    const timer = window.setInterval(load, pollMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeMatch?.id, activeMatch?.minute]);

  useEffect(() => {
    if (agent.id !== 'weather-intel') return;
    prefetchHostWeather().then(() => setWeatherSync(v => v + 1)).catch(() => {});
  }, [agent.id]);

  const config = useMemo(() => getDefaultDashboardConfig(agent.id, agent.name), [agent.id, agent.name]);
  const ctx: DashboardContext = useMemo(
    () => ({ agent, agents, bandMessages, incidents, activeMatch, matchEvents, matchEventsSource }),
    [agent, agents, bandMessages, incidents, activeMatch, matchEvents, matchEventsSource]
  );

  const kpis = useMemo(() => config.getKpis(ctx), [config, ctx, weatherSync, eventsTick]);
  const rows = useMemo(() => config.getRows(ctx), [config, ctx, weatherSync, eventsTick]);
  const charts = useMemo(() => config.getCharts(ctx), [config, ctx, weatherSync, eventsTick]);
  const alerts = useMemo(() => config.getAlerts(ctx), [config, ctx, weatherSync, eventsTick]);
  const agentMsgs = useMemo(
    () => bandMessages.filter(m => m.from === agent.id || m.to === agent.id || m.to === 'ALL'),
    [bandMessages, agent.id]
  );
  const incidentsInvolved = useMemo(
    () => incidents.filter(i => i.agentsInvolved.includes(agent.id)),
    [incidents, agent.id]
  );

  const meta = AGENT_META[agent.id];
  const statusMeta = STATUS_META[agent.status] ?? STATUS_META.IDLE;
  const Icon = getAgentIcon(agent.id);
  const accent = config.accent;
  const runner = AGENT_RUNNERS[agent.id];
  const card: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden' };

  async function handleScan() {
    if (scanning || !runner) return;
    setScanning(true);
    try {
      const match = activeMatch ?? await getBestAvailableMatch();
      const incident = incidents.find(i => i.status === 'ACTIVE') ?? incidents[incidents.length - 1];
      if (needsIncident(agent.id) && !incident) {
        console.warn(`[${agent.id}] Aucun incident actif — lancez un scénario météo d'abord`);
        return;
      }
      await runner({ match, incident });
    } finally {
      setScanning(false);
    }
  }

  return (
    <div style={{
      background: C.bg, height: 'calc(100vh - 48px)', overflowY: 'auto', overflowX: 'hidden',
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
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
          <div style={{
            width: '52px', height: '52px', borderRadius: '50%', background: C.surface,
            border: `2px solid ${accent}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            {Icon && <Icon size={24} color={accent} strokeWidth={1.7} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.35rem', fontWeight: 700, color: C.text, letterSpacing: '0.08em', margin: 0 }}>
                {meta?.name ?? agent.name.toUpperCase()}
              </h1>
              <span style={{
                padding: '2px 8px', borderRadius: '4px', background: `${statusMeta.color}18`, border: `1px solid ${statusMeta.color}40`,
                color: statusMeta.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.1em',
              }}>{statusMeta.label}</span>
              <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.6rem' }}>
                TOC · {tocStatus}
                {bandListen ? ' · Band ↓↑' : ' · Band ↑'}
                {matchEventsSource === 'live' ? ' · FotMob ●' : matchEvents.length ? ' · FotMob' : ''}
              </span>
            </div>
            <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', margin: '4px 0 0', maxWidth: '560px' }}>
              {meta?.desc ?? agent.role}
            </p>
          </div>
        </div>
        {runner && (
          <button onClick={handleScan} disabled={scanning} style={{
            background: C.surface, border: `1px solid ${accent}55`, borderRadius: '6px',
            padding: '7px 14px', cursor: scanning ? 'wait' : 'pointer', color: accent,
            fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.08em',
          }}>⚙ {scanning ? 'ANALYSE...' : (config.scanLabel ?? 'LANCER AGENT')}</button>
        )}
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px', marginBottom: '12px' }}>
        {kpis.slice(0, 6).map(k => (
          <div key={k.label} style={{ ...card, padding: '10px 12px' }}>
            <div style={{ color: k.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.15rem', fontWeight: 700, lineHeight: 1 }}>{k.value}</div>
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em', marginTop: '4px', textTransform: 'uppercase' }}>{k.label}</div>
            <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.58rem', marginTop: '2px' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '10px', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Tabs */}
          <div style={card}>
            <div style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}`, display: 'flex', gap: '8px' }}>
              {(['ops', 'band'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  background: tab === t ? `${accent}18` : 'transparent',
                  border: `1px solid ${tab === t ? accent : C.line}`,
                  borderRadius: '4px', padding: '5px 12px', cursor: 'pointer',
                  color: tab === t ? accent : C.muted,
                  fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.1em',
                }}>
                  {t === 'ops' ? config.tableTitle : `BAND (${agentMsgs.length})`}
                </button>
              ))}
            </div>

            {tab === 'ops' ? (
              <div style={{ overflowX: 'auto', maxHeight: 'min(48vh, 520px)', overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                    <tr style={{ background: C.surface, color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', letterSpacing: '0.1em' }}>
                      {config.tableColumns.map(col => (
                        <th key={col.key} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap' }}>{col.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={i} style={{ borderBottom: `1px solid ${C.line}` }}>
                        {config.tableColumns.map(col => {
                          const val = row[col.key];
                          const isAlert = String(val).includes('⚠') || String(val).includes('CRIT') || String(val).includes('ÉLEVÉ');
                          const isOk = String(val).includes('✓') || String(val).includes('OK') || String(val).includes('Actif') || String(val).includes('●');
                          let color = C.text;
                          if (isAlert) color = C.alert;
                          else if (isOk) color = C.success;
                          else if (col.key === 'level' || col.key === 'risk') color = accent;
                          return (
                            <td key={col.key} style={{
                              padding: '7px 10px', color,
                              fontFamily: col.mono ? 'JetBrains Mono, monospace' : 'Inter, sans-serif',
                              whiteSpace: 'nowrap', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}>{val}</td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ maxHeight: 'min(48vh, 520px)', overflowY: 'auto' }}>
                {agentMsgs.length === 0 ? (
                  <div style={{ padding: '40px', textAlign: 'center', color: C.muted, fontSize: '0.72rem' }}>
                    Aucun message Band — lancez une mission pour activer le flux
                  </div>
                ) : agentMsgs.map(msg => <BandMsgRow key={msg.id} msg={msg} />)}
              </div>
            )}
          </div>

          {/* Charts */}
          {charts.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(charts.length, 4)}, 1fr)`, gap: '8px' }}>
              {charts.map(chart => (
                <div key={chart.title} style={card}>
                  <div style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}`, color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', fontWeight: 700, letterSpacing: '0.1em' }}>
                    {chart.title}
                  </div>
                  <div style={{ padding: '6px' }}><ChartBlock chart={chart} accent={accent} /></div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={card}>
            <SidebarTitle>ALERTES AGENT</SidebarTitle>
            <div style={{ padding: '8px' }}>
              {alerts.map((a, i) => (
                <div key={i} style={{ padding: '6px 8px', marginBottom: '4px', borderLeft: `2px solid ${a.color}`, background: `${a.color}08`, borderRadius: '0 4px 4px 0' }}>
                  <span style={{ color: C.text, fontSize: '0.62rem', lineHeight: 1.4 }}>{a.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={card}>
            <SidebarTitle>DERNIÈRE ACTION</SidebarTitle>
            <div style={{ padding: '10px 12px' }}>
              <div style={{ color: agent.lastAction ? C.text : C.muted, fontSize: '0.68rem', lineHeight: 1.5 }}>
                {agent.lastAction ?? 'Aucune action enregistrée'}
              </div>
              {agent.lastMessage && (
                <div style={{ color: C.muted, fontSize: '0.62rem', marginTop: '8px', lineHeight: 1.4, fontStyle: 'italic' }}>
                  « {agent.lastMessage.slice(0, 120)}{agent.lastMessage.length > 120 ? '…' : ''} »
                </div>
              )}
            </div>
          </div>

          <div style={card}>
            <SidebarTitle>COMMUNICATION RÉSEAU</SidebarTitle>
            <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {config.commPartners.map(partnerId => {
                const PIcon = getAgentIcon(partnerId);
                const linked = bandMessages.some(
                  m => (m.from === agent.id && m.to === partnerId) || (m.from === partnerId && m.to === agent.id)
                );
                return (
                  <button key={partnerId} onClick={() => navigate(partnerId === 'player-intelligence' ? '/players' : `/agents/${partnerId}`)} style={{
                    display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px',
                    background: linked ? `${accent}10` : C.surface, border: `1px solid ${linked ? accent + '40' : C.line}`,
                    borderRadius: '4px', cursor: 'pointer', textAlign: 'left', width: '100%',
                  }}>
                    <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: C.card, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <PIcon size={12} color={C.muted} strokeWidth={1.8} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.65rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {AGENT_META[partnerId]?.name ?? partnerId}
                      </div>
                      <div style={{ color: linked ? accent : C.muted, fontSize: '0.55rem' }}>
                        {linked ? '● Flux actif' : 'En veille'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {incidentsInvolved.length > 0 && (
            <div style={card}>
              <SidebarTitle>INCIDENTS ({incidentsInvolved.length})</SidebarTitle>
              <div style={{ padding: '8px' }}>
                {incidentsInvolved.map(inc => (
                  <button key={inc.id} onClick={() => navigate(`/crisis/${inc.id}`)} style={{
                    width: '100%', textAlign: 'left', padding: '8px', marginBottom: '4px', borderRadius: '4px', cursor: 'pointer',
                    border: `1px solid ${inc.status === 'ACTIVE' ? C.critical + '40' : C.line}`,
                    background: inc.status === 'ACTIVE' ? `${C.critical}08` : C.surface,
                  }}>
                    <div style={{ color: inc.status === 'ACTIVE' ? C.critical : C.success, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700 }}>
                      {inc.type}
                    </div>
                    <div style={{ color: C.muted, fontSize: '0.58rem' }}>Niv. {inc.level} · {inc.location}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {agent.id === 'executive-report' && (
            <button onClick={() => navigate('/report')} style={{
              ...card, padding: '10px', cursor: 'pointer', color: C.gold,
              fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.08em',
              background: `${C.gold}10`, border: `1px solid ${C.gold}40`, textAlign: 'center',
            }}>📄 VOIR RAPPORT EXÉCUTIF</button>
          )}
        </div>
      </div>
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
