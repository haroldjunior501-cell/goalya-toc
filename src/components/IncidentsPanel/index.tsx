import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTOCStore } from '../../store/tocStore';

const C = {
  card: '#0e1a2e',
  cardBorder: '#162035',
  line: '#18263d',
  alert: '#f0b429',
  critical: '#e5382b',
  text: '#edf3ff',
  muted: '#7f90ab',
};

const TYPE_META: Record<string, { icon: string; title: string }> = {
  WEATHER:   { icon: '⛈', title: 'ALERTE MÉTÉO' },
  SECURITY:  { icon: '🛡', title: 'SÉCURITÉ - STADE' },
  TRANSPORT: { icon: '🚌', title: 'TRANSPORT' },
  MEDICAL:   { icon: '🚑', title: 'MÉDICAL' },
  CYBER:     { icon: '🔒', title: 'CYBERSÉCURITÉ' },
};

function severity(level: number) {
  if (level >= 3) return { label: 'CRITIQUE', color: C.critical, bg: 'rgba(229,56,43,0.12)' };
  return { label: 'ATTENTION', color: C.alert, bg: 'rgba(240,180,41,0.12)' };
}

export default function IncidentsPanel() {
  const navigate = useNavigate();
  const incidents = useTOCStore(s => s.incidents);
  const active = useMemo(() => incidents.filter(i => i.status === 'ACTIVE'), [incidents]);
  const [pulse, setPulse] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 800);
    return () => clearInterval(t);
  }, []);

  return (
    /* Card racine — fond et bordure distincts */
    <div style={{
      background: C.card,
      borderRadius: '8px',
      border: `1px solid ${C.cardBorder}`,
      flex: 1,
      minHeight: 0,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* Header — flex-shrink-0 */}
      <div style={{
        height: '44px', padding: '0 14px',
        borderBottom: `1px solid ${C.line}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <span style={{ color: '#93a6c2', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.22em', fontWeight: 700 }}>
          INCIDENTS ACTIFS
        </span>
        <button
          onClick={() => navigate('/crisis')}
          style={{ border: 'none', background: 'none', color: '#8aa0c0', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
        >
          Voir tout →
        </button>
      </div>

      {/* Contenu scrollable — flex-1 */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '10px 12px' }}>
        {active.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8ea0b9', fontFamily: 'Rajdhani, sans-serif', fontSize: '11px' }}>
            Aucun incident actif
          </div>
        ) : (
          active.map(inc => {
            const meta = TYPE_META[inc.type] ?? { icon: '⚠', title: inc.type };
            const tone = severity(inc.level);
            return (
              <button
                key={inc.id}
                onClick={() => navigate(`/crisis/${inc.id}`)}
                style={{
                  width: '100%', textAlign: 'left',
                  borderRadius: '10px',
                  border: `1px solid ${tone.color}2f`,
                  background: tone.bg,
                  padding: '10px 12px', marginBottom: '8px',
                  display: 'grid',
                  gridTemplateColumns: '44px minmax(0, 1fr) auto',
                  gap: '10px', cursor: 'pointer',
                }}
              >
                <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: `${tone.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                  {meta.icon}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: tone.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '11px', fontWeight: 700, letterSpacing: '0.08em' }}>
                    {meta.title}
                  </div>
                  <div style={{ color: '#c9d6ea', fontSize: '10px', marginTop: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {inc.location}
                  </div>
                  <div style={{ color: C.muted, fontSize: '9px', marginTop: '3px' }}>📍 {inc.location}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', flexShrink: 0 }}>
                  <span style={{ padding: '4px 8px', borderRadius: '999px', background: `${tone.color}25`, color: tone.color, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '9px', letterSpacing: '0.08em', whiteSpace: 'nowrap' }}>
                    {tone.label}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bouton SALLE DE CRISE — flex-shrink-0, toujours en bas */}
      <div style={{ padding: '0 12px 12px', flexShrink: 0 }}>
        <button
          onClick={() => navigate('/crisis')}
          style={{
            width: '100%', height: '44px',
            borderRadius: '8px',
            border: `1px solid ${active.length > 0 ? 'rgba(229,56,43,0.5)' : C.line}`,
            background: active.length > 0 ? 'rgba(229,56,43,0.12)' : '#162035',
            color: active.length > 0 ? '#ff8f84' : '#b9c5d8',
            fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '12px',
            letterSpacing: '0.14em', cursor: 'pointer',
            opacity: active.length > 0 ? (pulse ? 1 : 0.75) : 1,
            boxShadow: active.length > 0 ? '0 0 16px rgba(229,56,43,0.14)' : 'none',
            transition: 'opacity 120ms linear',
          }}
        >
          🚨 SALLE DE CRISE
        </button>
      </div>
    </div>
  );
}
