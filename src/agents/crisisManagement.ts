import type { BandMessage, Incident } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, createRoom, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

const INCIDENT_COUNTER = { current: 1 };

export async function runCrisisManagement(
  trigger: BandMessage,
  incidentType: 'WEATHER' | 'SECURITY' = 'WEATHER'
): Promise<Incident | null> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('crisis-management', 'CRITICAL', 'CRITICAL alert received — activating crisis protocol', 'Crisis protocol activated');

  const activeMatch = store.activeMatch;
  const location = activeMatch ? `${activeMatch.stadium}, ${activeMatch.city}` : 'AT&T Stadium, Dallas';
  const matchLabel = activeMatch
    ? `${activeMatch.homeTeam} vs ${activeMatch.awayTeam} — ${activeMatch.stage}`
    : 'WC2026 Match';

  const incidentId = `${incidentType.toLowerCase()}-${String(INCIDENT_COUNTER.current++).padStart(3, '0')}`;
  const incidentRoom = BAND_ROOMS.incidentRoom(incidentId);
  await createRoom(incidentRoom);

  const alertSource = trigger.from === 'security' ? 'Security Agent' : 'Weather Intelligence Agent';
  const userMessage = `INCOMING ALERT from ${alertSource}:
"${trigger.content}"

You are the Crisis Management Agent. Analyze this ${incidentType === 'SECURITY' ? 'security threat' : 'weather threat'} for a FIFA World Cup match.
Create a structured 4-step contingency plan. Assign each step to one of these agents:
stadium-ops, security, transport, media-ops.
Be specific and actionable.`;

  const content = await callAgent('crisis-management', userMessage);

  store.updateAgentStatus(
    'crisis-management',
    'CRITICAL',
    content,
    `Incident ${incidentId} created — room ${incidentRoom} active`
  );

  const agentsInvolved = [
    'executive-director', 'crisis-management', 'executive-report', 'analytics',
    'weather-intel', 'security', 'stadium-ops', 'transport', 'media-ops',
    'competition-ops', 'player-intelligence', 'cybersecurity', 'medical-ops',
    'ticketing', 'marketing', 'fan-engagement',
  ];

  const actions = incidentType === 'SECURITY'
    ? [
        { id: 'action-001', description: 'Lock VIP zones and restrict North-7 perimeter access', assignedTo: 'stadium-ops', status: 'PENDING' as const },
        { id: 'action-002', description: 'Deploy additional security units at Gate E — crowd control level 4', assignedTo: 'security', status: 'PENDING' as const },
        { id: 'action-003', description: 'Activate evacuation Route-7 — redirect all shuttles from North sector', assignedTo: 'transport', status: 'PENDING' as const },
        { id: 'action-004', description: 'Issue security advisory to 85,000 fans — shelter and perimeter instructions', assignedTo: 'media-ops', status: 'PENDING' as const },
      ]
    : [
        { id: 'action-001', description: 'Open additional stadium gates E and F for faster fan flow', assignedTo: 'stadium-ops', status: 'PENDING' as const },
        { id: 'action-002', description: 'Redirect 3 shuttle buses from North sector, increase security at congestion points', assignedTo: 'security', status: 'PENDING' as const },
        { id: 'action-003', description: 'Reroute transport shuttles away from storm path — activate alternate routes', assignedTo: 'transport', status: 'PENDING' as const },
        { id: 'action-004', description: 'Issue official fan communication in EN/FR/ES — storm advisory, shelter locations', assignedTo: 'media-ops', status: 'PENDING' as const },
      ];

  const incidentId_ = store.createIncident({
    type: incidentType,
    level: 3,
    location,
    match: matchLabel,
    status: 'ACTIVE',
    agentsInvolved,
    actions,
  });

  await sendMessage(incidentRoom, 'crisis-management', 'ALL', content, 'CRITICAL');

  const briefing = `INCIDENT ${incidentId.toUpperCase()} ACTIVATED. Contingency plan issued. All assigned agents must respond immediately.`;

  await Promise.all([
    sendMessage(BAND_ROOMS.GLOBAL, 'crisis-management', 'stadium-ops',
      `[CRISIS BRIEF] ${briefing} Your task: Open gates E/F immediately, assess tribune capacity for storm shelter.`, 'CRITICAL'),
    sendMessage(BAND_ROOMS.GLOBAL, 'crisis-management', 'security',
      `[CRISIS BRIEF] ${briefing} Your task: Evaluate congestion risk at entries E and F, reinforce crowd control.`, 'CRITICAL'),
    sendMessage(BAND_ROOMS.GLOBAL, 'crisis-management', 'transport',
      `[CRISIS BRIEF] ${briefing} Your task: Redirect North sector shuttles, provide updated ETAs.`, 'ALERT'),
    sendMessage(BAND_ROOMS.GLOBAL, 'crisis-management', 'media-ops',
      `[CRISIS BRIEF] ${briefing} Your task: Draft official storm advisory for 85,000 fans in 3 languages.`, 'ALERT'),
  ]);

  const incidents = useTOCStore.getState().incidents;
  return incidents.find((i) => i.id === incidentId_) ?? null;
}
