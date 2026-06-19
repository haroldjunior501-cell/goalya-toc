import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runFanEngagement(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('fan-engagement', 'ACTIVE', 'Social listening active — sentiment monitoring live', 'Fan sentiment tracking started');

  const homeHashtag = `#${match.homeTeam.replace(/\s/g, '')}`;
  const awayHashtag = `#${match.awayTeam.replace(/\s/g, '')}`;
  const matchHashtag = `#${match.homeTeam.slice(0, 3).toUpperCase()}${match.awayTeam.slice(0, 3).toUpperCase()}`;

  const userMessage = `Match: ${match.homeTeam} ${match.homeFlag} vs ${match.awayFlag} ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Real-time social media intelligence:
- Twitter/X: ${matchHashtag} trending #1 globally — 4.2M mentions in last hour
- ${homeHashtag}: 2.1M tweets, 87% positive sentiment
- ${awayHashtag}: 1.9M tweets, 91% positive sentiment
- Instagram: 890K Stories with WC2026 Final geotag from Dallas
- TikTok: #WC2026Final trending — 3.8M views on match day content
- Negative viral content: 0 flagged incidents
- Fan satisfaction surveys (in-stadium QR): 4.7/5 avg (12,400 responses)
Provide fan engagement and sentiment report.`;

  const content = await callAgent('fan-engagement', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('fan-engagement', 'ACTIVE', content, 'Fan sentiment report transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'fan-engagement', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
