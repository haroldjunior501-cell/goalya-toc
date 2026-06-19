import type { Incident, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runMediaOps(incident: Incident): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('media-ops', 'ACTIVE', 'Drafting official fan advisory in 3 languages', 'Press communication initiated');

  const userMessage = `INCIDENT: ${incident.type} — Level ${incident.level} at ${incident.location}.
You are the FIFA Media Operations Agent. Draft an official fan advisory for the following situation:
- A severe thunderstorm is expected within 45 minutes at AT&T Stadium Dallas
- The FIFA World Cup Final (France vs Argentina) will proceed as planned
- Stadium management has activated shelter protocols — shelter zones on Concourse Levels 1 and 2
- Fans in outdoor areas are advised to move to covered sections immediately
- Gates E and F have been opened for faster access to shelter zones

Draft the advisory in English, French, and Spanish. Keep each version under 3 sentences. Professional, calm, reassuring tone.`;

  const content = await callAgent('media-ops', userMessage);

  store.updateAgentStatus(
    'media-ops',
    'ACTIVE',
    content,
    'Fan advisory drafted in EN/FR/ES — ready for broadcast'
  );

  store.updateIncidentAction(incident.id, 'action-004', 'IN_PROGRESS');

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'media-ops',
    'crisis-management',
    content,
    'INFO'
  );

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: 'INFO',
  };
}
