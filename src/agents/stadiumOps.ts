import type { Incident, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

interface StadiumStatus {
  capacity: number;
  occupancy: number;
  gatesOpen: string[];
  gatesClosed: string[];
  shelterZones: string[];
}

function getATTStadiumStatus(): StadiumStatus {
  return {
    capacity: 80000,
    occupancy: 78400,
    gatesOpen: ['A', 'B', 'C', 'D'],
    gatesClosed: ['E', 'F'],
    shelterZones: ['Concourse Level 1', 'Concourse Level 2', 'Club Level', 'Suite Level'],
  };
}

export async function runStadiumOps(incident: Incident): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('stadium-ops', 'ALERT', 'Assessing stadium infrastructure for weather impact', 'Storm impact assessment started');

  const stadium = getATTStadiumStatus();
  const occupancyPct = Math.round((stadium.occupancy / stadium.capacity) * 100);

  const userMessage = `INCIDENT: ${incident.type} — Level ${incident.level} at ${incident.location}.
AT&T Stadium Dallas status:
- Capacity: ${stadium.capacity.toLocaleString()} | Current occupancy: ${stadium.occupancy.toLocaleString()} (${occupancyPct}%)
- Gates currently open: ${stadium.gatesOpen.join(', ')}
- Gates currently closed: ${stadium.gatesClosed.join(', ')}
- Available shelter zones: ${stadium.shelterZones.join(', ')}
Crisis order: Open gates E and F immediately to improve fan flow before storm arrives.
Provide your assessment and confirm actions taken.`;

  const content = await callAgent('stadium-ops', userMessage);

  store.updateAgentStatus(
    'stadium-ops',
    'ALERT',
    content,
    'Gates E/F opening — shelter zones activated'
  );

  store.updateIncidentAction(incident.id, 'action-001', 'IN_PROGRESS');

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'stadium-ops',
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
