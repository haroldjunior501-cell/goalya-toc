import type { Incident, BandMessage } from '../types';
import { callAgent } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

function formatTimeline(messages: BandMessage[], incidentStart: number): string {
  return messages
    .slice(-10)
    .map((m) => {
      const elapsedMin = Math.floor((m.timestamp - incidentStart) / 60000);
      const elapsedSec = Math.floor(((m.timestamp - incidentStart) % 60000) / 1000);
      const time = `T+${String(elapsedMin).padStart(2, '0')}:${String(elapsedSec).padStart(2, '0')}`;
      return `${time} [${m.from.toUpperCase()}] → [${m.to.toUpperCase()}]: ${m.content.slice(0, 80)}...`;
    })
    .join('\n');
}

export async function runExecutiveReport(
  incident: Incident,
  allMessages: BandMessage[]
): Promise<string> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('executive-report', 'ACTIVE', 'Generating executive report...', 'Report compilation started');

  const resolvedActions = incident.actions.filter((a) => a.status === 'DONE').length;
  const durationMs = Date.now() - incident.startTime;
  const durationMin = Math.floor(durationMs / 60000);
  const durationSec = Math.floor((durationMs % 60000) / 1000);
  const timeline = formatTimeline(allMessages, incident.startTime);

  const userMessage = `Generate a formal FIFA Executive Report for the following incident:

INCIDENT ID: ${incident.id.toUpperCase()}
TYPE: ${incident.type}
SEVERITY LEVEL: ${incident.level}/5
LOCATION: ${incident.location}
STATUS: ${incident.status}
DURATION: ${durationMin}m ${durationSec}s
AGENTS MOBILIZED: ${incident.agentsInvolved.length} (${incident.agentsInvolved.join(', ')})
BAND MESSAGES EXCHANGED: ${allMessages.length}
ACTIONS COMPLETED: ${resolvedActions}/${incident.actions.length}

ACTIONS TAKEN:
${incident.actions.map((a) => `• [${a.status}] ${a.description} — assigned to ${a.assignedTo}`).join('\n')}

COMMUNICATION TIMELINE:
${timeline}

Format the report with these sections: EXECUTIVE SUMMARY, INCIDENT DETAILS, RESPONSE TIMELINE, ACTIONS TAKEN, OUTCOME, RECOMMENDATIONS.
The report is for FIFA senior management. Professional, concise, factual.`;

  const content = await callAgent('executive-report', userMessage);

  store.updateAgentStatus(
    'executive-report',
    'DONE',
    'Executive report generated — ready for export',
    'Report finalized'
  );

  store.setReportContent(content);
  store.setTOCStatus('REPORT_READY');

  await sendMessage(BAND_ROOMS.REPORTS, 'executive-report', 'ALL', content, 'INFO');

  return content;
}
