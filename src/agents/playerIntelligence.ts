import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { getMatchLineup, getTopScorers, getSuspendedPlayers, getCompetitionPlayers } from '../services/fotmob';
import { useTOCStore } from '../store/tocStore';

export async function getMatchPlayers(matchId: string) {
  return getMatchLineup(matchId);
}

export { getTopScorers, getSuspendedPlayers, getCompetitionPlayers };

export async function getPlayerAlert(playerId: string): Promise<string | null> {
  const store = useTOCStore.getState();
  const msgs = store.bandMessages.filter(m =>
    m.from === 'player-intelligence' && m.content.includes(playerId)
  );
  return msgs.length > 0 ? msgs[msgs.length - 1].content : null;
}

export async function runPlayerIntelligence(match: Match): Promise<BandMessage | null> {
  const store = useTOCStore.getState();
  store.updateAgentStatus(
    'player-intelligence', 'ACTIVE',
    `Scanning lineups: ${match.homeTeam} vs ${match.awayTeam}`,
    'Player data scan initiated'
  );

  const [lineup, topScorers, suspended, competitionResult] = await Promise.all([
    getMatchLineup(match.id),
    getTopScorers(),
    getSuspendedPlayers(),
    getCompetitionPlayers(),
  ]);
  const competitionPlayers = competitionResult.players;

  const starters = lineup.filter(p => p.isStarter);
  const homeStarters = starters.filter(p => p.team === 'home');
  const awayStarters = starters.filter(p => p.team === 'away');

  // Detect key events
  const redCards = lineup.filter(p => p.redCards > 0);
  const injuries = lineup.filter(p => p.status === 'INJURED');
  const hatTricks = lineup.filter(p => p.goals >= 3);
  const topPerformers = lineup.filter(p => p.rating !== null && p.rating >= 8.5);
  const suspendedInMatch = suspended.filter(s =>
    s.team === match.homeTeam || s.team === match.awayTeam
  );

  const homeSummary = homeStarters.map(p =>
    `${p.shirtNumber ?? '?'} ${p.name} (${p.position}) — ${p.goals}G ${p.assists}A${p.yellowCards > 0 ? ' 🟨' : ''}${p.redCards > 0 ? ' 🟥' : ''}${p.rating ? ` [${p.rating.toFixed(1)}]` : ''}`
  ).join(', ');

  const awaySummary = awayStarters.map(p =>
    `${p.shirtNumber ?? '?'} ${p.name} (${p.position}) — ${p.goals}G ${p.assists}A${p.yellowCards > 0 ? ' 🟨' : ''}${p.redCards > 0 ? ' 🟥' : ''}${p.rating ? ` [${p.rating.toFixed(1)}]` : ''}`
  ).join(', ');

  const topScorersStr = topScorers.slice(0, 5).map(s =>
    `${s.teamFlag} ${s.name} (${s.team}): ${s.goals} buts, ${s.assists} passes`
  ).join(' | ');

  const competitionSummary = competitionPlayers.slice(0, 8).map(p =>
    `${p.name} (${p.team}): ${p.goals}G ${p.assists}A${p.avgRating ? ` note ${p.avgRating.toFixed(1)}` : ''}`
  ).join(' | ');

  const userMessage = `Match: ${match.homeTeam} ${match.homeFlag} vs ${match.awayFlag} ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Score: ${match.score.home}-${match.score.away}${match.minute ? ` (${match.minute}')` : ''}.

${match.homeTeam.toUpperCase()} XI: ${homeSummary}

${match.awayTeam.toUpperCase()} XI: ${awaySummary}

${hatTricks.length > 0 ? `🔥 HAT-TRICK: ${hatTricks.map(p => p.name).join(', ')}` : ''}
${redCards.length > 0 ? `🟥 EXPULSIONS: ${redCards.map(p => `${p.name} (${p.teamName})`).join(', ')}` : ''}
${injuries.length > 0 ? `🚑 BLESSURES: ${injuries.map(p => `${p.name} (${p.teamName})`).join(', ')}` : ''}
${suspendedInMatch.length > 0 ? `⛔ SUSPENDUS ce match: ${suspendedInMatch.map(s => `${s.name} (${s.reason})`).join(', ')}` : ''}

TOP SCORERS WC2026: ${topScorersStr}

COMPETITION OVERVIEW (${competitionPlayers.length} players tracked): ${competitionSummary}

Provide your player intelligence report for the TOC.`;

  const content = await callAgent('player-intelligence', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus(
    'player-intelligence',
    msgType === 'CRITICAL' ? 'CRITICAL' : msgType === 'ALERT' ? 'ALERT' : 'ACTIVE',
    content,
    'Player intelligence report transmitted'
  );

  // Send main report
  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'player-intelligence',
    'executive-director',
    content,
    msgType
  );

  // Secondary alerts
  const alerts: Promise<unknown>[] = [];

  if (redCards.length > 0) {
    alerts.push(sendMessage(
      BAND_ROOMS.GLOBAL, 'player-intelligence', 'competition-ops',
      `🟥 RED CARD DETECTED: ${redCards.map(p => `${p.name} (${p.teamName}, #${p.shirtNumber ?? '?'})`).join(', ')} — VAR review may be required.`,
      'ALERT'
    ));
  }

  if (injuries.length > 0) {
    alerts.push(sendMessage(
      BAND_ROOMS.GLOBAL, 'player-intelligence', 'medical-ops',
      `🚑 INJURY ALERT: ${injuries.map(p => `${p.name} (${p.teamName})`).join(', ')} — medical team standby required on pitch.`,
      'CRITICAL'
    ));
  }

  if (hatTricks.length > 0 || topPerformers.length > 0) {
    const stars = [...hatTricks, ...topPerformers.filter(p => !hatTricks.find(h => h.id === p.id))];
    const perfMsg = stars.map(p => `${p.name} (${p.teamName}): ${p.goals}G ${p.assists}A${p.rating ? ` rating ${p.rating.toFixed(1)}` : ''}${p.goals >= 3 ? ' — HAT-TRICK ⚽⚽⚽' : ''}`).join(' | ');
    alerts.push(sendMessage(
      BAND_ROOMS.GLOBAL, 'player-intelligence', 'media-ops',
      `🌟 EXCEPTIONAL PERFORMANCE: ${perfMsg} — recommend immediate media coverage and fan broadcast.`,
      'INFO'
    ));
    alerts.push(sendMessage(
      BAND_ROOMS.GLOBAL, 'player-intelligence', 'fan-engagement',
      `🔥 VIRAL ALERT: ${stars.map(p => p.name).join(', ')} delivering standout performance. Push live content immediately.`,
      'INFO'
    ));
  }

  await Promise.all(alerts);

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: msgType,
  };
}
