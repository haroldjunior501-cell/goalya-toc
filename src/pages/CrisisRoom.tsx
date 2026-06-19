import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CloudRain, Shield, HeartPulse, Lock, AlertTriangle, Play,
  FileText, Network, CheckCircle2, Clock, ShieldAlert,
} from 'lucide-react';
import { useTOCStore } from '../store/tocStore';
import { runExecutiveDirector } from '../agents/executiveDirector';
import { runExecutiveReport } from '../agents/executiveReport';
import CountryLogo from '../components/CountryLogo';
import { fetchWeatherForCity } from '../services/weather';
import { AGENT_META } from '../constants/agentMeta';
import { effectiveAgentColor, getAgentIcon } from '../constants/agentVisuals';
import type { WeatherSnapshot } from '../services/weather';

const C = {
  bg: '#091321', card: '#0e1a2e', surface: '#162035', line: '#18263d',
  primary: '#2979ff', alert: '#ff8b2d', critical: '#e5382b',
  success: '#00e676', gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab',
};

type LI = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const INCIDENT_TYPE: Record<string, { label: string; color: string; Icon: LI }> = {
  WEATHER:  { label: 'ALERTE MÉTÉO',     color: C.alert,    Icon: CloudRain },
  SECURITY: { label: 'CRISE SÉCURITÉ',   color: C.critical, Icon: Shield },
  MEDICAL:  { label: 'URGENCE MÉDICALE', color: C.gold,     Icon: HeartPulse },
  CYBER:    { label: 'INCIDENT CYBER',   color: C.primary,  Icon: Lock },
};

const ACTION_META = {
  PENDING:     { color: C.muted,   label: 'EN ATTENTE', icon: '○' },
  IN_PROGRESS: { color: C.alert,   label: 'EN COURS',   icon: '◎' },
  DONE:        { color: C.success, label: 'RÉSOLU',     icon: '●' },
};

