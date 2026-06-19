export interface WcStadium {
  name: string;
  city: string;
  country: 'USA' | 'MEX' | 'CAN';
  capacity: string;
}

export const WC2026_STADIUMS: WcStadium[] = [
  { name: 'MetLife Stadium', city: 'New York', country: 'USA', capacity: '82,500' },
  { name: 'AT&T Stadium', city: 'Dallas', country: 'USA', capacity: '80,000' },
  { name: 'SoFi Stadium', city: 'Los Angeles', country: 'USA', capacity: '70,240' },
  { name: 'Hard Rock Stadium', city: 'Miami', country: 'USA', capacity: '64,767' },
  { name: 'Mercedes-Benz Stadium', city: 'Atlanta', country: 'USA', capacity: '71,000' },
  { name: 'NRG Stadium', city: 'Houston', country: 'USA', capacity: '72,220' },
  { name: 'Lumen Field', city: 'Seattle', country: 'USA', capacity: '69,000' },
  { name: 'Gillette Stadium', city: 'Boston', country: 'USA', capacity: '65,878' },
  { name: 'Levi\'s Stadium', city: 'San Francisco', country: 'USA', capacity: '68,500' },
  { name: 'Arrowhead Stadium', city: 'Kansas City', country: 'USA', capacity: '76,416' },
  { name: 'Lincoln Financial Field', city: 'Philadelphia', country: 'USA', capacity: '69,796' },
  { name: 'Estadio Azteca', city: 'Mexico City', country: 'MEX', capacity: '87,523' },
  { name: 'Estadio BBVA', city: 'Monterrey', country: 'MEX', capacity: '53,500' },
  { name: 'Estadio Akron', city: 'Guadalajara', country: 'MEX', capacity: '49,850' },
  { name: 'BMO Field', city: 'Toronto', country: 'CAN', capacity: '45,736' },
  { name: 'BC Place', city: 'Vancouver', country: 'CAN', capacity: '54,500' },
];

const HOST_NATION_STADIUMS: Record<string, WcStadium[]> = {
  Mexico: WC2026_STADIUMS.filter(s => s.country === 'MEX'),
  USA: WC2026_STADIUMS.filter(s => s.country === 'USA'),
  Canada: WC2026_STADIUMS.filter(s => s.country === 'CAN'),
};

export function stadiumForMatchId(matchId: string, homeTeam: string): WcStadium {
  const host = HOST_NATION_STADIUMS[homeTeam];
  if (host?.length) {
    const idx = parseInt(matchId.replace(/\D/g, '').slice(-2) || '0', 10) % host.length;
    return host[idx] ?? host[0];
  }
  const n = parseInt(matchId.replace(/\D/g, '') || '0', 10);
  return WC2026_STADIUMS[n % WC2026_STADIUMS.length] ?? WC2026_STADIUMS[0];
}
