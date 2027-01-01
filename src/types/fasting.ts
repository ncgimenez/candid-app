import type { Timestamp } from 'firebase/firestore';

export type FastingProtocol = '12:12' | '14:10' | '16:8' | '18:6' | '20:4' | 'OMAD' | 'custom';
export type WeightUnit = 'kg' | 'lb';
export type ReminderType = 'start_fast' | 'end_fast' | 'hydration' | 'weigh_in' | 'custom';
export type FastStatus = 'active' | 'completed';
export type AppTab = 'fasting' | 'stats' | 'reminders' | 'settings';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  defaultProtocol: FastingProtocol;
  customFastHours: number;
  startWeightKg: number;
  targetWeightKg: number;
  unit: WeightUnit;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FastingSession {
  id: string;
  ownerId: string;
  protocol: FastingProtocol;
  targetHours: number;
  startTime: Date;
  endTime: Date | null;
  status: FastStatus;
  durationMinutes: number;
  note: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface WeightEntry {
  id: string;
  ownerId: string;
  weightKg: number;
  measuredAt: Date;
  note: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface ReminderSetting {
  id: string;
  ownerId: string;
  title: string;
  type: ReminderType;
  timeOfDay: string; // HH:MM
  daysOfWeek: number[]; // 0=Dim..6=Sam
  message: string;
  enabled: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface ProtocolPreset {
  id: FastingProtocol;
  label: string;
  fastHours: number;
  eatHours: number;
  summary: string;
}

export const PROTOCOL_PRESETS: ProtocolPreset[] = [
  { id: '12:12', label: '12:12', fastHours: 12, eatHours: 12, summary: 'Rythme doux circadien' },
  { id: '14:10', label: '14:10', fastHours: 14, eatHours: 10, summary: 'Transition équilibrée' },
  { id: '16:8', label: '16:8', fastHours: 16, eatHours: 8, summary: 'Classique quotidien' },
  { id: '18:6', label: '18:6', fastHours: 18, eatHours: 6, summary: 'Intermédiaire avancé' },
  { id: '20:4', label: '20:4', fastHours: 20, eatHours: 4, summary: 'Fenêtre resserrée' },
  { id: 'OMAD', label: 'OMAD', fastHours: 23, eatHours: 1, summary: 'Un repas par jour' },
  { id: 'custom', label: 'Perso', fastHours: 16, eatHours: 8, summary: 'Durée au choix (1–72 h)' },
];

export interface FastingPhase {
  minHours: number;
  maxHours: number | null;
  title: string;
  description: string;
}

export const FASTING_PHASES: FastingPhase[] = [
  {
    minHours: 0,
    maxHours: 4,
    title: 'Digestion active',
    description: 'Le corps assimile le dernier repas et la glycémie revient progressivement au calme.',
  },
  {
    minHours: 4,
    maxHours: 12,
    title: 'Bascule métabolique',
    description: 'L’insuline diminue et l’organisme puise doucement dans les réserves de glycogène.',
  },
  {
    minHours: 12,
    maxHours: 16,
    title: 'Mobilisation des réserves',
    description: 'La combustion des graisses s’accélère pour soutenir l’énergie quotidienne.',
  },
  {
    minHours: 16,
    maxHours: 24,
    title: 'Cétose légère et clarté',
    description: 'La production de corps cétoniques progresse ; le renouvellement cellulaire s’intensifie.',
  },
  {
    minHours: 24,
    maxHours: null,
    title: 'Jeûne prolongé',
    description: 'Maintenez une bonne hydratation et restez attentif à vos sensations physiques.',
  },
];

export const REMINDER_TYPES: { id: ReminderType; label: string; defaultTitle: string; defaultMessage: string }[] = [
  {
    id: 'start_fast',
    label: 'Début de jeûne',
    defaultTitle: 'Début de la fenêtre de jeûne',
    defaultMessage: 'Il est temps de lancer votre minuteur et de boire un grand verre d’eau.',
  },
  {
    id: 'end_fast',
    label: 'Fin de jeûne',
    defaultTitle: 'Ouverture de la fenêtre repas',
    defaultMessage: 'Votre objectif de jeûne approche de sa fin. Pensez à reprendre en douceur.',
  },
  {
    id: 'hydration',
    label: 'Hydratation',
    defaultTitle: 'Pause hydratation',
    defaultMessage: 'Buvez un verre d’eau, une tisane ou un thé sans sucre.',
  },
  {
    id: 'weigh_in',
    label: 'Pesée',
    defaultTitle: 'Rappel de pesée',
    defaultMessage: 'Notez votre poids à jeun pour suivre votre évolution avec précision.',
  },
  {
    id: 'custom',
    label: 'Personnalisé',
    defaultTitle: 'Rappel quotidien',
    defaultMessage: 'Un moment d’attention pour garder votre rythme.',
  },
];

export const WEEKDAYS_SHORT = [
  { value: 1, short: 'L', full: 'Lun' },
  { value: 2, short: 'M', full: 'Mar' },
  { value: 3, short: 'M', full: 'Mer' },
  { value: 4, short: 'J', full: 'Jeu' },
  { value: 5, short: 'V', full: 'Ven' },
  { value: 6, short: 'S', full: 'Sam' },
  { value: 0, short: 'D', full: 'Dim' },
];

export const KG_TO_LB = 2.2046226218;

export function formatWeight(weightKg: number, unit: WeightUnit, decimals = 1): string {
  const value = unit === 'lb' ? weightKg * KG_TO_LB : weightKg;
  return `${value.toFixed(decimals).replace('.', ',')} ${unit}`;
}

export function displayWeightNumber(weightKg: number, unit: WeightUnit): number {
  const value = unit === 'lb' ? weightKg * KG_TO_LB : weightKg;
  return Math.round(value * 10) / 10;
}

export function toKg(value: number, unit: WeightUnit): number {
  const kg = unit === 'lb' ? value / KG_TO_LB : value;
  return Math.round(kg * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getProtocolHours(protocol: FastingProtocol, customHours: number): number {
  if (protocol === 'custom') return clamp(Math.round(customHours * 2) / 2, 1, 72);
  const found = PROTOCOL_PRESETS.find((p) => p.id === protocol);
  return found ? found.fastHours : 16;
}

export function getPhaseForHours(elapsedHours: number): FastingPhase {
  for (let i = FASTING_PHASES.length - 1; i >= 0; i--) {
    if (elapsedHours >= FASTING_PHASES[i].minHours) return FASTING_PHASES[i];
  }
  return FASTING_PHASES[0];
}

export function formatDurationHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDurationCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function formatDaysLabel(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Tous les jours';
  const weekdays = [1, 2, 3, 4, 5];
  if (sorted.length === 5 && weekdays.every((d) => sorted.includes(d))) return 'Lun – Ven';
  const weekend = [0, 6];
  if (sorted.length === 2 && weekend.every((d) => sorted.includes(d))) return 'Week-end';
  return WEEKDAYS_SHORT.filter((w) => sorted.includes(w.value))
    .map((w) => w.full)
    .join(', ');
}
