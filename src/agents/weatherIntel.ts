import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';
import { fetchWeatherForCity, weatherToAgentData } from '../services/weather';
import { forceWeatherIncident } from '../constants/demoMode';

export async function runWeatherIntel(match: Match, forceScenario = false): Promise<BandMessage | null> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('weather-intel', 'ACTIVE', 'Analyse des données Open-Meteo...', 'Weather scan initiated');

  const snap = await fetchWeatherForCity(match.city, true);
  let weather = weatherToAgentData(snap);

  const shouldForce = forceScenario || forceWeatherIncident();

  if (shouldForce && weather.stormProbability < 60) {
    weather = {
      ...weather,
      stormProbability: 87,
      thunderstormEta: 45,
      lightningRisk: true,
      condition: 'Orage violent',
    };
  }

  if (weather.stormProbability < 60) {
    const scanMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stadium}, ${match.city}.
Open-Meteo: ${weather.condition}, ${snap.tempC}°C, storm probability ${weather.stormProbability}%.
Provide a brief weather status report for TOC (no alert required if risk is low).`;
    const content = await callAgent('weather-intel', scanMessage);
    store.updateAgentStatus(
      'weather-intel',
      'ACTIVE',
      content,
      `Weather scan — ${weather.stormProbability}% storm risk`
    );
    const bandMsg = await sendMessage(
      BAND_ROOMS.GLOBAL,
      'weather-intel',
      'executive-director',
      content,
      detectMessageType(content)
    );
    return {
      id: bandMsg.id,
      from: bandMsg.from,
      to: bandMsg.to,
      content: bandMsg.content,
      timestamp: bandMsg.timestamp,
      type: detectMessageType(content),
    };
  }

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Current weather (Open-Meteo): ${weather.condition}, ${weather.tempF}°F (${snap.tempC}°C), humidity ${weather.humidity}%, wind ${weather.windMph}mph.
Storm probability: ${weather.stormProbability}%. ${weather.thunderstormEta ? `Thunderstorm ETA: ${weather.thunderstormEta} minutes.` : ''} Lightning risk: ${weather.lightningRisk}.
Issue an immediate weather alert for this FIFA World Cup match.`;

  const content = await callAgent('weather-intel', userMessage);

  store.updateAgentStatus(
    'weather-intel',
    'ALERT',
    content,
    `Storm alert issued — ${weather.stormProbability}% probability, ETA ${weather.thunderstormEta}min`
  );

  const bandMsg = await sendMessage(
    BAND_ROOMS.GLOBAL,
    'weather-intel',
    'crisis-management',
    content,
    'CRITICAL'
  );

  return {
    id: bandMsg.id,
    from: bandMsg.from,
    to: bandMsg.to,
    content: bandMsg.content,
    timestamp: bandMsg.timestamp,
    type: 'CRITICAL',
  };
}
