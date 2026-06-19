import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, Plus } from 'lucide-react';
import { useTOCStore } from '../store/tocStore';
import { AGENT_LABEL } from '../constants/agentMeta';
import { AGENT_ROLE_COLOR, AGENT_ROLE_ICON, effectiveAgentColor } from '../constants/agentVisuals';
import IncidentsPanel from '../components/IncidentsPanel';
import { openBandChat } from '../constants/bandLinks';
import type { BandMessageType } from '../types';

// ── Palette ────────────────────────────────────────────────────────────────
const C = {
  bg: '#091321', card: '#0e1a2e', surface: '#162035', line: '#18263d',
  primary: '#2979ff', alert: '#f0b429', critical: '#e5382b',
  success: '#00e676', muted: '#7f90ab', text: '#edf3ff', violet: '#a855f7',
};

// ── Role map (shared with AgentsPanel) ─────────────────────────────────────
const ROLE_COLOR = AGENT_ROLE_COLOR;
const ROLE_ICON = AGENT_ROLE_ICON;
const effectiveColor = effectiveAgentColor;

const EN_NAME: Record<string, string> = {
  'executive-director':  'Executive Director',   'crisis-management':   'Crisis Management',
  'competition-ops':     'Competition Operations','analytics':           'Analytics',
  'executive-report':    'Executive Report',      'player-intelligence': 'Player Intelligence',
  'stadium-ops':         'Stadium Operations',    'security':            'Security',
  'transport':           'Transport',             'ticketing':           'Ticketing',
  'media-ops':           'Media Operations',      'marketing':           'Marketing & Sponsorship',
  'fan-engagement':      'Fan Engagement',        'weather-intel':       'Weather Intelligence',
  'cybersecurity':       'Cybersecurity',         'medical-ops':         'Medical Operations',
};

// ── Layout ─────────────────────────────────────────────────────────────────
const VW = 1000;
const VH = 620;   // percentage denominator

type NodeDef = { id: string; x: number; y: number; size: number };

const NODES: NodeDef[] = [
  { id: 'executive-director',  x: 500, y: 68,  size: 72 },
  { id: 'crisis-management',   x: 100, y: 225, size: 64 },
  { id: 'competition-ops',     x: 300, y: 225, size: 64 },
  { id: 'analytics',           x: 500, y: 225, size: 64 },
  { id: 'executive-report',    x: 700, y: 225, size: 64 },
  { id: 'player-intelligence', x: 900, y: 225, size: 64 },
  { id: 'stadium-ops',         x: 100, y: 385, size: 64 },
  { id: 'security',            x: 300, y: 385, size: 64 },
  { id: 'transport',           x: 500, y: 385, size: 64 },
  { id: 'ticketing',           x: 700, y: 385, size: 64 },
  { id: 'media-ops',           x: 900, y: 385, size: 64 },
  { id: 'marketing',           x: 100, y: 535, size: 64 },
  { id: 'fan-engagement',      x: 300, y: 535, size: 64 },
  { id: 'weather-intel',       x: 500, y: 535, size: 64 },
  { id: 'cybersecurity',       x: 700, y: 535, size: 64 },
  { id: 'medical-ops',         x: 900, y: 535, size: 64 },
];

const NODE_MAP = Object.fromEntries(NODES.map(n => [n.id, n]));

const HIERARCHY: [string, string][] = [
  ['crisis-management',   'executive-director'],
  ['competition-ops',     'executive-director'],
  ['analytics',           'executive-director'],
  ['executive-report',    'executive-director'],
  ['player-intelligence', 'executive-director'],
  ['stadium-ops',         'crisis-management'],
  ['security',            'crisis-management'],
  ['transport',           'crisis-management'],
  ['ticketing',           'crisis-management'],
  ['media-ops',           'crisis-management'],
  ['marketing',           'crisis-management'],
  ['fan-engagement',      'crisis-management'],
  ['weather-intel',       'crisis-management'],
  ['cybersecurity',       'crisis-management'],
  ['medical-ops',         'crisis-management'],
];

const HIER_SET = new Set(HIERARCHY.map(([c, p]) => [c, p].sort().join('||')));

