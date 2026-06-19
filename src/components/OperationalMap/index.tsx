import mapboxgl from 'mapbox-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTOCStore } from '../../store/tocStore';
import { fetchMissionSchedule } from '../../services/missionFixtures';
import CountryLogo from '../CountryLogo';
import type { Incident, MissionFixture } from '../../types';

const C = {
  line: '#18263d',
  primary: '#2979ff',
  success: '#00e676',
  attention: '#f0b429',
  critical: '#e5382b',
  text: '#eff5ff',
  muted: '#7f90ab',
};

type HostCity = {
  id: string;
  name: string;
  country: 'USA' | 'CAN' | 'MEX';
  lngLat: [number, number];
  stadium: string;
};

const HOST_CITIES: HostCity[] = [
  { id: 'vancouver',    name: 'Vancouver',    country: 'CAN', lngLat: [-123.12, 49.25], stadium: 'BC Place' },
  { id: 'seattle',      name: 'Seattle',      country: 'USA', lngLat: [-122.33, 47.60], stadium: 'Lumen Field' },
  { id: 'sanfrancisco', name: 'San Francisco', country: 'USA', lngLat: [-122.08, 37.40], stadium: "Levi's Stadium" },
  { id: 'losangeles',   name: 'Los Angeles',  country: 'USA', lngLat: [-118.34, 33.95], stadium: 'SoFi Stadium' },
  { id: 'kansascity',   name: 'Kansas City',  country: 'USA', lngLat: [-94.58,  39.05], stadium: 'Arrowhead Stadium' },
  { id: 'dallas',       name: 'Dallas',       country: 'USA', lngLat: [-97.09,  32.74], stadium: 'AT&T Stadium' },
  { id: 'houston',      name: 'Houston',      country: 'USA', lngLat: [-95.41,  29.69], stadium: 'NRG Stadium' },
  { id: 'atlanta',      name: 'Atlanta',      country: 'USA', lngLat: [-84.40,  33.75], stadium: 'Mercedes-Benz Stadium' },
  { id: 'miami',        name: 'Miami',        country: 'USA', lngLat: [-80.24,  25.96], stadium: 'Hard Rock Stadium' },
  { id: 'philadelphia', name: 'Philadelphia', country: 'USA', lngLat: [-75.17,  39.90], stadium: 'Lincoln Financial Field' },
  { id: 'newyork',      name: 'New York',     country: 'USA', lngLat: [-74.07,  40.81], stadium: 'MetLife Stadium' },
  { id: 'boston',       name: 'Boston',       country: 'USA', lngLat: [-71.26,  42.09], stadium: 'Gillette Stadium' },
  { id: 'toronto',      name: 'Toronto',      country: 'CAN', lngLat: [-79.63,  43.63], stadium: 'BMO Field' },
  { id: 'monterrey',    name: 'Monterrey',    country: 'MEX', lngLat: [-100.32, 25.67], stadium: 'Estadio BBVA' },
  { id: 'guadalajara',  name: 'Guadalajara',  country: 'MEX', lngLat: [-103.35, 20.67], stadium: 'Estadio Akron' },
  { id: 'mexicocity',   name: 'Mexico City',  country: 'MEX', lngLat: [-99.13,  19.43], stadium: 'Estadio Azteca' },
];

const CONNECTIONS: [string, string][] = [
  ['vancouver', 'seattle'], ['seattle', 'toronto'], ['toronto', 'newyork'],
  ['newyork', 'boston'], ['newyork', 'philadelphia'], ['dallas', 'houston'],
  ['dallas', 'atlanta'], ['atlanta', 'miami'], ['dallas', 'newyork'], ['dallas', 'monterrey'],
];

function cityStatus(city: HostCity, incidents: Incident[]) {
  const active = incidents.filter(i => i.status === 'ACTIVE' && i.location.toLowerCase().includes(city.name.toLowerCase()));
  if (active.length === 0) return { color: C.success };
  return { color: active.reduce((m, i) => Math.max(m, i.level), 0) >= 3 ? C.critical : C.attention };
}

function resolveHostCity(match: MissionFixture): HostCity | null {
  const cityHit = HOST_CITIES.find(c =>
    match.city.toLowerCase().includes(c.name.toLowerCase())
    || c.name.toLowerCase().includes(match.city.toLowerCase())
  );
  if (cityHit) return cityHit;
  const stadiumHit = HOST_CITIES.find(c =>
    match.stadium.toLowerCase().includes(c.stadium.toLowerCase().split(' ')[0] ?? '')
    || c.stadium.toLowerCase().includes(match.stadium.toLowerCase().split(' ')[0] ?? '')
  );
  return stadiumHit ?? null;
}

