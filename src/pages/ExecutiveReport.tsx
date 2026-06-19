import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Play, ShieldAlert, Download, RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { useTOCStore, AGENT_COUNT } from '../store/tocStore';
import CountryLogo from '../components/CountryLogo';
import { fetchMissionSchedule } from '../services/missionFixtures';
import { AGENT_META } from '../constants/agentMeta';
import { effectiveAgentColor, getAgentIcon } from '../constants/agentVisuals';
import type { Incident, MissionFixture } from '../types';

const C = {
  bg: '#091321', card: '#0e1a2e', surface: '#162035', line: '#18263d',
  primary: '#2979ff', alert: '#ff8b2d', critical: '#e5382b',
  success: '#00e676', gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab',
};

type ReportPhase = 'idle' | 'active' | 'contained' | 'ready';

const PHASE_META: Record<ReportPhase, { label: string; sub: string; color: string; Icon: React.ComponentType<{ size?: number; color?: string }> }> = {
  idle:      { label: 'EN ATTENTE',     sub: 'Aucune mission active — lancez un scénario', color: C.muted,   Icon: Clock },
  active:    { label: 'INCIDENT ACTIF', sub: 'Surveillance en cours — rapport en préparation', color: C.critical, Icon: ShieldAlert },
  contained: { label: 'MAÎTRISÉ',       sub: 'Incident résolu — synthèse disponible', color: C.success, Icon: CheckCircle2 },
  ready:     { label: 'RAPPORT PRÊT',   sub: 'Document validé — prêt pour export FIFA', color: C.gold,    Icon: FileText },
};

function renderMarkdown(md: string): React.ReactNode[] {
  const lines = md.split('\n');
  const nodes: React.ReactNode[] = [];
  let key = 0;

  for (const line of lines) {
    if (!line.trim()) {
      nodes.push(<div key={key++} style={{ height: '8px' }} />);
    } else if (line.startsWith('# ')) {
      nodes.push(
        <h1 key={key++} style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.25rem', fontWeight: 700, color: C.primary, marginBottom: '8px', letterSpacing: '0.06em' }}>
          {line.slice(2)}
        </h1>
      );
    } else if (line.startsWith('## ')) {
      nodes.push(
        <h2 key={key++} style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '0.95rem', fontWeight: 700, color: C.text, marginTop: '16px', marginBottom: '6px', letterSpacing: '0.08em', borderBottom: `1px solid ${C.line}`, paddingBottom: '4px' }}>
          {line.slice(3).toUpperCase()}
        </h2>
      );
    } else if (line.startsWith('### ')) {
      nodes.push(
        <h3 key={key++} style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '0.82rem', fontWeight: 700, color: C.gold, marginTop: '12px', marginBottom: '4px', letterSpacing: '0.1em' }}>
          {line.slice(4)}
        </h3>
      );
    } else if (line.startsWith('• ') || line.startsWith('- ') || line.startsWith('* ')) {
      nodes.push(
        <div key={key++} style={{ display: 'flex', gap: '8px', marginBottom: '5px', paddingLeft: '4px' }}>
          <span style={{ color: C.primary, flexShrink: 0 }}>▸</span>
          <span style={{ color: C.text, fontFamily: 'Inter, sans-serif', fontSize: '0.78rem', lineHeight: 1.55 }}>{line.slice(2)}</span>
        </div>
      );
    } else if (/^\d+\./.test(line)) {
      const match = line.match(/^(\d+)\.\s*(.*)/);
      if (match) {
        nodes.push(
          <div key={key++} style={{ display: 'flex', gap: '10px', marginBottom: '5px', paddingLeft: '4px' }}>
            <span style={{ color: C.primary, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', fontWeight: 700, flexShrink: 0 }}>{match[1]}.</span>
            <span style={{ color: C.text, fontFamily: 'Inter, sans-serif', fontSize: '0.78rem', lineHeight: 1.55 }}>{match[2]}</span>
          </div>
        );
      }
    } else if (line.startsWith('---') || line.startsWith('===')) {
      nodes.push(<div key={key++} style={{ borderTop: `1px solid ${C.line}`, margin: '14px 0' }} />);
    } else {
      nodes.push(
        <p key={key++} style={{ color: C.text, fontFamily: 'Inter, sans-serif', fontSize: '0.78rem', lineHeight: 1.6, marginBottom: '5px' }}>
          {line}
        </p>
      );
    }
  }
  return nodes;
}

function KpiCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', padding: '10px 12px' }}>
      <div style={{ color, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.15rem', fontWeight: 700, lineHeight: 1 }}>{value}</div>
      <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', letterSpacing: '0.14em', marginTop: '4px', textTransform: 'uppercase' }}>{label}</div>
      {sub && <div style={{ color: C.muted, fontSize: '0.58rem', marginTop: '2px' }}>{sub}</div>}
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

function pickContextMatch(activeMatch: ReturnType<typeof useTOCStore.getState>['activeMatch'], fixtures: MissionFixture[]) {
  if (activeMatch) return activeMatch as MissionFixture;
  const live = fixtures.find(f => f.scheduleStatus === 'live');
  if (live) return live;
  return fixtures.find(f => f.scheduleStatus === 'upcoming') ?? fixtures[0] ?? null;
}

export default function ExecutiveReport() {
  const navigate = useNavigate();
  const { reportContent, incidents, activeMatch, bandMessages, agents, tocStatus, resetTOC } = useTOCStore();
  const [exported, setExported] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [contextMatch, setContextMatch] = useState<MissionFixture | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetchMissionSchedule().then(d => {
      setContextMatch(pickContextMatch(activeMatch, d.fixtures));
    }).catch(() => {});
  }, [activeMatch]);

  const activeIncident = incidents.find(i => i.status === 'ACTIVE');
  const closedIncident = incidents.filter(i => i.status === 'CONTAINED' || i.status === 'RESOLVED').at(-1);
  const focusIncident: Incident | undefined = activeIncident ?? closedIncident ?? incidents.at(-1);

  const phase: ReportPhase = reportContent && tocStatus === 'REPORT_READY'
    ? 'ready'
    : activeIncident
      ? 'active'
      : closedIncident
        ? 'contained'
        : 'idle';

  const phaseMeta = PHASE_META[phase];
  const PhaseIcon = phaseMeta.Icon;

  const durationSec = focusIncident ? Math.max(0, Math.floor((now - focusIncident.startTime) / 1000)) : 0;
  const agentsUsed = focusIncident
    ? focusIncident.agentsInvolved.length
    : agents.filter(a => a.status !== 'IDLE').length;
  const resolvedActions = focusIncident?.actions.filter(a => a.status === 'DONE').length ?? 0;
  const totalActions = focusIncident?.actions.length ?? 0;

  const timeline = useMemo(() => {
    if (!focusIncident) return bandMessages.slice(-8).reverse();
    const start = focusIncident.startTime;
    return bandMessages.filter(m => m.timestamp >= start - 60_000).slice(-10).reverse();
  }, [bandMessages, focusIncident]);

  const mobilizedAgents = useMemo(() => {
    if (focusIncident?.agentsInvolved.length) {
      return focusIncident.agentsInvolved
        .map(id => agents.find(a => a.id === id))
        .filter(Boolean);
    }
    return agents.filter(a => a.status !== 'IDLE');
  }, [focusIncident, agents]);

  const match = contextMatch;

  function handleExport() {
    const content = reportContent ?? 'Aucun rapport généré.';
    const header = `GOALYA TOC — RAPPORT EXÉCUTIF FIFA WC2026\n${new Date().toISOString()}\n${'='.repeat(48)}\n\n`;
    const blob = new Blob([header + content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `goalya-rapport-${focusIncident?.id ?? 'session'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    console.log(header + content);
    setExported(true);
    setTimeout(() => setExported(false), 2500);
  }

  function handleReset() {
    resetTOC();
    navigate('/mission');
  }

  const card: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden' };
  const dateStr = new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = new Date(now).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{ height: 'calc(100vh - 48px)', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: C.bg, padding: '10px 12px 12px', gap: '8px' }}>

      {/* Header */}
      <div style={{ ...card, padding: '12px 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.35rem', fontWeight: 700, color: C.text, letterSpacing: '0.08em', margin: 0 }}>
                RAPPORT EXÉCUTIF
              </h1>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '3px 10px', borderRadius: '4px',
                background: `${phaseMeta.color}18`, border: `1px solid ${phaseMeta.color}44`, color: phaseMeta.color,
                fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.12em',
              }}>
                <PhaseIcon size={12} color={phaseMeta.color} /> {phaseMeta.label}
              </span>
            </div>
            <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', margin: '4px 0 0' }}>
              GOALYA · Centre mondial des opérations · {dateStr} · {timeStr} CEST
            </p>
          </div>

          {match && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                <CountryLogo logoUrl={match.homeLogo ?? ''} flag={match.homeFlag} name={match.homeTeam} size={22} />
                <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.78rem' }}>
                  {match.homeTeam.toUpperCase()} vs {match.awayTeam.toUpperCase()}
                </span>
                <CountryLogo logoUrl={match.awayLogo ?? ''} flag={match.awayFlag} name={match.awayTeam} size={22} />
              </div>
              <div style={{ color: C.muted, fontSize: '0.62rem', marginTop: '3px' }}>
                {match.stage} · {match.stadium}, {match.city}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '8px', flexShrink: 0 }}>
        <KpiCard label="Durée incident" value={focusIncident ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s` : '—'} color={C.text} />
        <KpiCard label="Agents mobilisés" value={`${agentsUsed}/${AGENT_COUNT}`} color={C.primary} />
        <KpiCard label="Msgs Band" value={String(bandMessages.length)} sub="session" color={C.primary} />
        <KpiCard label="Actions résolues" value={focusIncident ? `${resolvedActions}/${totalActions}` : '—'} color={C.success} />
        <KpiCard label="Référence" value={focusIncident ? focusIncident.id.toUpperCase() : 'N/A'} color={C.gold} />
        <KpiCard label="TOC Status" value={tocStatus.replace('_', ' ')} color={phaseMeta.color} />
      </div>

      {/* Main grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr 300px', gap: '8px', flex: 1, minHeight: 0 }}>

        {/* Left — statut + agents */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
          <div style={card}>
            <PanelTitle>STATUT MISSION</PanelTitle>
            <div style={{ padding: '12px' }}>
              <div style={{
                borderRadius: '6px', padding: '12px',
                background: `${phaseMeta.color}0c`, border: `1px solid ${phaseMeta.color}33`,
              }}>
                <div style={{ color: phaseMeta.color, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.06em' }}>
                  {phaseMeta.label}
                </div>
                <div style={{ color: C.muted, fontSize: '0.68rem', marginTop: '6px', lineHeight: 1.45 }}>
                  {phaseMeta.sub}
                </div>
              </div>
              {focusIncident && (
                <div style={{ marginTop: '10px', display: 'grid', gap: '6px' }}>
                  {[
                    { l: 'Type', v: focusIncident.type },
                    { l: 'Niveau', v: `${focusIncident.level}/5` },
                    { l: 'Lieu', v: focusIncident.location },
                    { l: 'Match', v: focusIncident.match },
                  ].map(row => (
                    <div key={row.l} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', letterSpacing: '0.1em' }}>{row.l.toUpperCase()}</span>
                      <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 600, textAlign: 'right' }}>{row.v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ ...card, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <PanelTitle>AGENTS MOBILISÉS</PanelTitle>
            <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
              {mobilizedAgents.length === 0 ? (
                <div style={{ padding: '16px', color: C.muted, fontSize: '0.68rem', textAlign: 'center' }}>Aucun agent mobilisé</div>
              ) : mobilizedAgents.map(agent => {
                if (!agent) return null;
                const meta = AGENT_META[agent.id];
                const color = effectiveAgentColor(agent.id, agent.status);
                const Icon = getAgentIcon(agent.id);
                return (
                  <button key={agent.id} onClick={() => navigate(`/agents/${agent.id}`)} style={{
                    width: '100%', border: 'none', background: 'transparent', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', textAlign: 'left',
                  }}>
                    <div style={{
                      width: '28px', height: '28px', borderRadius: '50%', background: C.surface,
                      border: `2px solid ${color}55`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Icon size={13} color={color} strokeWidth={1.7} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {meta?.name ?? agent.name}
                      </div>
                      <div style={{ color: color, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.08em' }}>{agent.status}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center — document */}
        <div style={{ ...card, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ padding: '10px 14px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.12em' }}>DOCUMENT OFFICIEL FIFA</span>
            {reportContent && (
              <span style={{ color: C.success, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.58rem' }}>
                {reportContent.split(/\s+/).length} mots
              </span>
            )}
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
            {reportContent ? (
              <div>{renderMarkdown(reportContent)}</div>
            ) : (
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '24px' }}>
                <div style={{
                  width: '64px', height: '64px', borderRadius: '50%', background: C.surface,
                  border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px',
                }}>
                  <FileText size={28} color={C.muted} strokeWidth={1.5} />
                </div>
                <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.95rem', letterSpacing: '0.06em' }}>
                  Rapport non disponible
                </div>
                <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', marginTop: '8px', maxWidth: '320px', lineHeight: 1.5 }}>
                  {phase === 'idle'
                    ? 'Sélectionnez un match et lancez un scénario depuis Mission Control. Le rapport exécutif sera généré automatiquement à la clôture.'
                    : 'Le rapport est en cours de compilation par l\'agent Executive Report…'}
                </p>
                {phase === 'idle' && (
                  <button onClick={() => navigate('/mission')} style={{
                    marginTop: '16px', display: 'inline-flex', alignItems: 'center', gap: '8px',
                    padding: '10px 18px', borderRadius: '6px', border: 'none', cursor: 'pointer',
                    background: C.primary, color: '#fff',
                    fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.78rem', letterSpacing: '0.12em',
                  }}>
                    <Play size={14} fill="#fff" /> LANCER UNE MISSION
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right — timeline + actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
          <div style={{ ...card, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <PanelTitle>CHRONOLOGIE BAND</PanelTitle>
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {timeline.length === 0 ? (
                <div style={{ padding: '20px', color: C.muted, fontSize: '0.68rem', textAlign: 'center' }}>Aucun message</div>
              ) : timeline.map(msg => (
                <div key={msg.id} style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.58rem' }}>
                      {new Date(msg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                    <span style={{
                      color: msg.type === 'CRITICAL' ? C.critical : msg.type === 'ALERT' ? C.alert : C.primary,
                      fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', fontWeight: 700,
                    }}>{msg.type}</span>
                  </div>
                  <div style={{ color: C.muted, fontSize: '0.58rem' }}>{msg.from} → {msg.to}</div>
                  <div style={{ color: C.text, fontSize: '0.68rem', lineHeight: 1.4, marginTop: '3px' }}>{msg.content.slice(0, 120)}{msg.content.length > 120 ? '…' : ''}</div>
                </div>
              ))}
            </div>
          </div>

          {focusIncident && focusIncident.actions.length > 0 && (
            <div style={{ ...card, maxHeight: '180px', display: 'flex', flexDirection: 'column' }}>
              <PanelTitle>ACTIONS INCIDENT</PanelTitle>
              <div style={{ overflowY: 'auto', padding: '6px 0' }}>
                {focusIncident.actions.map(action => (
                  <div key={action.id} style={{ padding: '6px 12px', borderBottom: `1px solid ${C.line}`, display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                    <span style={{
                      color: action.status === 'DONE' ? C.success : action.status === 'IN_PROGRESS' ? C.alert : C.muted,
                      fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', fontWeight: 700, flexShrink: 0, marginTop: '2px',
                    }}>
                      {action.status === 'DONE' ? '✓' : action.status === 'IN_PROGRESS' ? '●' : '○'}
                    </span>
                    <div>
                      <div style={{ color: C.text, fontSize: '0.65rem', lineHeight: 1.35 }}>{action.description}</div>
                      <div style={{ color: C.muted, fontSize: '0.55rem', marginTop: '2px' }}>{action.assignedTo}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', flexShrink: 0 }}>
        <button onClick={handleReset} style={{
          ...card, padding: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.12em',
        }}>
          <RefreshCw size={15} color={C.primary} /> NOUVEAU SCÉNARIO
        </button>
        <button onClick={() => navigate('/crisis')} style={{
          ...card, padding: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          color: C.alert, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.12em',
        }}>
          <ShieldAlert size={15} color={C.alert} /> SALLE DE CRISE
        </button>
        <button onClick={handleExport} disabled={!reportContent} style={{
          ...card, padding: '11px', cursor: reportContent ? 'pointer' : 'not-allowed', opacity: reportContent ? 1 : 0.45,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
          color: exported ? C.success : C.gold,
          fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.12em',
        }}>
          <Download size={15} color={exported ? C.success : C.gold} />
          {exported ? 'TÉLÉCHARGÉ' : 'EXPORTER RAPPORT'}
        </button>
      </div>
    </div>
  );
}
