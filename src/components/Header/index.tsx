import { useEffect, useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useTOCStore, AGENT_COUNT } from '../../store/tocStore';

const C = {
  bg: '#0e1a2e',
  line: '#162035',
  primary: '#2979ff',
  critical: '#e5382b',
  text: '#eef4ff',
  muted: '#7f90ab',
};

const NAV = [
  { to: '/', label: 'COMMANDEMENT' },
  { to: '/mission', label: 'MISSION' },
  { to: '/agents', label: 'AGENTS' },
  { to: '/crisis', label: 'SALLE DE CRISE' },
  { to: '/players', label: 'JOUEURS' },
  { to: '/report', label: 'RAPPORTS' },
];

function Clock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const utc = new Date(time.getTime() - 4 * 60 * 60 * 1000);
  return (
    <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
      {utc.toISOString().slice(11, 19)} UTC-4
    </span>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <div style={{
      padding: '3px 10px', borderRadius: '6px', background: '#162035',
      border: '1px solid #18263d', color: '#a8b5cb',
      fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700,
      letterSpacing: '0.08em', whiteSpace: 'nowrap',
    }}>
      {label}
    </div>
  );
}

function IncidentBadge({ count }: { count: number }) {
  const [pulse, setPulse] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 800);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{
      padding: '3px 10px', borderRadius: '6px',
      border: `1px solid rgba(229,56,43,0.5)`,
      background: 'rgba(229,56,43,0.12)',
      color: '#ff8d80', fontFamily: 'Rajdhani, sans-serif',
      fontSize: '10px', fontWeight: 700, letterSpacing: '0.06em',
      display: 'flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap',
      opacity: pulse ? 1 : 0.7, transition: 'opacity 120ms linear',
    }}>
      ⚠ INCIDENT ACTIF
      <span style={{
        minWidth: '16px', height: '16px', borderRadius: '50%',
        background: C.critical, color: '#fff',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '9px', padding: '0 3px',
      }}>{count}</span>
    </div>
  );
}

export default function Header() {
  const { agents, bandMessages, incidents } = useTOCStore();
  const activeCount = agents.filter(a => a.status !== 'IDLE').length;
  const activeIncidents = incidents.filter(i => i.status === 'ACTIVE').length;

  return (
    <header style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
      height: '48px', display: 'flex', alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 20px', gap: '12px',
      background: C.bg,
      borderBottom: `1px solid ${C.line}`,
      backdropFilter: 'blur(14px)',
    }}>
      {/* LEFT: Logo */}
      <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '9px', flexShrink: 0, textDecoration: 'none' }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.primary} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <ellipse cx="12" cy="12" rx="4.5" ry="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M4.8 7.5h14.4M4.8 16.5h14.4" />
        </svg>
        <div>
          <div style={{ color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '18px', lineHeight: 1, letterSpacing: '0.14em' }}>
            GOALYA
          </div>
          <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '8px', letterSpacing: '0.18em', marginTop: '1px', whiteSpace: 'nowrap' }}>
            GLOBAL FOOTBALL OPERATIONS CENTER
          </div>
        </div>
      </Link>

      {/* CENTER: Title */}
      <div style={{ flexShrink: 0, textAlign: 'center' }}>
        <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '14px', lineHeight: 1, letterSpacing: '0.1em', whiteSpace: 'nowrap' }}>
          CENTRE DE COMMANDEMENT
        </div>
        <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.16em', marginTop: '3px', whiteSpace: 'nowrap' }}>
          FIFA WORLD CUP 2026™
        </div>
      </div>

      {/* NAV */}
      <nav style={{ display: 'flex', alignItems: 'center', gap: '20px', flex: 1, justifyContent: 'center', minWidth: 0 }}>
        {NAV.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            style={({ isActive }) => ({
              textDecoration: 'none',
              color: isActive ? C.primary : C.muted,
              fontFamily: 'Rajdhani, sans-serif',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.16em',
              padding: '4px 0',
              borderBottom: isActive ? `2px solid ${C.primary}` : '2px solid transparent',
              whiteSpace: 'nowrap',
            })}
          >
            {label}
          </NavLink>
        ))}
      </nav>

      {/* RIGHT */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        <Pill label={`AGENTS ${activeCount}/${AGENT_COUNT}`} />
        <Pill label={`MESSAGES ${bandMessages.length}`} />
        {activeIncidents > 0 ? <IncidentBadge count={activeIncidents} /> : null}
        <Clock />
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 01-3.46 0" />
        </svg>
      </div>
    </header>
  );
}
