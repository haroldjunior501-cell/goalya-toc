import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTOCStore } from '../../store/tocStore';
import { AGENT_META } from '../../constants/agentMeta';
import { effectiveAgentColor, getAgentIcon, AGENT_THEME } from '../../constants/agentVisuals';
import type { Agent } from '../../types';

const C = {
  card: '#0d1728',
  line: '#18263d',
  success: '#00e676',
  alert: '#f0b429',
  critical: '#e5382b',
  text: '#edf3ff',
  muted: '#7f90ab',
  surface: '#162035',
};

function statusTheme(agent: Agent) {
  if (agent.status === 'CRITICAL') return { color: C.critical, badge: 'CRITIQUE', badgeColor: '#ff8d80' };
  if (agent.status === 'ALERT')    return { color: C.alert,    badge: 'ATTENTION', badgeColor: '#f6c96b' };
  if (agent.status === 'ACTIVE' || agent.status === 'DONE')
                                   return { color: C.success,  badge: 'ACTIF',     badgeColor: '#6ef2a3' };
  return { color: '#637590', badge: 'INACTIF', badgeColor: '#637590' };
}

function AgentRow({ agent }: { agent: Agent }) {
  const navigate = useNavigate();
  const [hover, setHover] = useState(false);
  const meta = AGENT_META[agent.id] ?? { name: agent.name.toUpperCase(), desc: agent.role };
  const theme = statusTheme(agent);
  const isActive = agent.status !== 'IDLE';
  const roleColor = effectiveAgentColor(agent.id, agent.status);
  const Icon = getAgentIcon(agent.id);

  return (
    <button
      onClick={() => navigate(agent.id === 'player-intelligence' ? '/players' : `/agents/${agent.id}`)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: '100%', border: 'none',
        borderLeft: `2px solid ${isActive ? theme.color : 'transparent'}`,
        background: hover ? 'rgba(22,32,53,0.5)' : 'transparent',
        display: 'flex', alignItems: 'center', gap: '10px',
        textAlign: 'left', cursor: 'pointer', padding: '9px 14px',
      }}
    >
      <div style={{
        width: '28px', height: '28px', borderRadius: '50%',
        background: C.surface, flexShrink: 0,
        border: `2px solid ${isActive ? roleColor : 'rgba(127,144,171,0.22)'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: isActive ? `0 0 10px ${roleColor}44` : 'none',
      }}>
        <Icon size={14} color={isActive ? roleColor : effectiveAgentColor(agent.id)} strokeWidth={1.7} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          color: isActive ? C.text : '#9aa9c0',
          fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '11px',
          letterSpacing: '0.04em',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {meta.name}
        </div>
        <div style={{
          color: C.muted, fontFamily: 'Inter, sans-serif', fontSize: '9px',
          marginTop: '1px',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {meta.desc}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        <span style={{
          borderRadius: '999px', padding: '2px 7px',
          background: `${theme.color}1a`, color: theme.badgeColor,
          fontFamily: 'Rajdhani, sans-serif', fontWeight: 700,
          fontSize: '9px', letterSpacing: '0.1em', whiteSpace: 'nowrap',
        }}>
          {theme.badge}
        </span>
        {agent.status === 'CRITICAL' && agent.messagesCount > 0 && (
          <span style={{
            minWidth: '16px', height: '16px', padding: '0 3px', borderRadius: '50%',
            background: C.critical, color: '#fff',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '9px',
          }}>
            {agent.messagesCount}
          </span>
        )}
      </div>
    </button>
  );
}

export default function AgentsPanel() {
  const navigate = useNavigate();
  const agents = useTOCStore(s => s.agents);

  return (
    <aside style={{
      width: '260px', flexShrink: 0,
      background: C.card, borderRadius: '8px',
      border: `1px solid ${C.line}`,
      display: 'flex', flexDirection: 'column', minHeight: 0,
    }}>
      <div style={{
        padding: '10px 14px 8px', borderBottom: `1px solid ${C.line}`,
        color: '#92a4bf', fontFamily: 'Rajdhani, sans-serif',
        fontSize: '9px', fontWeight: 700, letterSpacing: '0.24em', flexShrink: 0,
      }}>
        AGENTS OPÉRATIONNELS
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }}>
        {agents.map(a => <AgentRow key={a.id} agent={a} />)}
      </div>

      <div style={{ padding: '10px 14px 12px', borderTop: `1px solid ${C.line}`, flexShrink: 0 }}>
        <button
          onClick={() => navigate('/mission')}
          style={{
            width: '100%', height: '40px', borderRadius: '8px',
            border: `1px solid ${AGENT_THEME.primary}66`,
            background: `linear-gradient(180deg, ${AGENT_THEME.primary} 0%, #2d6fe1 100%)`,
            color: '#fff', fontFamily: 'Rajdhani, sans-serif',
            fontWeight: 700, fontSize: '12px', letterSpacing: '0.14em', cursor: 'pointer',
          }}
        >
          + NOUVELLE MISSION
        </button>
      </div>
    </aside>
  );
}
