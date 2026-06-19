import { useEffect, useMemo, useState } from 'react';
import { useTOCStore, AGENT_COUNT } from '../../store/tocStore';
import { calculateRiskScore } from '../../agents/analytics';
import { getLiveMatches } from '../../services/fotmob';

const C = {
  card: '#0e1a2e',
  line: '#18263d',
  primary: '#2979ff',
  critical: '#e5382b',
  success: '#00e676',
  gold: '#f0b429',
  alert: '#ff8b2d',
  text: '#edf3ff',
  muted: '#7f90ab',
};

const RISK_COLORS = { FAIBLE: '#00e676', MOYEN: '#f0b429', ELEVE: '#ff8b2d', CRITIQUE: '#e5382b' };

function Ico({ path, color }: { path: string; color: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <div style={{
      width: '32px', height: '32px', borderRadius: '8px',
      background: `${color}22`,
      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      {children}
    </div>
  );
}

function LiveDot() {
  const [p, setP] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setP(v => !v), 700);
    return () => clearInterval(t);
  }, []);
  return (
    <span style={{
      display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%',
      background: C.critical, marginLeft: '4px', verticalAlign: 'middle',
      opacity: p ? 1 : 0.15, transition: 'opacity 140ms linear',
    }} />
  );
}

function RiskRing({ score, color }: { score: number; color: string }) {
  const r = 16;
  const circ = 2 * Math.PI * r;
  const dash = Math.max((score / 100) * circ, 4);
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" style={{ flexShrink: 0 }}>
      <circle cx="20" cy="20" r={r} fill="none" stroke="#16253b" strokeWidth="5" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={color}
        strokeWidth="5" strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        transform="rotate(-90 20 20)"
        style={{ filter: `drop-shadow(0 0 4px ${color}99)` }}
      />
    </svg>
  );
}

function Card({
  iconColor, icon, label, value, sub, subColor, valueColor,
}: {
  iconColor: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub: React.ReactNode;
  subColor?: string;
  valueColor?: string;
}) {
  return (
    <div style={{
      background: C.card, borderRadius: '8px', padding: '8px 10px',
      display: 'flex', alignItems: 'center', gap: '10px',
      height: '64px', overflow: 'hidden',
      border: `1px solid ${C.line}`,
    }}>
      <Pill color={iconColor}>{icon}</Pill>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
          {label}
        </div>
        <div style={{ color: valueColor ?? C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '22px', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
          {value}
        </div>
        <div style={{ color: subColor ?? C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 600, marginTop: '1px' }}>
          {sub}
        </div>
      </div>
    </div>
  );
}

export default function KPIBar() {
  const agents = useTOCStore(s => s.agents);
  const incidents = useTOCStore(s => s.incidents);
  const bandMessages = useTOCStore(s => s.bandMessages);
  const risk = useMemo(() => calculateRiskScore({ agents, incidents }), [agents, incidents]);
  const [liveCount, setLiveCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const go = async () => {
      try { const m = await getLiveMatches(); if (!cancelled) setLiveCount(m.length); } catch {}
    };
    go();
    const t = setInterval(go, 30000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const active = incidents.filter(i => i.status === 'ACTIVE');
  const onlineAgents = agents.filter(a => a.status !== 'IDLE').length;
  const riskColor = RISK_COLORS[risk.level];
  const operational = active.length === 0 && risk.level === 'FAIBLE';
  const incColor = active.length > 0 ? C.critical : C.muted;

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
      gap: '8px', padding: '8px 10px',
      borderBottom: `1px solid ${C.line}`, flexShrink: 0,
    }}>
      {/* 1 - Incidents */}
      <Card
        iconColor={incColor}
        icon={<Ico color={incColor} path="M12 2L4 6v6c0 5.2 3.4 10 8 11 4.6-1 8-5.8 8-11V6l-8-4z" />}
        label="INCIDENTS ACTIFS"
        value={active.length}
        valueColor={active.length > 0 ? C.critical : C.text}
        sub={active.length > 0 ? 'Critique' : 'Aucun'}
        subColor={active.length > 0 ? C.critical : C.muted}
      />

      {/* 2 - Agents */}
      <Card
        iconColor={C.success}
        icon={<Ico color={C.success} path="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />}
        label="AGENTS EN LIGNE"
        value={`${onlineAgents}/${AGENT_COUNT}`}
        sub="Actifs"
        subColor={C.success}
      />

      {/* 3 - Matchs */}
      <Card
        iconColor={C.critical}
        icon={<Ico color={C.critical} path="M12 22c5.52 0 10-4.48 10-10S17.52 2 12 2 2 6.48 2 12s4.48 10 10 10z" />}
        label="MATCHS EN COURS"
        value={liveCount}
        sub={<span style={{ display: 'flex', alignItems: 'center' }}>Live<LiveDot /></span>}
        subColor={C.critical}
      />

      {/* 4 - Messages */}
      <Card
        iconColor={C.primary}
        icon={<Ico color={C.primary} path="M21 15a2 2 0 01-2 2H8l-5 4V5a2 2 0 012-2h14a2 2 0 012 2z" />}
        label="MESSAGES AUJOURD'HUI"
        value={bandMessages.length}
        sub={bandMessages.length > 0 ? 'flux actif' : 'en attente'}
        subColor={C.muted}
      />

      {/* 5 - Risque Global */}
      <div style={{
        background: C.card, borderRadius: '8px', padding: '8px 10px',
        display: 'flex', alignItems: 'center', gap: '10px',
        height: '64px', overflow: 'hidden', border: `1px solid ${C.line}`,
      }}>
        <RiskRing score={risk.score} color={riskColor} />
        <div style={{ minWidth: 0 }}>
          <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
            RISQUE GLOBAL
          </div>
          <div style={{ color: riskColor, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '22px', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
            {risk.score}<span style={{ fontSize: '10px', color: C.muted }}>/100</span>
          </div>
          <div style={{ color: riskColor, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 600, whiteSpace: 'nowrap' }}>
            Niveau: {risk.level}
          </div>
        </div>
      </div>

      {/* 6 - Système */}
      <div style={{
        background: C.card, borderRadius: '8px', padding: '8px 10px',
        display: 'flex', alignItems: 'center', gap: '10px',
        height: '64px', overflow: 'hidden', border: `1px solid ${C.line}`,
      }}>
        <Pill color={operational ? C.success : C.alert}>
          <Ico
            color={operational ? C.success : C.alert}
            path={operational
              ? 'M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3'
              : 'M10.29 3.86L1.82 18A2 2 0 003.53 21h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01'
            }
          />
        </Pill>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
            SYSTÈME
          </div>
          <div style={{ color: operational ? C.success : C.alert, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '14px', lineHeight: 1.2, whiteSpace: 'nowrap' }}>
            {operational ? 'OPÉRATIONNEL' : 'DÉGRADÉ'}
          </div>
          <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px' }}>
            {operational ? 'Tous les systèmes fonctionnels' : 'Surveillance renforcée'}
          </div>
        </div>
      </div>
    </div>
  );
}