function LiveMatchCard({ match }: { match: MissionFixture }) {
  const [pulse, setPulse] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setPulse(v => !v), 700);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{
      position: 'absolute', left: '50%', top: '28%', transform: 'translateX(-50%)',
      zIndex: 10, background: 'rgba(14,26,46,0.96)', border: '1px solid #162035',
      borderRadius: '8px', padding: '12px 16px', boxShadow: '0 14px 42px rgba(0,0,0,0.45)',
      whiteSpace: 'nowrap', pointerEvents: 'none',
    }}>
      <div style={{ color: '#8598b6', fontFamily: 'Rajdhani, sans-serif', fontSize: '9px', letterSpacing: '0.18em', fontWeight: 700, textTransform: 'uppercase' }}>
        EN COURS · {match.stadium.toUpperCase()}
      </div>
      <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '13px', marginTop: '6px', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
        <CountryLogo logoUrl={match.homeLogo ?? ''} flag={match.homeFlag} name={match.homeTeam} size={22} />
        <span>{match.homeTeam.toUpperCase()}</span>
        <span style={{ color: '#96a8c4' }}>vs</span>
        <span>{match.awayTeam.toUpperCase()}</span>
        <CountryLogo logoUrl={match.awayLogo ?? ''} flag={match.awayFlag} name={match.awayTeam} size={22} />
      </div>
      <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
        <span style={{ color: C.critical, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', opacity: pulse ? 1 : 0.22, transition: 'opacity 140ms linear' }}>
          ● EN DIRECT {match.minute != null ? `${match.minute}'` : ''}
        </span>
        <span style={{ color: C.text, fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, fontSize: '11px' }}>
          {match.score.home}-{match.score.away}
        </span>
      </div>
    </div>
  );
}

