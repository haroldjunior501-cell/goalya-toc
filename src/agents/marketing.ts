import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runMarketing(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('marketing', 'ACTIVE', 'Sponsor activations live — monitoring brand compliance', 'Marketing surveillance active');

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Sponsorship status:
- Adidas: jersey activations confirmed — both teams compliant
- Coca-Cola: 48 branded zones active across stadium concourses
- Visa: contactless payment kiosks operational — 3,400 transactions in last hour
- Hyundai: VIP hospitality suite (Level 5) at 94% capacity
- Ambush marketing detected: 1 incident (unauthorized Nike banner, Section 214 — removed)
- FIFA Match Partner signage: 100% compliant, LED pitch-side boards operational
Provide marketing and sponsorship compliance report.`;

  const content = await callAgent('marketing', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('marketing', 'ACTIVE', content, 'Sponsorship report transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'marketing', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
