import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, X } from 'lucide-react';
import { useTOCStore } from '../../store/tocStore';
import { useState } from 'react';

const C = {
  card: '#0e1a2e',
  line: '#18263d',
  primary: '#2979ff',
  success: '#00e676',
  gold: '#f0b429',
  text: '#edf3ff',
  muted: '#7f90ab',
};

const STEPS = [
  { id: 'command', path: '/', label: '1. Vue globale', desc: '16 stades · KPIs · carte opérationnelle CDM 2026' },
  { id: 'mission', path: '/mission', label: '2. Mission', desc: 'Sélectionner un match + scénario → LANCER' },
  { id: 'agents', path: '/agents', label: '3. Réseau agents', desc: '16 agents IA · hiérarchie · flux Band en direct' },
  { id: 'crisis', path: '/crisis', label: '4. Salle de crise', desc: 'Plan de contingence · actions coordonnées' },
  { id: 'report', path: '/report', label: '5. Rapport exécutif', desc: 'Synthèse ED · export jury' },
] as const;

export default function DemoMissionGuide() {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const { tocStatus, incidents, bandMessages, activeMatch } = useTOCStore();

  const currentIdx = useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/report')) return 4;
    if (p.startsWith('/crisis')) return 3;
    if (p.startsWith('/agents')) return 2;
    if (p.startsWith('/mission')) return 1;
    if (p === '/' || p.startsWith('/matches')) return 0;
    return -1;
  }, [location.pathname]);

  const suggestedIdx = useMemo(() => {
    if (tocStatus === 'REPORT_READY') return 4;
    if (incidents.some(i => i.status === 'ACTIVE')) return 3;
    if (bandMessages.length > 2 || tocStatus === 'INCIDENT') return 2;
    if (activeMatch) return 2;
    return 0;
  }, [tocStatus, incidents, bandMessages.length, activeMatch]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        style={{
          position: 'fixed', bottom: '16px', right: '16px', zIndex: 200,
          background: C.primary, border: 'none', borderRadius: '8px',
          padding: '10px 16px', cursor: 'pointer',
          color: '#fff', fontFamily: 'Rajdhani, sans-serif', fontSize: '11px',
          fontWeight: 700, letterSpacing: '0.12em', boxShadow: '0 4px 24px rgba(41,121,255,0.35)',
        }}
      >
        GUIDE JURY
      </button>
    );
  }

  const nextStep = STEPS[Math.min(suggestedIdx + 1, STEPS.length - 1)];

  return (
    <div style={{
      position: 'fixed', bottom: '16px', right: '16px', zIndex: 200,
      width: '320px', background: C.card, border: `1px solid ${C.line}`,
      borderRadius: '10px', overflow: 'hidden',
      boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
    }}>
      <div style={{
        padding: '10px 14px', borderBottom: `1px solid ${C.line}`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'rgba(41,121,255,0.08)',
      }}>
        <div>
          <div style={{ color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700, letterSpacing: '0.16em' }}>
            PARCOURS JURY · CDM 2026
          </div>
          <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '10px', marginTop: '2px' }}>
            Comment 16 agents pilotent la compétition
          </div>
        </div>
        <button type="button" onClick={() => setCollapsed(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, padding: '4px' }}>
          <X size={14} />
        </button>
      </div>

      <div style={{ padding: '8px 10px', maxHeight: '220px', overflowY: 'auto' }}>
        {STEPS.map((step, i) => {
          const isCurrent = i === currentIdx;
          const isDone = i < suggestedIdx || (i === 4 && tocStatus === 'REPORT_READY');
          const isNext = i === suggestedIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => navigate(step.path)}
              style={{
                width: '100%', textAlign: 'left', background: isNext ? 'rgba(41,121,255,0.1)' : 'transparent',
                border: isNext ? `1px solid ${C.primary}44` : '1px solid transparent',
                borderRadius: '6px', padding: '8px 10px', marginBottom: '4px', cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  width: '18px', height: '18px', borderRadius: '50%', flexShrink: 0,
                  background: isDone ? C.success : isCurrent ? C.primary : C.line,
                  color: '#fff', fontSize: '9px', fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'JetBrains Mono, monospace',
                }}>
                  {isDone ? '✓' : i + 1}
                </span>
                <span style={{
                  color: isCurrent ? C.text : C.muted,
                  fontFamily: 'Rajdhani, sans-serif', fontSize: '11px', fontWeight: 700,
                  letterSpacing: '0.06em',
                }}>
                  {step.label}
                </span>
              </div>
              <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '9px', marginTop: '3px', paddingLeft: '26px', lineHeight: 1.35 }}>
                {step.desc}
              </div>
            </button>
          );
        })}
      </div>

      {suggestedIdx < STEPS.length - 1 && (
        <div style={{ padding: '8px 12px', borderTop: `1px solid ${C.line}` }}>
          <button
            type="button"
            onClick={() => navigate(nextStep.path)}
            style={{
              width: '100%', background: C.primary, border: 'none', borderRadius: '6px',
              padding: '9px 12px', cursor: 'pointer', color: '#fff',
              fontFamily: 'Rajdhani, sans-serif', fontSize: '11px', fontWeight: 700,
              letterSpacing: '0.1em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            }}
          >
            Étape suivante : {nextStep.label.split('. ')[1]}
            <ChevronRight size={14} />
          </button>
        </div>
      )}

      {tocStatus === 'REPORT_READY' && (
        <div style={{
          padding: '8px 12px', borderTop: `1px solid ${C.line}`,
          background: 'rgba(0,230,118,0.08)', color: C.success,
          fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700,
          letterSpacing: '0.1em', textAlign: 'center',
        }}>
          ● DÉMO COMPLÈTE — Rapport prêt pour le jury
        </div>
      )}
    </div>
  );
}
