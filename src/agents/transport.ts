import type { Incident, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

interface TransportStatus {
  shuttlesActive: number;
  shuttlesDelayed: string[];
  northSectorEta: number;
  alternateRoutes: string[];
  teamBusStatus: string;
}

function getDallasTransportStatus(): TransportStatus {
  return {
    shuttlesActive: 24,
    shuttlesDelayed: ['Shuttle N-07 (North Lot)', 'Shuttle N-12 (Irving P&R)', 'Shuttle N-19 (Downtown Dallas)'],
    northSectorEta: 18,
    alternateRoutes: ['Route S-4 via I-30 East', 'Route S-6 via Loop 12', 'DART Red Line extension'],
    teamBusStatus: 'France team bus confirmed — secured underground arrival bay B2. Argentina team bus en route, ETA 62min.',
  };
}

export async function runTransport(incident: Incident): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('transport', 'ALERT', 'Assessing shuttle network impact for storm scenario', 'Transport rerouting initiated');

  const t = getDallasTransportStatus();

  const userMessage = `INCIDENT: ${incident.type} — Level ${incident.level} at ${incident.location}.
Current Dallas transport status:
- ${t.shuttlesActive} shuttles active in WC2026 network
- Delayed shuttles (North sector): ${t.shuttlesDelayed.join(' | ')}
- North sector delay estimate: +${t.northSectorEta} minutes
- Alternate routes available: ${t.alternateRoutes.join(', ')}
- ${t.teamBusStatus}
Crisis order: Redirect the 3 North sector shuttles immediately before storm hits. Provide updated ETAs and alternate routing plan for 85,000 fans.`;

  const content = await callAgent('transport', userMessage);

  store.updateAgentStatus(
    'transport',
    'ALERT',
    content,
    `3 North shuttles rerouted — +${t.northSectorEta}min delay, alternate routes activated`
  );

  store.updateIncidentAction(incident.id, 'action-003', 'IN_PROGRESS');

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'transport',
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