function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${String(m % 60).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${s}s`;
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      padding: '8px 12px', borderBottom: `1px solid ${C.line}`,
      color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.14em',
    }}>{children}</div>
  );
}

function extractCity(location: string): string {
  const parts = location.split(',').map(p => p.trim());
  return parts[parts.length - 1] ?? location;
}

export default function CrisisRoom() {
  const { incidentId } = useParams<{ incidentId: string }>();
  const navigate = useNavigate();
  const { agents, bandMessages, incidents, activeMatch, tocStatus } = useTOCStore();

  const [elapsed, setElapsed] = useState(0);
  const [validating, setValidating] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const incident = incidentId
    ? incidents.find(i => i.id === incidentId)
    : incidents.find(i => i.status === 'ACTIVE') ?? incidents.at(-1);

  useEffect(() => {
    if (tocStatus === 'REPORT_READY') {
      const t = setTimeout(() => navigate('/report'), 800);
      return () => clearTimeout(t);
    }
  }, [tocStatus, navigate]);

  useEffect(() => {
    if (!incident) return;
    const tick = () => setElapsed(Date.now() - incident.startTime);
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [incident]);

  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 1500);
    return () => clearInterval(t);
  }, []);

  const city = activeMatch?.city ?? (incident ? extractCity(incident.location) : null);
  useEffect(() => {
    if (!city || incident?.type !== 'WEATHER') {
      setWeather(null);
      return;
    }
    fetchWeatherForCity(city).then(setWeather).catch(() => setWeather(null));
  }, [city, incident?.type]);

  const typeMeta = INCIDENT_TYPE[incident?.type ?? ''] ?? { label: incident?.type ?? 'INCIDENT', color: C.alert, Icon: AlertTriangle };
  const TypeIcon = typeMeta.Icon;

  const involvedAgents = useMemo(
    () => incident
      ? incident.agentsInvolved.map(id => agents.find(a => a.id === id)).filter(Boolean)
      : [],
    [incident, agents]
  );

  const incidentMessages = useMemo(() => {
    if (!incident) return [];
    return bandMessages.filter(m =>
      incident.agentsInvolved.includes(m.from) ||
      incident.agentsInvolved.includes(m.to) ||
      m.to === 'ALL'
    );
  }, [bandMessages, incident]);

  const resolvedCount = incident?.actions.filter(a => a.status === 'DONE').length ?? 0;
  const totalActions = incident?.actions.length ?? 0;
  const progressPct = totalActions ? Math.round((resolvedCount / totalActions) * 100) : 0;
  const allDone = totalActions > 0 && resolvedCount === totalActions;
  const isActive = incident?.status === 'ACTIVE';
  const isContained = incident?.status === 'CONTAINED' || incident?.status === 'RESOLVED';
  const canValidate = isActive && !validating && !isContained;

  useEffect(() => {
    const el = timelineRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [incidentMessages.length]);

  const handleValidate = useCallback(async () => {
    if (!incident || !canValidate) return;
    setValidating(true);
    try {
      const agentResponses = bandMessages.filter(m => incident.agentsInvolved.includes(m.from));
      await runExecutiveDirector(incident, agentResponses);
      const updated = useTOCStore.getState().incidents.find(i => i.id === incident.id) ?? incident;
      await runExecutiveReport(updated, useTOCStore.getState().bandMessages);
      navigate('/report');
    } catch (e) {
      console.error(e);
    } finally {
      setValidating(false);
    }
  }, [incident, bandMessages, canValidate, navigate]);

  const card: React.CSSProperties = { background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', overflow: 'hidden' };
  const levelColor = (incident?.level ?? 0) >= 4 ? C.critical : (incident?.level ?? 0) === 3 ? C.alert : C.gold;

  if (!incident) {
    return (
      <div style={{
        height: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', background: C.bg, padding: '24px',
      }}>
        <div style={{
          width: '72px', height: '72px', borderRadius: '50%', background: C.surface,
          border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px',
        }}>
          <ShieldAlert size={32} color={C.muted} strokeWidth={1.5} />
        </div>
        <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '1.1rem', letterSpacing: '0.08em' }}>
          AUCUN INCIDENT ACTIF
        </div>
        <p style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.75rem', marginTop: '8px', textAlign: 'center', maxWidth: '360px', lineHeight: 1.5 }}>
          La salle de crise s&apos;active automatiquement lors d&apos;un scénario météo ou sécurité depuis Mission Control.
        </p>
        <button onClick={() => navigate('/mission')} style={{
          marginTop: '18px', display: 'inline-flex', alignItems: 'center', gap: '8px',
          padding: '11px 20px', borderRadius: '6px', border: 'none', cursor: 'pointer',
          background: C.primary, color: '#fff',
          fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.78rem', letterSpacing: '0.12em',
        }}>
          <Play size={14} fill="#fff" /> LANCER UNE MISSION
        </button>
      </div>
    );
  }

  return (
    <div style={{ height: 'calc(100vh - 48px)', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: C.bg, position: 'relative' }}>
      {/* Urgency overlay */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0,
        background: `radial-gradient(ellipse at 50% 0%, ${C.critical}${pulse ? '12' : '06'} 0%, transparent 55%)`,
        transition: 'background 1.5s ease',
      }} />

      <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column', padding: '10px 12px 12px', gap: '8px', minHeight: 0 }}>

        {/* Header bandeau crise */}
        <div style={{
          ...card, padding: '12px 16px', flexShrink: 0,
          borderColor: `${C.critical}55`, boxShadow: `0 0 28px ${C.critical}12`,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <div style={{
                width: '44px', height: '44px', borderRadius: '50%', background: `${typeMeta.color}18`,
                border: `2px solid ${typeMeta.color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <TypeIcon size={22} color={typeMeta.color} strokeWidth={1.7} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{
                    color: C.critical, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700,
                    letterSpacing: '0.16em', background: `${C.critical}18`, padding: '2px 8px', borderRadius: '3px',
                    border: `1px solid ${C.critical}44`, animation: isActive ? 'toc-pulse 1.2s infinite' : 'none',
                  }}>
                    ● {isActive ? 'INCIDENT ACTIF' : isContained ? 'INCIDENT MAÎTRISÉ' : incident.status}
                  </span>
                  <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.58rem' }}>
                    #{incident.id.toUpperCase()}
                  </span>
                </div>
                <h1 style={{ fontFamily: 'Rajdhani, sans-serif', fontSize: '1.25rem', fontWeight: 700, color: C.text, margin: '4px 0 0', letterSpacing: '0.06em' }}>
                  {typeMeta.label} — {incident.location}
                </h1>
                {activeMatch ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <CountryLogo logoUrl={activeMatch.homeLogo ?? ''} flag={activeMatch.homeFlag} name={activeMatch.homeTeam} size={18} />
                    <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 600 }}>
                      {activeMatch.homeTeam.toUpperCase()} vs {activeMatch.awayTeam.toUpperCase()}
                    </span>
                    <CountryLogo logoUrl={activeMatch.awayLogo ?? ''} flag={activeMatch.awayFlag} name={activeMatch.awayTeam} size={18} />
                    <span style={{ color: C.muted, fontSize: '0.62rem' }}>· {activeMatch.stage}</span>
                  </div>
                ) : (
                  <div style={{ color: C.muted, fontSize: '0.68rem', marginTop: '4px' }}>{incident.match}</div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: levelColor, fontFamily: 'Rajdhani, sans-serif', fontSize: '2rem', fontWeight: 700, lineHeight: 1 }}>{incident.level}</div>
                <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', letterSpacing: '0.12em' }}>NIVEAU /5</div>
              </div>
              <div style={{ width: '1px', height: '36px', background: C.line }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: C.text, fontFamily: 'JetBrains Mono, monospace', fontSize: '1rem', fontWeight: 700 }}>{formatElapsed(elapsed)}</div>
                <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', letterSpacing: '0.12em' }}>DURÉE T+</div>
              </div>
              <div style={{ width: '1px', height: '36px', background: C.line }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ color: C.success, fontFamily: 'Rajdhani, sans-serif', fontSize: '1.2rem', fontWeight: 700 }}>{resolvedCount}/{totalActions}</div>
                <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.52rem', letterSpacing: '0.12em' }}>ACTIONS</div>
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div style={{ marginTop: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em' }}>EXÉCUTION DU PLAN</span>
              <span style={{ color: allDone ? C.success : C.alert, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.58rem' }}>{progressPct}%</span>
            </div>
            <div style={{ height: '4px', background: C.surface, borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${progressPct}%`, borderRadius: '2px',
                background: allDone ? C.success : `linear-gradient(90deg, ${C.alert}, ${C.critical})`,
                transition: 'width 0.4s ease',
              }} />
            </div>
          </div>
        </div>

        {/* Main 3-col */}
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 280px', gap: '8px', flex: 1, minHeight: 0 }}>

          {/* Plan de contingence */}
          <div style={{ ...card, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <PanelTitle>PLAN DE CONTINGENCE</PanelTitle>
            <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
              {incident.actions.map((action, idx) => {
                const meta = ACTION_META[action.status];
                const agentMeta = AGENT_META[action.assignedTo];
                return (
                  <div key={action.id} style={{
                    padding: '10px 10px', borderRadius: '6px', marginBottom: '6px',
                    background: action.status === 'IN_PROGRESS' ? `${C.alert}0c` : action.status === 'DONE' ? `${C.success}08` : C.surface,
                    border: `1px solid ${action.status === 'IN_PROGRESS' ? C.alert + '35' : action.status === 'DONE' ? C.success + '25' : C.line}`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{ color: meta.color, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem' }}>{meta.icon}</span>
                      <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.1em' }}>ACTION {idx + 1}</span>
                      <span style={{ color: meta.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', fontWeight: 700, marginLeft: 'auto' }}>{meta.label}</span>
                    </div>
                    <div style={{
                      color: action.status === 'DONE' ? C.muted : C.text,
                      fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', lineHeight: 1.4,
                      textDecoration: action.status === 'DONE' ? 'line-through' : 'none',
                    }}>
                      {action.description}
                    </div>
                    <button onClick={() => navigate(`/agents/${action.assignedTo}`)} style={{
                      marginTop: '6px', border: 'none', background: 'none', cursor: 'pointer', padding: 0,
                      color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700, letterSpacing: '0.06em',
                    }}>
                      → {agentMeta?.name ?? action.assignedTo.toUpperCase()}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Timeline Band */}
          <div style={{ ...card, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <PanelTitle>TIMELINE BAND · {incidentMessages.length} MESSAGES</PanelTitle>
            <div ref={timelineRef} style={{ flex: 1, overflowY: 'auto', padding: '8px 10px' }}>
              {incidentMessages.length === 0 ? (
                <div style={{ padding: '32px', textAlign: 'center', color: C.muted, fontSize: '0.72rem' }}>
                  En attente de communications Band…
                </div>
              ) : incidentMessages.map(msg => {
                const tOffset = formatElapsed(msg.timestamp - incident.startTime);
                const typeColor = { INFO: C.primary, ALERT: C.alert, CRITICAL: C.critical, DECISION: C.gold }[msg.type] ?? C.muted;
                return (
                  <div key={msg.id} style={{
                    display: 'flex', gap: '10px', marginBottom: '8px', padding: '8px 10px',
                    borderRadius: '6px', background: msg.type === 'CRITICAL' ? `${C.critical}08` : 'transparent',
                    borderLeft: `2px solid ${typeColor}`,
                  }}>
                    <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.58rem', flexShrink: 0, marginTop: '2px' }}>
                      T+{tOffset}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '3px' }}>
                        <span style={{ color: typeColor, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem', fontWeight: 700 }}>
                          {msg.from} → {msg.to}
                        </span>
                        <span style={{
                          color: typeColor, fontSize: '0.52rem', fontWeight: 700,
                          background: `${typeColor}18`, padding: '1px 5px', borderRadius: '2px',
                        }}>{msg.type}</span>
                      </div>
                      <div style={{ color: C.text, fontFamily: 'Inter, sans-serif', fontSize: '0.72rem', lineHeight: 1.45 }}>
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
            {/* Weather if WEATHER incident */}
            {incident.type === 'WEATHER' && weather && (
              <div style={card}>
                <PanelTitle>MÉTÉO · {weather.source === 'open-meteo' ? 'LIVE' : 'CACHE'}</PanelTitle>
                <div style={{ padding: '12px', display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <span style={{ fontSize: '28px' }}>{weather.emoji}</span>
                  <div>
                    <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '1.2rem' }}>{weather.tempC}°C</div>
                    <div style={{ color: C.muted, fontSize: '0.65rem' }}>{weather.condition}</div>
                    <div style={{ color: C.alert, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', fontWeight: 700, marginTop: '4px' }}>
                      Orage {weather.stormProbability}%{weather.thunderstormEta != null ? ` · ETA ${weather.thunderstormEta} min` : ''}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Agents */}
            <div style={{ ...card, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <PanelTitle>AGENTS MOBILISÉS ({involvedAgents.length})</PanelTitle>
              <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0' }}>
                {involvedAgents.map(agent => {
                  if (!agent) return null;
                  const meta = AGENT_META[agent.id];
                  const color = effectiveAgentColor(agent.id, agent.status);
                  const Icon = getAgentIcon(agent.id);
                  const pulsing = agent.status === 'ALERT' || agent.status === 'CRITICAL';
                  return (
                    <button key={agent.id} onClick={() => navigate(`/agents/${agent.id}`)} style={{
                      width: '100%', border: 'none', background: 'transparent', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', textAlign: 'left',
                      borderLeft: pulsing ? `2px solid ${color}` : '2px solid transparent',
                    }}>
                      <div style={{
                        width: '30px', height: '30px', borderRadius: '50%', background: C.surface,
                        border: `2px solid ${color}55`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: pulsing ? `0 0 10px ${color}44` : 'none',
                      }}>
                        <Icon size={14} color={color} strokeWidth={1.7} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.68rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {meta?.name ?? agent.name}
                        </div>
                        <div style={{ color, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem', letterSpacing: '0.08em' }}>{agent.status}</div>
                      </div>
                      {agent.messagesCount > 0 && (
                        <span style={{
                          background: `${color}22`, color, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.55rem',
                          padding: '2px 6px', borderRadius: '3px',
                        }}>{agent.messagesCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status */}
            <div style={{
              ...card, padding: '12px', textAlign: 'center',
              borderColor: isContained ? `${C.success}44` : isActive ? `${C.critical}44` : C.line,
              background: isContained ? `${C.success}08` : isActive ? `${C.critical}06` : C.card,
            }}>
              <div style={{
                color: isContained ? C.success : isActive ? C.critical : C.primary,
                fontFamily: 'Rajdhani, sans-serif', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.08em',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              }}>
                {isContained ? <CheckCircle2 size={16} color={C.success} /> : isActive ? <Clock size={16} color={C.critical} /> : null}
                {isContained ? 'INCIDENT MAÎTRISÉ' : isActive ? 'RÉPONSE EN COURS' : incident.status}
              </div>
              <div style={{ color: C.muted, fontSize: '0.62rem', marginTop: '4px' }}>Durée totale · {formatElapsed(elapsed)}</div>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: '8px', flexShrink: 0 }}>
          <button onClick={handleValidate} disabled={!canValidate} style={{
            ...card, padding: '12px', cursor: canValidate ? 'pointer' : 'not-allowed', opacity: canValidate ? 1 : 0.5,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
            color: canValidate ? C.gold : C.muted,
            fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.1em',
            borderColor: canValidate ? `${C.gold}55` : C.line,
            boxShadow: canValidate ? `0 0 20px ${C.gold}12` : 'none',
          }}>
            <CheckCircle2 size={16} color={canValidate ? C.gold : C.muted} />
            {validating ? 'VALIDATION EN COURS…' : allDone ? 'VALIDER & GÉNÉRER RAPPORT' : 'VALIDER LE PLAN — EXECUTIVE DIRECTOR'}
          </button>
          <button onClick={() => navigate('/report')} style={{
            ...card, padding: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.1em',
          }}>
            <FileText size={14} color={C.primary} /> RAPPORT
          </button>
          <button onClick={() => navigate('/agents')} style={{
            ...card, padding: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.1em',
          }}>
            <Network size={14} color={C.text} /> RÉSEAU
          </button>
          <button onClick={() => navigate('/matches')} style={{
            ...card, padding: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.1em',
          }}>
            COMMANDEMENT
          </button>
        </div>
      </div>
    </div>
  );
}
