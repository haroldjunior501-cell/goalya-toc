import type { Incident, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

interface SecurityStatus {
  currentRiskLevel: number;
  crowdDensityHotspots: string[];
  activePersonnel: number;
  deployedUnits: string[];
  knownIncidents: string[];
}

function getSecurityStatus(): SecurityStatus {
  return {
    currentRiskLevel: 2,
    crowdDensityHotspots: ['Gate E corridor', 'Gate F corridor', 'North parking lot bridge'],
    activePersonnel: 450,
    deployedUnits: ['Crowd Control Unit A', 'Crowd Control Unit B', 'K9 Unit 3', 'Mounted Unit 1'],
    knownIncidents: ['Minor congestion Gate C (resolved)', '2 fan altercations — contained'],
  };
}

export async function runSecurity(incident: Incident): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('security', 'ALERT', 'Evaluating congestion risk for weather scenario', 'Security risk assessment started');

  const sec = getSecurityStatus();

  const userMessage = `INCIDENT: ${incident.type} — Level ${incident.level} at ${incident.location}.
Current security status at AT&T Stadium:
- Risk level: ${sec.currentRiskLevel}/5
- Crowd density hotspots: ${sec.crowdDensityHotspots.join(', ')}
- Active personnel: ${sec.activePersonnel} officers deployed
- Units on site: ${sec.deployedUnits.join(', ')}
- Current incidents: ${sec.knownIncidents.join(' | ')}
Crisis order: Gates E and F are opening — reinforce those corridors NOW to prevent congestion.
An 85,000-fan capacity storm evacuation protocol may be needed within 45 minutes.
Provide risk assessment and immediate security actions.`;

  const content = await callAgent('security', userMessage);

  store.updateAgentStatus(
    'security',
    'ALERT',
    content,
    'Risk level elevated to 3 — units redeployed to Gates E/F'
  );

  store.updateIncidentAction(incident.id, 'action-002', 'IN_PROGRESS');

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'security',
    'crisis-management',
    content,
    'ALERT'
  );

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: 'ALERT',
  };
}
