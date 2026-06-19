import 'mapbox-gl/dist/mapbox-gl.css';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import DemoMissionGuide from './components/DemoMissionGuide';
import MissionControl from './pages/MissionControl';
import CommandCenter from './pages/CommandCenter';
import AgentNetwork from './pages/AgentNetwork';
import AgentProfile from './pages/AgentProfile';
import CrisisRoom from './pages/CrisisRoom';
import ExecutiveReport from './pages/ExecutiveReport';
import PlayerIntelligence from './pages/PlayerIntelligence';

const C = { bg: '#07111f', card: '#0e1a2e', surface: '#162035', text: '#e8f0fe', primary: '#2979ff' };

export default function App() {
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@400;500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body, #root { min-height: 100%; }
        html, body { background:
          radial-gradient(circle at top, rgba(41,121,255,0.08), transparent 34%),
          linear-gradient(180deg, #09111d 0%, ${C.bg} 100%);
          color: ${C.text}; font-family: Inter, sans-serif; }
        body { overflow: hidden; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: ${C.card}; }
        ::-webkit-scrollbar-thumb { background: ${C.surface}; border-radius: 2px; }
        ::-webkit-scrollbar-thumb:hover { background: #8899aa; }
        @keyframes toc-pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes slide-up { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
        @keyframes band-slide-in { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
        @keyframes agent-dot-pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes agent-ring { 0%{transform:translate(-50%,-50%) scale(1);opacity:.6} 100%{transform:translate(-50%,-50%) scale(2.5);opacity:0} }
        @keyframes agent-pulse-bar { 0%,100%{opacity:1} 50%{opacity:0.2} }
        .toc-grid {
          background-image:
            linear-gradient(rgba(41,121,255,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(41,121,255,0.04) 1px, transparent 1px);
          background-size: 48px 48px;
        }
        .toc-shell::before {
          content: '';
          position: absolute;
          inset: 0;
          pointer-events: none;
          background:
            radial-gradient(circle at 70% 12%, rgba(0, 230, 118, 0.07), transparent 18%),
            radial-gradient(circle at 25% 30%, rgba(41, 121, 255, 0.05), transparent 26%);
          opacity: 0.9;
        }
        a { color: inherit; }
      `}</style>
      <BrowserRouter>
        <Header />
        <main style={{ paddingTop: '48px', minHeight: '100vh', position: 'relative' }} className="toc-grid toc-shell">
          <Routes>
            <Route path="/" element={<CommandCenter />} />
            <Route path="/mission" element={<MissionControl />} />
            <Route path="/agents" element={<AgentNetwork />} />
            <Route path="/agents/:agentId" element={<AgentProfile />} />
            <Route path="/crisis" element={<CrisisRoom />} />
            <Route path="/crisis/:incidentId" element={<CrisisRoom />} />
            <Route path="/matches" element={<CommandCenter />} />
            <Route path="/players" element={<PlayerIntelligence />} />
            <Route path="/report" element={<ExecutiveReport />} />
            <Route path="/report/:reportId" element={<ExecutiveReport />} />
          </Routes>
        </main>
        <DemoMissionGuide />
      </BrowserRouter>
    </>
  );
}
