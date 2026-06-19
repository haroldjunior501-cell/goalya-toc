import { useEffect, useMemo, useRef, useState } from 'react';
import { openBandChat } from '../../constants/bandLinks';
import { useTOCStore } from '../../store/tocStore';
import type { BandMessage, BandMessageType } from '../../types';

const C = {
  card: '#0e1a2e',
  cardBorder: '#162035',
  line: '#18263d',
  primary: '#2979ff',
  alert: '#f0b429',
  critical: '#e5382b',
  success: '#00e676',
  text: '#edf3ff',
  muted: '#7f90ab',
};

const TYPE_COLOR: Record<BandMessageType, string> = {
  INFO: '#8ca7cf',
  ALERT: C.alert,
  CRITICAL: C.critical,
  DECISION: C.primary,
};

const AGENT_SHORT: Record<string, string> = {
  'executive-director': 'Direction',
  'competition-ops': 'Compétition',
  'stadium-ops': 'Stades',
  security: 'Sécurité',
  transport: 'Transport',
  ticketing: 'Billetterie',
  'media-ops': 'Médias',
  marketing: 'Marketing',
  'fan-engagement': 'Fans',
  'weather-intel': 'Météo',
  cybersecurity: 'Cyber',
  'medical-ops': 'Médical',
  'crisis-management': 'Crise',
  'executive-report': 'Rapport',
  'player-intelligence': 'Joueurs',
  analytics: 'Analytics',
};

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function MessageRow({ message }: { message: BandMessage }) {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '38px 80px minmax(0, 1fr)',
      gap: '8px', alignItems: 'center',
      padding: '8px 14px',
      borderBottom: `1px solid rgba(24,38,61,0.5)`,
    }}>
      <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.68rem' }}>
        {formatTime(message.timestamp)}
      </span>
      <span style={{ color: TYPE_COLOR[message.type], fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.78rem', letterSpacing: '0.06em' }}>
        {AGENT_SHORT[message.from] ?? message.from}
      </span>
      <span style={{ color: '#d8e4f7', fontSize: '0.78rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {message.content}
      </span>
    </div>
  );
}

export default function BandFeed() {
  const bandMessages = useTOCStore(s => s.bandMessages);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pulse, setPulse] = useState(true);
  const visible = useMemo(() => bandMessages.slice(-12), [bandMessages]);

  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 850);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [visible]);

  return (
    <div
      role="button"
      tabIndex={0}
      title="Ouvrir la conversation Band"
      onClick={openBandChat}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBandChat(); } }}
      style={{
        background: C.card,
        borderRadius: '8px',
        border: `1px solid ${C.cardBorder}`,
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'border-color 160ms, box-shadow 160ms',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'rgba(41,121,255,0.4)';
        e.currentTarget.style.boxShadow = '0 0 0 1px rgba(41,121,255,0.12)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = C.cardBorder;
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Header */}
      <div style={{
        height: '44px', padding: '0 14px',
        borderBottom: `1px solid ${C.line}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
          <span style={{
            width: '9px', height: '9px', borderRadius: '50%',
            background: C.success,
            boxShadow: '0 0 8px rgba(0,230,118,0.4)',
            opacity: pulse ? 1 : 0.3, transition: 'opacity 140ms linear',
            display: 'inline-block', flexShrink: 0,
          }} />
          <span style={{ color: '#93a6c2', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.22em', fontWeight: 700, whiteSpace: 'nowrap' }}>
            DIFFUSION LIVE DU GROUPE
          </span>
        </div>
        <span style={{
          padding: '3px 9px', borderRadius: '999px',
          border: '1px solid rgba(41,121,255,0.35)',
          background: 'rgba(41,121,255,0.12)',
          color: '#84afff',
          fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700,
        }}>
          {bandMessages.length} msg
        </span>
      </div>

      {/* Messages list */}
      <div ref={scrollRef} style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {visible.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '6px', color: C.muted }}>
            <div style={{ fontSize: '1.8rem', opacity: 0.2 }}>◈</div>
            <div style={{ fontSize: '0.95rem', color: '#91a1ba', fontFamily: 'Rajdhani, sans-serif' }}>Aucun message Band</div>
            <div style={{ fontSize: '0.8rem', opacity: 0.65, fontFamily: 'Rajdhani, sans-serif' }}>En attente d&apos;activation TOC...</div>
          </div>
        ) : (
          visible.map(m => <MessageRow key={m.id} message={m} />)
        )}
      </div>

      <div style={{
        padding: '8px 14px',
        borderTop: `1px solid ${C.line}`,
        textAlign: 'center',
        flexShrink: 0,
      }}>
        <span style={{
          color: C.primary,
          fontFamily: 'Rajdhani, sans-serif',
          fontSize: '10px',
          fontWeight: 600,
        }}>
          {bandMessages.length > 0 ? 'Ouvrir sur Band →' : 'Ouvrir la conversation Band →'}
        </span>
      </div>
    </div>
  );
}