// ── Helpers ────────────────────────────────────────────────────────────────
function agentParentId(agentId: string): string | null {
  const link = HIERARCHY.find(([child]) => child === agentId);
  return link ? link[1] : null;
}

function curvePath(from: NodeDef, to: NodeDef): string {
  const dx = to.x - from.x, dy = to.y - from.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) return '';
  const s  = (from.size / 2 + 6) / dist;
  const e  = (dist - to.size / 2 - 10) / dist;
  const sx = from.x + dx * s, sy = from.y + dy * s;
  const ex = from.x + dx * e, ey = from.y + dy * e;
  const mx = (sx + ex) / 2, my = (sy + ey) / 2 - Math.abs(dx) * 0.06;
  return `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
}

const TYPE_BADGE: Record<BandMessageType, { label: string; bg: string; color: string }> = {
  CRITICAL: { label: 'ALERTE',  bg: 'rgba(229,56,43,0.18)',  color: C.critical },
  ALERT:    { label: 'ANALYSE', bg: 'rgba(240,180,41,0.18)', color: C.alert    },
  INFO:     { label: 'INFO',    bg: 'rgba(41,121,255,0.18)', color: C.primary  },
  DECISION: { label: 'ACTION',  bg: 'rgba(168,85,247,0.18)', color: C.violet   },
};

// ── Animation state types ──────────────────────────────────────────────────
type FlowPacket = { id: string; path: string; color: string; reverse?: boolean };
type ActiveLine = { color: string; ts: number; from: string; to: string };

// ── Local Band Feed ────────────────────────────────────────────────────────
function AgentBandFeed({ agents }: { agents: ReturnType<typeof useTOCStore.getState>['agents'] }) {
  const bandMessages = useTOCStore(s => s.bandMessages);
  const [pulse, setPulse] = useState(true);
  const agentMap = useMemo(() => Object.fromEntries(agents.map(a => [a.id, a])), [agents]);
  const visible  = useMemo(() => [...bandMessages].reverse().slice(0, 14), [bandMessages]);

  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 850);
    return () => clearInterval(t);
  }, []);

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
        border: `1px solid ${C.line}`,
        flex: 2,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'border-color 160ms, box-shadow 160ms',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = `${C.primary}66`;
        e.currentTarget.style.boxShadow = `0 0 0 1px ${C.primary}22`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = C.line;
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div style={{ padding: '0 14px', height: '42px', borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: C.success, opacity: pulse ? 1 : 0.28, transition: 'opacity 140ms', display: 'inline-block', boxShadow: `0 0 7px ${C.success}88` }} />
          <span style={{ color: '#93a6c2', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700, letterSpacing: '0.2em' }}>DIFFUSION LIVE DU GROUPE</span>
        </div>
        <span style={{ padding: '2px 8px', borderRadius: '999px', border: `1px solid ${C.primary}44`, background: `${C.primary}14`, color: '#84afff', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700 }}>
          {bandMessages.length} msg
        </span>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {visible.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
            <div style={{ fontSize: '1.5rem', opacity: 0.18 }}>◈</div>
            <div style={{ color: '#91a1ba', fontFamily: 'Rajdhani, sans-serif', fontSize: '11px' }}>Aucun message Band</div>
            <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', opacity: 0.65 }}>En attente d&apos;activation TOC...</div>
          </div>
        ) : visible.map(msg => {
          const rc    = ROLE_COLOR[msg.from] ?? C.muted;
          const name  = agentMap[msg.from]?.name ?? msg.from;
          const badge = TYPE_BADGE[msg.type] ?? TYPE_BADGE.INFO;
          const Icon  = ROLE_ICON[msg.from] ?? HelpCircle;
          const ts    = new Date(msg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          return (
            <div key={msg.id} style={{ padding: '8px 14px', borderBottom: `1px solid rgba(24,38,61,0.45)` }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '9px', flexShrink: 0 }}>{ts}</span>
                  <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: `${rc}22`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={11} color={rc} strokeWidth={1.8} />
                  </div>
                  <span style={{ color: rc, fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                </div>
                <span style={{ padding: '1px 6px', borderRadius: '4px', background: badge.bg, color: badge.color, fontFamily: 'Rajdhani, sans-serif', fontSize: '8px', fontWeight: 700, letterSpacing: '0.08em', flexShrink: 0 }}>{badge.label}</span>
              </div>
              <div style={{ color: '#d4dff0', fontSize: '10px', lineHeight: '14px', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }}>
                {msg.content}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ padding: '8px 14px', borderTop: `1px solid ${C.line}`, textAlign: 'center', flexShrink: 0 }}>
        <span style={{ color: C.primary, fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', fontWeight: 600 }}>
          {bandMessages.length > 0 ? 'Ouvrir sur Band →' : 'Ouvrir la conversation Band →'}
        </span>
      </div>
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function AgentNetwork() {
  const navigate      = useNavigate();
  const agents        = useTOCStore(s => s.agents);
  const bandMessages  = useTOCStore(s => s.bandMessages);
  const tocStatus     = useTOCStore(s => s.tocStatus);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Animation state
  const [activeLines, setActiveLines] = useState<Map<string, ActiveLine>>(new Map());
  const [flowPackets, setFlowPackets] = useState<FlowPacket[]>([]);
  const [msgPackets, setMsgPackets]   = useState<FlowPacket[]>([]);
  const [nodeAnimTs, setNodeAnimTs]   = useState<Record<string, number>>({});
  const prevCount    = useRef(0);
  const timers       = useRef<ReturnType<typeof setTimeout>[]>([]);
  const flowTimer    = useRef<ReturnType<typeof setInterval> | null>(null);

  const agentMap    = useMemo(() => Object.fromEntries(agents.map(a => [a.id, a])), [agents]);
  const activeCount = agents.filter(a => a.status !== 'IDLE').length;
  const isActive    = tocStatus !== 'OFFLINE';
  const hasFlow     = isActive || activeCount > 0 || bandMessages.length > 0;

  // Continuous flux — agents actifs remontent des données, direction descend des ordres
  useEffect(() => {
    if (flowTimer.current) { clearInterval(flowTimer.current); flowTimer.current = null; }
    if (!hasFlow) { setFlowPackets([]); return; }

    const spawn = () => {
      const now = Date.now();
      const spawned: FlowPacket[] = [];

      const activeAgents = agents.filter(a => a.status !== 'IDLE');
      for (const agent of activeAgents.slice(0, 6)) {
        const parentId = agentParentId(agent.id);
        const from = NODE_MAP[agent.id];
        const to = parentId ? NODE_MAP[parentId] : null;
        if (from && to) {
          spawned.push({
            id: `up-${agent.id}-${now}-${Math.random().toString(36).slice(2, 5)}`,
            path: curvePath(from, to),
            color: effectiveColor(agent.id, agent.status),
          });
        }
      }

      if (isActive && activeAgents.length > 0) {
        const execChildren = HIERARCHY.filter(([, parent]) => parent === 'executive-director');
        const pick = execChildren[Math.floor(Math.random() * execChildren.length)];
        if (pick) {
          const [childId, parentId] = pick;
          const from = NODE_MAP[parentId], to = NODE_MAP[childId];
          if (from && to) {
            spawned.push({
              id: `dn-${childId}-${now}`,
              path: curvePath(from, to),
              color: C.primary,
            });
          }
        }
      }

      if (!spawned.length) {
        const pick = HIERARCHY[Math.floor(Math.random() * HIERARCHY.length)];
        if (pick) {
          const [childId, parentId] = pick;
          const from = NODE_MAP[childId], to = NODE_MAP[parentId];
          if (from && to) {
            spawned.push({
              id: `amb-${now}`,
              path: curvePath(from, to),
              color: ROLE_COLOR[childId] ?? C.primary,
            });
          }
        }
      }

      if (!spawned.length) return;
      setFlowPackets(prev => [...prev.slice(-28), ...spawned]);
      const ids = new Set(spawned.map(p => p.id));
      const t = setTimeout(() => setFlowPackets(prev => prev.filter(p => !ids.has(p.id))), 1600);
      timers.current.push(t);
    };

    spawn();
    flowTimer.current = setInterval(spawn, hasFlow ? 520 : 1200);
    return () => { if (flowTimer.current) clearInterval(flowTimer.current); };
  }, [hasFlow, isActive, agents, activeCount]);

  // Process new band messages → trigger animations
  useEffect(() => {
    const newMsgs = bandMessages.slice(prevCount.current);
    prevCount.current = bandMessages.length;
    if (newMsgs.length === 0) return;

    const now     = Date.now();
    const lineUpd = new Map<string, ActiveLine>();
    const newPart: FlowPacket[] = [];
    const nodeTs:  Record<string, number> = {};
    const pairSet = new Set<string>();

    for (const msg of newMsgs) {
      const toId    = msg.to === 'ALL' ? 'executive-director' : msg.to;
      const fromN   = NODE_MAP[msg.from];
      const toN     = NODE_MAP[toId];
      if (!fromN || !toN || msg.from === toId) continue;

      const color   = ROLE_COLOR[msg.from] ?? C.primary;
      const key     = [msg.from, toId].sort().join('||');
      lineUpd.set(key, { color, ts: now, from: msg.from, to: toId });
      newPart.push({ id: `${msg.id}-${now}`, path: curvePath(fromN, toN), color });
      nodeTs[msg.from] = now;
      nodeTs[toId]     = now;
      pairSet.add(key);
    }

    if (lineUpd.size) {
      setActiveLines(prev => new Map([...Array.from(prev.entries()), ...Array.from(lineUpd.entries())]));

      const frozenPairs = Array.from(pairSet);
      const t1 = setTimeout(() => {
        setActiveLines(prev => {
          const next = new Map(prev);
          for (const k of frozenPairs) {
            const v = next.get(k);
            if (v && Date.now() - v.ts > 4500) next.delete(k);
          }
          return next;
        });
      }, 4600);
      timers.current.push(t1);
    }

    if (newPart.length) {
      setMsgPackets(prev => [...prev, ...newPart]);
      const ids = new Set(newPart.map(p => p.id));
      const t2  = setTimeout(() => setMsgPackets(prev => prev.filter(p => !ids.has(p.id))), 1400);
      timers.current.push(t2);
    }

    if (Object.keys(nodeTs).length) {
      setNodeAnimTs(prev => ({ ...prev, ...nodeTs }));
      const t3 = setTimeout(() => {
        setNodeAnimTs(prev => {
          const next = { ...prev };
          for (const id of Object.keys(nodeTs)) delete next[id];
          return next;
        });
      }, 700);
      timers.current.push(t3);
    }
  }, [bandMessages]);

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  // Build band-pair lookup for line state
  const bandPairMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const msg of bandMessages) {
      const toId = msg.to === 'ALL' ? 'executive-director' : msg.to;
      if (!NODE_MAP[msg.from] || !NODE_MAP[toId] || msg.from === toId) continue;
      const key = [msg.from, toId].sort().join('||');
      if (msg.timestamp > (map.get(key) ?? 0)) map.set(key, msg.timestamp);
    }
    return map;
  }, [bandMessages]);

  const totalConns = bandPairMap.size;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)', overflow: 'hidden', background: C.bg }}>

      {/* ── Stats bar ──────────────────────────────────────────────────── */}
      <div style={{ height: '40px', background: C.card, borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
          <span style={{ color: C.muted }}>RÉSEAU D&apos;AGENTS ·</span>
          <span style={{ color: C.text, fontWeight: 700 }}>{activeCount}/16 ACTIFS</span>
          <span style={{ color: C.muted }}> · </span>
          <motion.span
            key={totalConns}
            initial={{ scale: 1.2 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.3 }}
            style={{ color: hasFlow ? C.success : C.primary, fontWeight: 700, display: 'inline-block' }}
          >
            {hasFlow ? `${bandMessages.length} FLUX BAND · ${totalConns} LIENS` : `${totalConns} CONNEXIONS BAND ACTIVES`}
          </motion.span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ color: C.muted, fontSize: '9px', fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.1em' }}>
            ↑ remontées · ↓ ordres
          </span>
          {([['Actif', C.success], ['Alerte', C.alert], ['Critique', C.critical], ['Inactif', C.muted]] as [string, string][]).map(([lbl, col]) => (
            <span key={lbl} style={{ color: C.muted, fontSize: '10px', fontFamily: 'Rajdhani, sans-serif', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: col, fontSize: '8px' }}>●</span>{lbl}
            </span>
          ))}
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flex: 1, gap: '10px', padding: '10px', minHeight: 0, overflow: 'hidden' }}>

        {/* Network area: flex-col so empty state stays BELOW nodes */}
        <div style={{ flex: 1, background: C.card, borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>

          {/* Graph — fills all available space */}
          <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>

            {/* Grid subtile — pas de halo bleu */}
            <div style={{ position: 'absolute', inset: 0, backgroundImage: `linear-gradient(${C.primary}05 1px,transparent 1px),linear-gradient(90deg,${C.primary}05 1px,transparent 1px)`, backgroundSize: '44px 44px', pointerEvents: 'none' }} />

            {/* Niveaux organisationnels */}
            {[
              { y: '9%', label: 'DIRECTION EXÉCUTIVE' },
              { y: '34%', label: 'COORDINATION & ANALYSE' },
              { y: '60%', label: 'OPÉRATIONS TERRAIN' },
              { y: '84%', label: 'SUPPORT & ENGAGEMENT' },
            ].map(tier => (
              <div key={tier.label} style={{
                position: 'absolute', left: '12px', top: tier.y,
                color: `${C.muted}88`, fontFamily: 'Rajdhani, sans-serif',
                fontSize: '9px', fontWeight: 700, letterSpacing: '0.18em',
                pointerEvents: 'none', zIndex: 1,
              }}>{tier.label}</div>
            ))}

            {/* CSS for pulse ring */}
            <style>{`
              @keyframes an-crit { 0%{transform:scale(1);opacity:.55} 100%{transform:scale(2.4);opacity:0} }
              @keyframes flow-dash { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -32; } }
            `}</style>

            {/* ── SVG connections ──────────────────────────────────────── */}
            <svg
              viewBox={`0 0 ${VW} ${VH}`}
              width="100%" height="100%"
              preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 2 }}
            >
              <defs>
                <filter id="glow-svg">
                  <feGaussianBlur stdDeviation="2.5" result="b" />
                  <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
                {/* Arrowhead markers per color */}
                {[C.primary, C.critical, C.alert, C.success, C.violet].map(col => (
                  <marker key={col} id={`arr-${col.slice(1)}`}
                    markerWidth="7" markerHeight="5" refX="6" refY="2.5" orient="auto"
                  >
                    <polygon points="0,0 7,2.5 0,5" fill={col} fillOpacity="0.65" />
                  </marker>
                ))}
              </defs>

              {/* Hierarchy base lines */}
              {HIERARCHY.map(([childId, parentId]) => {
                const child  = NODE_MAP[childId];
                const parent = NODE_MAP[parentId];
                if (!child || !parent) return null;

                const pairKey    = [childId, parentId].sort().join('||');
                const activeLine = activeLines.get(pairKey);
                const hasComm    = bandPairMap.has(pairKey);
                const childAgent = agentMap[childId];
                const parentAgent = agentMap[parentId];
                const childLive  = childAgent?.status !== 'IDLE';
                const parentLive = parentAgent?.status !== 'IDLE';
                const isAnimated = !!activeLine;
                const isFlowing  = hasFlow && (childLive || parentLive || hasComm || isActive);
                const roleCol    = ROLE_COLOR[childId] ?? C.primary;
                const closestMk  = [C.primary, C.critical, C.alert, C.success, C.violet]
                  .includes(roleCol) ? roleCol : C.primary;
                const d          = curvePath(child, parent);
                const sw         = isAnimated ? 2.8 : isFlowing ? 1.8 : 1;
                const op         = isAnimated ? 0.95 : isFlowing ? 0.42 : 0.16;
                const col        = isAnimated || hasComm ? (activeLine?.color ?? roleCol) : isFlowing ? roleCol : C.primary;

                return (
                  <g key={`h-${childId}`}>
                    <path d={d} fill="none" stroke={col}
                      strokeWidth={sw} strokeOpacity={op}
                      filter={isAnimated ? 'url(#glow-svg)' : undefined}
                      markerEnd={hasComm || isAnimated ? `url(#arr-${closestMk.slice(1)})` : undefined}
                      style={{ transition: 'stroke-opacity 0.6s, stroke-width 0.3s' }}
                    />
                    {isFlowing && (
                      <path d={d} fill="none" stroke={col}
                        strokeWidth={1.2} strokeOpacity={isAnimated ? 0.55 : 0.32}
                        strokeDasharray="8 12"
                        style={{ animation: `flow-dash ${0.9 + (childId.length % 4) * 0.15}s linear infinite` }}
                      />
                    )}
                    {isFlowing && childLive && (
                      <path d={d} fill="none" stroke={col}
                        strokeWidth={0.6} strokeOpacity={0.2}
                        strokeDasharray="2 18"
                        style={{ animation: `flow-dash ${1.4}s linear infinite reverse` }}
                      />
                    )}
                  </g>
                );
              })}

              {/* Extra band pairs not in hierarchy */}
              {Array.from(bandPairMap.entries()).map(([key]) => {
                if (HIER_SET.has(key)) return null;
                const [idA, idB] = key.split('||');
                const nA = NODE_MAP[idA], nB = NODE_MAP[idB];
                if (!nA || !nB) return null;
                const col    = ROLE_COLOR[idA] ?? C.primary;
                const isAnim = activeLines.has(key);
                const d      = curvePath(nA, nB);
                return (
                  <g key={`e-${key}`}>
                    <path d={d} fill="none" stroke={col}
                      strokeWidth={isAnim ? 2 : 1}
                      strokeOpacity={isAnim ? 0.75 : 0.22}
                      filter={isAnim ? 'url(#glow-svg)' : undefined}
                    />
                    {isActive && !isAnim && (
                      <path d={d} fill="none" stroke={col}
                        strokeWidth={1} strokeOpacity={0.28}
                        strokeDasharray="8 12"
                        style={{ animation: 'flow-dash 1.1s linear infinite' }}
                      />
                    )}
                  </g>
                );
              })}

              {/* Flux continu — activité agents */}
              {flowPackets.map(p => (
                <g key={p.id}>
                  <circle r={3.5} fill={p.color} filter="url(#glow-svg)" opacity={0.75}>
                    <animateMotion dur="1.35s" repeatCount="1" fill="freeze" path={p.path} />
                  </circle>
                </g>
              ))}

              {/* Paquets Band — messages réels entre agents */}
              {msgPackets.map(p => (
                <g key={p.id}>
                  <circle r={6} fill={p.color} filter="url(#glow-svg)" opacity={0.95}>
                    <animateMotion dur="0.85s" repeatCount="1" fill="freeze" path={p.path} />
                  </circle>
                  <circle r={2} fill="#fff" opacity={0.9}>
                    <animateMotion dur="0.85s" repeatCount="1" fill="freeze" path={p.path} />
                  </circle>
                </g>
              ))}
            </svg>

            {/* ── HTML Nodes ────────────────────────────────────────────── */}
            {NODES.map(node => {
              const agent      = agentMap[node.id];
              const status     = agent?.status ?? 'IDLE';
              const color      = effectiveColor(node.id, status);
              const isNodeActive  = status !== 'IDLE';
              const isCritical    = status === 'CRITICAL';
              const isHov         = hoveredId === node.id;
              const isPulsed      = !!nodeAnimTs[node.id];
              const Icon          = ROLE_ICON[node.id] ?? HelpCircle;
              const enName        = agent?.name ?? EN_NAME[node.id] ?? node.id;
              const frName        = (AGENT_LABEL[node.id] ?? []).join(' ');
              const msgs          = agent?.messagesCount ?? 0;
              const iconSz        = Math.round(node.size * 0.37);
              const borderColor   = isNodeActive
                ? color
                : `rgba(127,144,171,0.22)`;
              const baseGlow      = isNodeActive
                ? `0 0 ${node.size * 0.22}px ${color}55, 0 0 ${node.size * 0.1}px ${color}33`
                : 'none';

              return (
                <div
                  key={node.id}
                  onClick={() => navigate(node.id === 'player-intelligence' ? '/players' : `/agents/${node.id}`)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{
                    position: 'absolute',
                    left: `${(node.x / VW) * 100}%`,
                    top:  `${(node.y / VH) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    cursor: 'pointer', userSelect: 'none', zIndex: isHov ? 10 : 3,
                  }}
                >
                  {/* Node with Framer pulse */}
                  <motion.div
                    key={`${node.id}-${nodeAnimTs[node.id] ?? 0}`}
                    initial={{ scale: 1 }}
                    animate={isPulsed ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                    transition={{ duration: 0.4, ease: 'easeInOut' }}
                    style={{ position: 'relative' }}
                  >
                    {/* Critical pulse ring */}
                    {isCritical && (
                      <div style={{
                        position: 'absolute', inset: -10, borderRadius: '50%',
                        border: `2px solid ${color}`,
                        animation: 'an-crit 1.5s infinite',
                        transformOrigin: 'center',
                        pointerEvents: 'none',
                      }} />
                    )}

                    {/* Active glow ring (permanent when scenario active + node active) */}
                    {isNodeActive && isActive && (
                      <motion.div
                        animate={{ opacity: [0.35, 0.65, 0.35] }}
                        transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                        style={{
                          position: 'absolute', inset: -6, borderRadius: '50%',
                          border: `1px solid ${color}`,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Circle */}
                    <motion.div
                      animate={
                        isHov
                          ? { scale: 1.1, boxShadow: `0 0 ${node.size * 0.4}px ${color}88` }
                          : { scale: 1, boxShadow: baseGlow }
                      }
                      transition={{ duration: 0.15 }}
                      style={{
                        width: node.size, height: node.size, borderRadius: '50%',
                        background: C.surface,
                        border: `2.5px solid ${borderColor}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                    >
                      <Icon size={iconSz} color={color} strokeWidth={1.7} />
                    </motion.div>

                    {/* Message badge */}
                    {msgs > 0 && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        style={{
                          position: 'absolute', top: -5, right: -5,
                          minWidth: '20px', height: '20px', borderRadius: '10px', padding: '0 4px',
                          background: color, border: '2px solid #0a1628',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: '#fff', fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '10px',
                        }}
                      >
                        {msgs > 99 ? '99+' : msgs}
                      </motion.div>
                    )}
                  </motion.div>

                  {/* Label */}
                  <div style={{ marginTop: '7px', textAlign: 'center', width: '115px', pointerEvents: 'none' }}>
                    <div style={{ color: isNodeActive ? C.text : '#8898b2', fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '11px', lineHeight: '14px' }}>
                      {enName}
                    </div>
                    <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '9px', lineHeight: '12px', marginTop: '2px' }}>
                      {frName}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Empty state — BELOW the node grid, never overlapping */}
          <AnimatePresence>
            {bandMessages.length === 0 && !hasFlow && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.3 }}
                style={{ textAlign: 'center', padding: '14px 20px', flexShrink: 0, zIndex: 5, borderTop: `1px solid ${C.line}` }}
              >
                <div style={{ color: C.muted, fontFamily: 'Rajdhani, sans-serif', fontSize: '11px', fontStyle: 'italic', opacity: 0.8 }}>
                  L&apos;activité du réseau se met à jour en temps réel via Band
                </div>
                <button
                  onClick={() => navigate('/mission')}
                  style={{
                    marginTop: '10px', padding: '6px 20px', borderRadius: '999px',
                    border: `1px solid ${C.primary}55`, background: `${C.primary}14`,
                    color: '#84afff', fontFamily: 'Rajdhani, sans-serif',
                    fontWeight: 700, fontSize: '11px', cursor: 'pointer',
                    letterSpacing: '0.1em', display: 'inline-flex', alignItems: 'center', gap: '6px',
                  }}
                >
                  <Plus size={12} color="#84afff" /> NOUVELLE MISSION
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right column */}
        <div style={{ width: '340px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 0 }}>
          <AgentBandFeed agents={agents} />
          <IncidentsPanel />
        </div>
      </div>
    </div>
  );
}
