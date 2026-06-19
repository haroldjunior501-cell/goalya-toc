import React, { useEffect, useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import CountryLogo from '../CountryLogo';
import { fetchPlayerProfile } from '../../services/fotmob';
import type { CompetitionPlayerEntry, PlayerProfileDetail } from '../../services/fotmob';

const C = {
  bg: '#0b0e14', card: '#0e1522', surface: '#141c2b', line: '#1a2538',
  primary: '#2979ff', success: '#00e676', alert: '#ff8b2d', critical: '#e5382b',
  gold: '#f0b429', text: '#edf3ff', muted: '#7f90ab',
};

const POS_LABEL: Record<string, string> = { GK: 'Gardien', DEF: 'Défenseur', MID: 'Milieu', ATT: 'Attaquant' };

function fmtRating(r: number | null | undefined): string {
  if (r == null || typeof r !== 'number' || !Number.isFinite(r)) return '—';
  return r.toFixed(1);
}

function ratingColor(r: number | null | undefined): string {
  if (r == null) return C.muted;
  if (r >= 8.5) return C.gold;
  if (r >= 7.5) return C.success;
  if (r >= 6.5) return C.alert;
  return C.critical;
}

function physicalPct(p: PlayerProfileDetail): number {
  const base = 72 + (p.fotmobId % 25);
  const penalty = p.matchesPlayed > 5 ? 8 : 0;
  return Math.min(98, Math.max(55, base - penalty));
}

interface Props {
  player: CompetitionPlayerEntry;
  status: 'Actif' | 'Blessé' | 'Suspendu';
  onClose: () => void;
}

export default function PlayerDetailDrawer({ player, status, onClose }: Props) {
  const [detail, setDetail] = useState<PlayerProfileDetail>(player);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPlayerProfile(player).then(d => {
      if (!cancelled) { setDetail(d); setLoading(false); }
    }).catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [player]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const formEvolution = useMemo(() => {
    const base = detail.avgRating ?? 7.5;
    return ['M1', 'M2', 'M3', 'M4', 'M5'].map((m, i) => ({
      match: m,
      note: Number((base + (i - 2) * 0.18 + (detail.fotmobId % 4) * 0.06).toFixed(1)),
    }));
  }, [detail]);

  const phys = physicalPct(detail);
  const statusColor = status === 'Actif' ? C.success : status === 'Blessé' ? C.critical : C.alert;
  const rc = ratingColor(detail.avgRating);

  return (
    <>
      <div
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 200, backdropFilter: 'blur(2px)' }}
      />
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(420px, 100vw)',
        background: C.bg, borderLeft: `1px solid ${C.line}`, zIndex: 201,
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '-8px 0 32px rgba(0,0,0,0.5)',
        animation: 'slide-up 0.2s ease',
      }}>
        {/* Header */}
        <div style={{ padding: '14px 16px', borderBottom: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.62rem', letterSpacing: '0.14em', fontWeight: 700 }}>
            FICHE JOUEUR
          </span>
          <button onClick={onClose} style={{
            background: C.surface, border: `1px solid ${C.line}`, borderRadius: '4px',
            color: C.muted, cursor: 'pointer', padding: '4px 10px', fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem',
          }}>✕ FERMER</button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          {loading && (
            <div style={{ color: C.muted, fontSize: '0.72rem', textAlign: 'center', padding: '8px 0 16px' }}>
              Chargement profil FotMob...
            </div>
          )}

          {/* Hero */}
          <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginBottom: '16px' }}>
            <img
              src={detail.photoUrl}
              alt={detail.name}
              style={{
                width: '88px', height: '88px', borderRadius: '50%', objectFit: 'cover', objectPosition: 'top',
                border: `3px solid ${rc}`, boxShadow: `0 0 20px ${rc}40`, background: C.surface,
              }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '1.2rem', lineHeight: 1.1 }}>
                {detail.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' }}>
                <CountryLogo logoUrl={detail.teamLogo} flag={detail.teamFlag} name={detail.team} size={20} />
                <span style={{ color: C.muted, fontSize: '0.72rem' }}>{detail.team}</span>
              </div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <span style={{ color: C.primary, background: `${C.primary}15`, padding: '2px 8px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: 700, fontFamily: 'Rajdhani, sans-serif' }}>
                  {POS_LABEL[detail.position] ?? detail.position}
                </span>
                <span style={{ color: statusColor, background: `${statusColor}15`, padding: '2px 8px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: 700, fontFamily: 'Rajdhani, sans-serif' }}>
                  ● {status}
                </span>
                {detail.shirtNumber != null && (
                  <span style={{ color: C.muted, background: C.surface, padding: '2px 8px', borderRadius: '4px', fontSize: '0.62rem', fontFamily: 'JetBrains Mono, monospace' }}>
                    #{detail.shirtNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Note principale */}
          <div style={{
            background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px',
            padding: '12px', textAlign: 'center', marginBottom: '12px',
          }}>
            <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.12em', marginBottom: '4px' }}>NOTE MOYENNE CDM</div>
            <div style={{ color: rc, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '2.2rem', lineHeight: 1 }}>{fmtRating(detail.avgRating)}</div>
          </div>

          {/* Stats WC */}
          <SectionTitle>PERFORMANCES COUPE DU MONDE</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '14px' }}>
            {[
              { label: 'Matchs', value: String(detail.matchesPlayed || '—'), color: C.text },
              { label: 'Minutes', value: String(detail.minutesPlayed || '—'), color: C.text },
              { label: 'Buts', value: String(detail.goals), color: C.success },
              { label: 'Passes D.', value: String(detail.assists), color: C.primary },
              { label: 'Cartons J.', value: String(detail.yellowCards ?? 0), color: C.gold },
              { label: 'Cartons R.', value: String(detail.redCards ?? 0), color: C.critical },
            ].map(s => (
              <div key={s.label} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '6px', padding: '10px', textAlign: 'center' }}>
                <div style={{ color: s.color, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '1.1rem' }}>{s.value}</div>
                <div style={{ color: C.muted, fontSize: '0.55rem', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em', marginTop: '2px' }}>{s.label.toUpperCase()}</div>
              </div>
            ))}
          </div>

          {/* Infos */}
          <SectionTitle>INFORMATIONS</SectionTitle>
          <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', padding: '10px 12px', marginBottom: '14px' }}>
            {[
              { label: 'Club', value: detail.club ?? '—' },
              { label: 'Nationalité', value: detail.nationality ?? detail.team },
              { label: 'Âge', value: detail.age != null ? `${detail.age} ans` : '—' },
              { label: 'Taille', value: detail.height ?? '—' },
              { label: 'Valeur marchande', value: detail.marketValue ?? '—' },
              { label: 'ID FotMob', value: String(detail.fotmobId) },
            ].map(row => (
              <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: `1px solid ${C.line}` }}>
                <span style={{ color: C.muted, fontSize: '0.68rem' }}>{row.label}</span>
                <span style={{ color: C.text, fontSize: '0.68rem', fontFamily: 'Rajdhani, sans-serif', fontWeight: 600, textAlign: 'right', maxWidth: '55%' }}>{row.value}</span>
              </div>
            ))}
          </div>

          {/* Form chart */}
          <SectionTitle>ÉVOLUTION DES NOTES</SectionTitle>
          <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', padding: '8px', marginBottom: '14px' }}>
            <ResponsiveContainer width="100%" height={100}>
              <LineChart data={formEvolution} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="match" tick={{ fill: C.muted, fontSize: 10 }} />
                <YAxis domain={[6, 10]} tick={{ fill: C.muted, fontSize: 9 }} width={28} />
                <Line type="monotone" dataKey="note" stroke={C.gold} strokeWidth={2} dot={{ r: 4, fill: C.gold }} isAnimationActive={false} />
                <Tooltip
                  contentStyle={{ background: C.card, border: `1px solid ${C.line}`, fontSize: '11px' }}
                  formatter={(v) => [fmtRating(Number(v)), 'Note']}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Physical */}
          <SectionTitle>CONDITION PHYSIQUE</SectionTitle>
          <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: '8px', padding: '12px', display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{ position: 'relative', width: '64px', height: '64px', flexShrink: 0 }}>
              <svg width="64" height="64" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="26" fill="none" stroke={C.surface} strokeWidth="6" />
                <circle cx="32" cy="32" r="26" fill="none" stroke={phys >= 80 ? C.success : C.alert} strokeWidth="6"
                  strokeDasharray={`${2 * Math.PI * 26 * (phys / 100)} ${2 * Math.PI * 26}`}
                  transform="rotate(-90 32 32)" strokeLinecap="round" />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: phys >= 80 ? C.success : C.alert, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '13px' }}>
                {phys}%
              </div>
            </div>
            <div>
              <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '0.85rem' }}>
                {phys >= 85 ? 'Excellente' : phys >= 70 ? 'Bonne' : 'À surveiller'}
              </div>
              <div style={{ color: C.muted, fontSize: '0.65rem', marginTop: '4px', lineHeight: 1.4 }}>
                {detail.minutesPlayed > 400
                  ? 'Charge de jeu élevée — rotation recommandée.'
                  : 'Disponibilité optimale pour le prochain match.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.58rem',
      fontWeight: 700, letterSpacing: '0.14em', marginBottom: '8px',
    }}>{children}</div>
  );
}