export default function OperationalMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const incidents = useTOCStore(s => s.incidents);
  const [liveMatch, setLiveMatch] = useState<MissionFixture | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [selectedCity, setSelectedCity] = useState<HostCity | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const data = await fetchMissionSchedule();
        const live = data.fixtures.filter(f => f.scheduleStatus === 'live');
        if (!cancelled) setLiveMatch(live[0] ?? null);
      } catch {
        if (!cancelled) setLiveMatch(null);
      }
    };
    refresh();
    const t = setInterval(refresh, 30_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const liveCity = useMemo(() => (liveMatch ? resolveHostCity(liveMatch) : null), [liveMatch]);

  // Init Mapbox
  useEffect(() => {
    const token = process.env.REACT_APP_MAPBOX_TOKEN;
    console.log('[Mapbox] token:', token ? `SET (${token.slice(0, 8)}...)` : 'MISSING — set REACT_APP_MAPBOX_TOKEN in .env');

    if (!containerRef.current) return;
    if (token) mapboxgl.accessToken = token;

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [-96, 38],
      zoom: 3.1,
      attributionControl: false,
      logoPosition: 'bottom-right',
    });
    mapRef.current = map;

    map.on('error', e => console.error('[Mapbox error]', e));

    map.on('load', () => {
      try { map.resize(); } catch (_) {}

      // Connection lines as GeoJSON layer
      const features = CONNECTIONS.map(([from, to]) => {
        const a = HOST_CITIES.find(c => c.id === from);
        const b = HOST_CITIES.find(c => c.id === to);
        if (!a || !b) return null;
        return {
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates: [a.lngLat, b.lngLat] },
          properties: {},
        };
      }).filter((f): f is NonNullable<typeof f> => f !== null);

      map.addSource('toc-connections', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features },
      });
      map.addLayer({
        id: 'toc-connections',
        type: 'line',
        source: 'toc-connections',
        paint: { 'line-color': 'rgba(41,121,255,0.35)', 'line-width': 1.5 },
      });

      setMapLoaded(true);
    });

    const ro = new ResizeObserver(() => { try { map.resize(); } catch (_) {} });
    if (containerRef.current) ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      markersRef.current.forEach(m => m.remove());
      markersRef.current = [];
      map.remove();
    };
  }, []);

  // City markers — rebuild when incidents or liveCity changes
  useEffect(() => {
    if (!mapRef.current || !mapLoaded) return;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    HOST_CITIES.forEach(city => {
      const isLive = liveCity !== null && city.id === liveCity.id;
      const { color } = cityStatus(city, incidents);
      const size = isLive ? 12 : 8;

      const el = document.createElement('div');
      el.style.cssText = 'position:relative;cursor:pointer;';
      el.innerHTML = `
        <div style="
          width:${size}px;height:${size}px;border-radius:50%;
          background:${color};
          box-shadow:0 0 ${isLive ? 18 : 8}px ${color}88;
          ${isLive ? 'border:2px solid rgba(255,255,255,0.8);' : ''}
        "></div>
        <div style="
          position:absolute;left:${size + 5}px;top:50%;transform:translateY(-50%);
          color:${isLive ? '#edf3ff' : '#7f90ab'};
          font-family:Rajdhani,sans-serif;
          font-size:${isLive ? 11 : 9}px;
          font-weight:${isLive ? 700 : 600};
          white-space:nowrap;letter-spacing:0.06em;
          text-shadow:0 1px 4px rgba(0,0,0,0.95);
          pointer-events:none;
        ">${city.name.toUpperCase()}</div>
      `;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedCity(prev => prev?.id === city.id ? null : city);
      });

      const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat(city.lngLat)
        .addTo(mapRef.current!);
      markersRef.current.push(marker);
    });
  }, [incidents, mapLoaded, liveCity]);

  // 3D tilt
  useEffect(() => {
    mapRef.current?.easeTo({ pitch: is3D ? 50 : 0, bearing: is3D ? -15 : 0, duration: 600 });
  }, [is3D]);

  const counts = HOST_CITIES.reduce((acc, c) => { acc[c.country]++; return acc; }, { USA: 0, CAN: 0, MEX: 0 });

  return (
    <section style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
      {/* Mapbox canvas */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Header overlay */}
      <div style={{
        position: 'absolute', top: '12px', left: '14px', right: '14px',
        zIndex: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        pointerEvents: 'none',
      }}>
        <div style={{ color: '#93a6c2', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.22em', fontWeight: 700, background: 'rgba(7,17,31,0.82)', padding: '4px 10px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
          CARTE OPÉRATIONNELLE · 16 VILLES HÔTES WC2026
        </div>
        <div style={{ color: '#93a6c2', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', letterSpacing: '0.14em', fontWeight: 700, background: 'rgba(7,17,31,0.82)', padding: '4px 10px', borderRadius: '4px', whiteSpace: 'nowrap' }}>
          USA {counts.USA} · CAN {counts.CAN} · MEX {counts.MEX}
        </div>
      </div>


      {/* Live match overlay */}
      {liveMatch ? <LiveMatchCard match={liveMatch} /> : null}

      {/* Selected city popup */}
      {selectedCity ? (
        <div style={{ position: 'absolute', right: '14px', top: '52px', zIndex: 10, width: '190px', background: 'rgba(9,19,33,0.96)', border: `1px solid ${C.line}`, borderRadius: '8px', padding: '12px 14px' }}>
          <button onClick={() => setSelectedCity(null)} style={{ position: 'absolute', top: '8px', right: '8px', border: 'none', background: 'none', color: C.muted, cursor: 'pointer', fontSize: '14px', lineHeight: 1 }}>×</button>
          <div style={{ color: C.text, fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '11px', letterSpacing: '0.08em' }}>{selectedCity.name.toUpperCase()}</div>
          <div style={{ color: C.muted, fontSize: '9px', marginTop: '3px' }}>{selectedCity.stadium}</div>
        </div>
      ) : null}

      {/* Legend */}
      <div style={{ position: 'absolute', left: '14px', bottom: '14px', zIndex: 4, background: 'rgba(9,19,33,0.9)', border: `1px solid ${C.line}`, borderRadius: '8px', padding: '10px 12px' }}>
        {[['Normal', C.success], ['Attention', C.attention], ['Critique', C.critical], ['Hors ligne', '#8798af']].map(([label, color]) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b8c4d8', fontFamily: 'Rajdhani, sans-serif', fontSize: '10px', marginBottom: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color as string, display: 'inline-block', flexShrink: 0 }} />
            {label}
          </div>
        ))}
      </div>

      {/* 3D button */}
      <div style={{ position: 'absolute', right: '14px', bottom: '14px', zIndex: 4 }}>
        <button
          type="button"
          onClick={() => setIs3D(v => !v)}
          style={{
            padding: '6px 12px', borderRadius: '6px',
            border: `1px solid ${is3D ? '#3e7dff' : C.line}`,
            background: is3D ? 'rgba(41,121,255,0.18)' : '#162035',
            color: is3D ? '#9ec2ff' : '#c6d2e6',
            fontFamily: 'Rajdhani, sans-serif', fontWeight: 700, fontSize: '11px',
            cursor: 'pointer', letterSpacing: '0.08em',
          }}
        >
          3D
        </button>
      </div>
    </section>
  );
}
