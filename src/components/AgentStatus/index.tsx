import React from 'react';
import type { Agent, AgentStatus } from '../../types';

const C = {
  bg: '#0a1628', card: '#0e1a2e', surface: '#162035',
  primary: '#2979ff', alert: '#ff6b35', critical: '#e5382b',
  success: '#00e676', gold: '#f0b429', text: '#e8f0fe', muted: '#8899aa',
};

const STATUS_META: Record<AgentStatus, { color: string; label: string; pulse: boolean }> = {
  IDLE:     { color: C.muted,     label: 'IDLE',     pulse: false },
  ACTIVE:   { color: C.primary,   label: 'ACTIVE',   pulse: false },
  ALERT:    { color: C.alert,     label: 'ALERT',    pulse: true  },
  CRITICAL: { color: C.critical,  label: 'CRITICAL', pulse: true  },
  DONE:     { color: C.success,   label: 'DONE',     pulse: false },
};

const AGENT_ICONS: Record<string, string> = {
  'executive-director':  '★',
  'competition-ops':     '⚽',
  'stadium-ops':         '🏟',
  'security':            '🛡',
  'transport':           '🚌',
  'ticketing':           '🎫',
  'media-ops':           '📡',
  'marketing':           '📢',
  'fan-engagement':      '📱',
  'weather-intel':       '⛈',
  'cybersecurity':       '🔒',
  'medical-ops':         '⚕',
  'crisis-management':   '⚠',
  'executive-report':    '📄',
};

interface Props {
  agent: Agent;
  compact?: boolean;
  showMessage?: boolean;
}

export default function AgentStatus({ agent, compact = false, showMessage = false }: Props) {
  const meta = STATUS_META[agent.status];
  const icon = AGENT_ICONS[agent.id] ?? '●';

  if (compact) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 10px',
        background: agent.status !== 'IDLE' ? `${meta.color}08` : 'transparent',
        border: `1px solid ${agent.status !== 'IDLE' ? meta.color + '30' : C.surface}`,
        borderRadius: '4px', transition: 'all 0.2s',
        position: 'relative', overflow: 'hidden',
      }}>
        {meta.pulse && (
          <span style={{
            position: 'absolute', left: 0, top: 0, bottom: 0, width: '2px',
            background: meta.color,
            animation: 'agent-pulse-bar 1.2s infinite',
          }} />
        )}

        {/* Status dot */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <span style={{
            display: 'block', width: '7px', height: '7px', borderRadius: '50%',
            background: meta.color,
            boxShadow: agent.status !== 'IDLE' ? `0 0 6px ${meta.color}80` : 'none',
            animation: meta.pulse ? 'agent-dot-pulse 1.2s infinite' : 'none',
          }} />
          {meta.pulse && (
            <span style={{
              position: 'absolute', top: '50%', left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '7px', height: '7px', borderRadius: '50%',
              border: `1px solid ${meta.color}`,
              animation: 'agent-ring 1.2s infinite',
              pointerEvents: 'none',
            }} />
          )}
        </div>

        {/* Icon + Name */}
        <span style={{ fontSize: '0.75rem', flexShrink: 0 }}>{icon}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            color: agent.status !== 'IDLE' ? C.text : C.muted,
            fontFamily: 'Rajdhani, sans-serif', fontSize: '0.72rem',
            fontWeight: 600, letterSpacing: '0.04em',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {agent.name.toUpperCase()}
          </div>
          {showMessage && agent.lastMessage && (
            <div style={{
              color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.6rem',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              marginTop: '1px',
            }}>
              {agent.lastMessage}
            </div>
          )}
        </div>

        {/* Status badge */}
        <span style={{
          color: meta.color, fontFamily: 'Rajdhani, sans-serif',
          fontSize: '0.55rem', fontWeight: 700, letterSpacing: '0.1em',
          flexShrink: 0,
        }}>
          {meta.label}
        </span>

        {agent.messagesCount > 0 && (
          <span style={{
            background: `${meta.color}20`, color: meta.color,
            fontFamily: 'JetBrains Mono, monospace', fontSize: '0.55rem',
            padding: '1px 5px', borderRadius: '2px', flexShrink: 0,
          }}>
            {agent.messagesCount}
          </span>
        )}

        <style>{`
          @keyframes agent-dot-pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
          @keyframes agent-ring { 0%{transform:translate(-50%,-50%) scale(1);opacity:.6} 100%{transform:translate(-50%,-50%) scale(2.5);opacity:0} }
          @keyframes agent-pulse-bar { 0%,100%{opacity:1} 50%{opacity:0.2} }
        `}</style>
      </div>
    );
  }

  // Full card variant
  return (
    <div style={{
      background: agent.status !== 'IDLE' ? `${meta.color}06` : C.card,
      border: `1px solid ${agent.status !== 'IDLE' ? meta.color + '25' : C.surface}`,
      borderRadius: '6px', padding: '1rem',
      transition: 'all 0.25s',
      boxShadow: (agent.status === 'ALERT' || agent.status === 'CRITICAL') ? `0 0 16px ${meta.color}15` : 'none',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: showMessage ? '0.5rem' : 0 }}>
        <span style={{ fontSize: '1.25rem' }}>{icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            color: C.text, fontFamily: 'Rajdhani, sans-serif',
            fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.06em',
          }}>
            {agent.name.toUpperCase()}
          </div>
          <div style={{ color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.65rem', marginTop: '1px' }}>
            {agent.role}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', justifyContent: 'flex-end' }}>
            <span style={{
              display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%',
              background: meta.color,
              animation: meta.pulse ? 'agent-dot-pulse 1.2s infinite' : 'none',
            }} />
            <span style={{
              color: meta.color, fontFamily: 'Rajdhani, sans-serif',
              fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.1em',
            }}>
              {meta.label}
            </span>
          </div>
          {agent.messagesCount > 0 && (
            <div style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.6rem', marginTop: '2px' }}>
              {agent.messagesCount} msg
            </div>
          )}
        </div>
      </div>

      {showMessage && agent.lastMessage && (
        <div style={{
          borderTop: `1px solid ${C.surface}`, paddingTop: '0.5rem',
          color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '0.68rem',
          lineHeight: 1.4,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
          {agent.lastMessage}
        </div>
      )}

      <style>{`
        @keyframes agent-dot-pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
      `}</style>
    </div>
  );
}
