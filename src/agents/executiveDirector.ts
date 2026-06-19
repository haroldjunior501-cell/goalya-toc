import type { Incident, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runExecutiveDirector(
  incident: Incident,
  agentResponses: BandMessage[]
): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('executive-director', 'ACTIVE', 'Reviewing all agent reports — preparing final decision', 'Final validation in progress');

  const responseSummary = agentResponses
    .map((m) => `[${m.from.toUpperCase()}] ${m.content}`)
    .join('\n\n');

  const actionsSummary = incident.actions
    .map((a) => `• ${a.description} → ${a.assignedTo} [${a.status}]`)
    .join('\n');

  const userMessage = `INCIDENT ${incident.id.toUpperCase()} — ${incident.type}, Level ${incident.level}/5
Location: ${incident.location} | Status: ${incident.status}
Agents mobilized: ${incident.agentsInvolved.length}

Agent reports received:
${responseSummary}

Contingency plan actions:
${actionsSummary}

All assigned agents have responded. Review the situation and issue your final executive decision.
State clearly: (1) Is the contingency plan approved? (2) Match status — proceed or postpone? (3) Incident classification — contained or escalated?`;

  const content = await callAgent('executive-director', userMessage);
  const msgType = detectMessageType(content);

  const isContained = content.toLowerCase().includes('contained') ||
    content.toLowerCase().includes('maîtrisé') ||
    content.toLowerCase().includes('approved') ||
    content.toLowerCase().includes('proceed');

  store.updateAgentStatus(
    'executive-director',
    'DONE',
    content,
    isContained ? 'Incident CONTAINED — match proceeds' : 'Incident ESCALATED — awaiting further action'
  );

  incident.agentsInvolved.forEach((agentId) => {
    if (agentId !== 'executive-director' && agentId !== 'executive-report') {
      store.updateAgentStatus(agentId, 'DONE');
    }
  });

  incident.actions.forEach((a) => {
    store.updateIncidentAction(incident.id, a.id, 'DONE');
  });

  const updatedIncidents = useTOCStore.getState().incidents;
  const idx = updatedIncidents.findIndex((i) => i.id === incident.id);
  if (idx !== -1) {
    const updated = [...updatedIncidents];
    updated[idx] = { ...updated[idx], status: isContained ? 'CONTAINED' : 'ACTIVE' };
    useTOCStore.setState({ incidents: updated });
  }

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'executive-director',
    'ALL',
    content,
    msgType
  );

  await sendMessage(BAND_ROOMS.REPORTS, 'executive-director', 'executive-report', content, 'DECISION');

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: msgType,
  };
}
