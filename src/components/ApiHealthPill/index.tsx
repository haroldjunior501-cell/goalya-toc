import { useEffect, useState } from 'react';

const C = { success: '#00e676', alert: '#f0b429', gold: '#f0b429', muted: '#7f90ab' };

interface BandAgentsHealth {
  hackathonCount?: number;
  totalAgents?: number;
  compliant?: boolean;
  bridgeAgent?: boolean;
}

interface Health {
  claude: boolean;
  band: boolean;
  bandChatId?: string | null;
  bandAgents?: BandAgentsHealth;
  proxy: string;
}

export default function ApiHealthPill() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then(r => r.json())
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  if (!health) return null;

  const pill = (label: string, ok: boolean) => (
    <span style={{
      padding: '2px 7px', borderRadius: '4px', fontSize: '0.55rem', fontWeight: 700,
      fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em',
      background: `${ok ? C.success : C.alert}18`, border: `1px solid ${ok ? C.success : C.alert}44`,
      color: ok ? C.success : C.alert,
    }}>
      {label}: {ok ? 'OK' : 'MOCK'}
    </span>
  );

  return (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
      {pill('Claude', health.claude)}
      {pill('Band', health.band)}
      {health.bandAgents?.bridgeAgent && (
        <span style={{
          padding: '2px 7px', borderRadius: '4px', fontSize: '0.55rem', fontWeight: 700,
          fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em',
          background: 'rgba(240,180,41,0.12)', border: '1px solid rgba(240,180,41,0.35)', color: C.gold,
        }}>
          PONT {health.bandAgents.totalAgents ?? 1}/4
        </span>
      )}
      {health.bandAgents?.compliant && (
        <span style={{
          padding: '2px 7px', borderRadius: '4px', fontSize: '0.55rem', fontWeight: 700,
          fontFamily: 'Rajdhani, sans-serif', letterSpacing: '0.08em',
          background: `${C.success}18`, border: `1px solid ${C.success}44`, color: C.success,
        }}>
          4 AGENTS BAND
        </span>
      )}
      {health.bandChatId ? (
        <span style={{ color: C.muted, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.55rem' }}>
          chat {health.bandChatId.slice(0, 8)}…
        </span>
      ) : health.band ? (
        <span style={{ color: C.alert, fontFamily: 'Rajdhani, sans-serif', fontSize: '0.55rem' }}>
          chat auto-créé au 1er lancement
        </span>
      ) : null}
    </div>
  );
}
