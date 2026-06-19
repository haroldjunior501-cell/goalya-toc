import { useParams, useNavigate } from 'react-router-dom';
import { useTOCStore } from '../store/tocStore';
import PlayerIntelligencePanel from '../components/PlayerIntelligencePanel';
import AgentDashboardPanel from '../components/AgentDashboardPanel';

const C = { muted: '#8899aa', primary: '#2979ff' };

export default function AgentProfile() {
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const agents = useTOCStore(s => s.agents);

  const agent = agents.find(a => a.id === agentId);

  if (!agent) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: C.muted, fontFamily: 'Rajdhani, sans-serif' }}>
        Agent introuvable: {agentId}
        <br />
        <button onClick={() => navigate('/agents')} style={{ marginTop: '1rem', color: C.primary, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'Rajdhani, sans-serif' }}>
          ← RETOUR RÉSEAU
        </button>
      </div>
    );
  }

  if (agentId === 'player-intelligence') {
    return (
      <PlayerIntelligencePanel
        showBack
        backTo="/agents"
        backLabel="Retour au réseau d'agents"
      />
    );
  }

  return (
    <AgentDashboardPanel
      agent={agent}
      showBack
      backTo="/agents"
      backLabel="Retour au réseau d'agents"
    />
  );
}
