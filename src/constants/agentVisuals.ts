import type { ComponentType } from 'react';
import {
  Crown, AlertTriangle, Trophy, BarChart3, FileText, User,
  Building2, Shield, Bus, Ticket, Tv, Megaphone, Heart,
  CloudRain, Lock, HeartPulse, HelpCircle,
} from 'lucide-react';

export const AGENT_THEME = {
  primary: '#2979ff',
  alert: '#f0b429',
  critical: '#e5382b',
  success: '#00e676',
  violet: '#a855f7',
  surface: '#162035',
  muted: '#7f90ab',
} as const;

export type AgentIcon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export const AGENT_ROLE_COLOR: Record<string, string> = {
  'executive-director':  AGENT_THEME.primary,
  'crisis-management':   AGENT_THEME.critical,
  'competition-ops':     AGENT_THEME.primary,
  'analytics':           AGENT_THEME.primary,
  'executive-report':    AGENT_THEME.primary,
  'player-intelligence': AGENT_THEME.violet,
  'stadium-ops':         AGENT_THEME.primary,
  'security':            AGENT_THEME.critical,
  'transport':           AGENT_THEME.alert,
  'ticketing':           AGENT_THEME.primary,
  'media-ops':           AGENT_THEME.violet,
  'marketing':           AGENT_THEME.violet,
  'fan-engagement':      AGENT_THEME.success,
  'weather-intel':       AGENT_THEME.alert,
  'cybersecurity':       AGENT_THEME.success,
  'medical-ops':         AGENT_THEME.success,
};

export const AGENT_ROLE_ICON: Record<string, AgentIcon> = {
  'executive-director':  Crown,
  'crisis-management':   AlertTriangle,
  'competition-ops':     Trophy,
  'analytics':           BarChart3,
  'executive-report':    FileText,
  'player-intelligence': User,
  'stadium-ops':         Building2,
  'security':            Shield,
  'transport':           Bus,
  'ticketing':           Ticket,
  'media-ops':           Tv,
  'marketing':           Megaphone,
  'fan-engagement':      Heart,
  'weather-intel':       CloudRain,
  'cybersecurity':       Lock,
  'medical-ops':         HeartPulse,
};

export function getAgentIcon(agentId: string): AgentIcon {
  return AGENT_ROLE_ICON[agentId] ?? HelpCircle;
}

export function effectiveAgentColor(agentId: string, status?: string): string {
  if (status === 'CRITICAL') return AGENT_THEME.critical;
  if (status === 'ALERT') return AGENT_THEME.alert;
  return AGENT_ROLE_COLOR[agentId] ?? AGENT_THEME.primary;
}
