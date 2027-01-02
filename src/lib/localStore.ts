import type {
  FastingSession,
  ReminderSetting,
  UserProfile,
  WeightEntry,
} from '../types/fasting';

const STORAGE_KEY = 'candid_local_data_v1';

export interface LocalDataBundle {
  profile: UserProfile;
  sessions: FastingSession[];
  weights: WeightEntry[];
  reminders: ReminderSetting[];
}

export const DEFAULT_LOCAL_PROFILE: UserProfile = {
  ownerId: 'local',
  displayName: 'Moi',
  email: '',
  defaultProtocol: '16:8',
  customFastHours: 16,
  startWeightKg: 75,
  targetWeightKg: 70,
  unit: 'kg',
};

function parseDate(value: unknown): Date {
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export function loadLocalData(): LocalDataBundle {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        profile: { ...DEFAULT_LOCAL_PROFILE },
        sessions: [],
        weights: [],
        reminders: [],
      };
    }

    const parsed = JSON.parse(raw) as Partial<LocalDataBundle>;
    const profile: UserProfile = {
      ...DEFAULT_LOCAL_PROFILE,
      ...(parsed.profile ?? {}),
      ownerId: 'local',
    };

    const sessions: FastingSession[] = Array.isArray(parsed.sessions)
      ? parsed.sessions.map((s) => ({
          id: String(s.id),
          ownerId: 'local',
          protocol: s.protocol,
          targetHours: Number(s.targetHours ?? 16),
          startTime: parseDate(s.startTime),
          endTime: s.endTime ? parseDate(s.endTime) : null,
          status: s.status === 'completed' ? 'completed' : 'active',
          durationMinutes: Number(s.durationMinutes ?? 0),
          note: String(s.note ?? ''),
          createdAt: s.createdAt ? parseDate(s.createdAt) : null,
          updatedAt: s.updatedAt ? parseDate(s.updatedAt) : null,
        }))
      : [];

    const weights: WeightEntry[] = Array.isArray(parsed.weights)
      ? parsed.weights.map((w) => ({
          id: String(w.id),
          ownerId: 'local',
          weightKg: Number(w.weightKg ?? 75),
          measuredAt: parseDate(w.measuredAt),
          note: String(w.note ?? ''),
          createdAt: w.createdAt ? parseDate(w.createdAt) : null,
          updatedAt: w.updatedAt ? parseDate(w.updatedAt) : null,
        }))
      : [];

    const reminders: ReminderSetting[] = Array.isArray(parsed.reminders)
      ? parsed.reminders.map((r) => ({
          id: String(r.id),
          ownerId: 'local',
          title: String(r.title ?? 'Rappel'),
          type: r.type,
          timeOfDay: String(r.timeOfDay ?? '20:00'),
          daysOfWeek: Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [1, 2, 3, 4, 5, 6, 0],
          message: String(r.message ?? ''),
          enabled: Boolean(r.enabled),
          createdAt: r.createdAt ? parseDate(r.createdAt) : null,
          updatedAt: r.updatedAt ? parseDate(r.updatedAt) : null,
        }))
      : [];

    return {
      profile,
      sessions: sessions.sort((a, b) => b.startTime.getTime() - a.startTime.getTime()),
      weights: weights.sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime()),
      reminders: reminders.sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay)),
    };
  } catch {
    return {
      profile: { ...DEFAULT_LOCAL_PROFILE },
      sessions: [],
      weights: [],
      reminders: [],
    };
  }
}

export function saveLocalData(data: LocalDataBundle): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function clearLocalData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore errors
  }
}

export function makeLocalId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

export function buildLocalDefaultReminders(): ReminderSetting[] {
  const now = new Date();
  return [
    {
      id: makeLocalId('rem'),
      ownerId: 'local',
      title: 'Début du jeûne 16:8',
      type: 'start_fast',
      timeOfDay: '20:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      message: 'Fermez votre fenêtre repas et lancez le minuteur pour la nuit.',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: makeLocalId('rem'),
      ownerId: 'local',
      title: 'Ouverture de la fenêtre repas',
      type: 'end_fast',
      timeOfDay: '12:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      message: 'Vos 16 heures sont atteintes. Rompez le jeûne avec un repas équilibré.',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: makeLocalId('rem'),
      ownerId: 'local',
      title: 'Pesée matinale',
      type: 'weigh_in',
      timeOfDay: '07:30',
      daysOfWeek: [1, 4],
      message: 'Pesez-vous à jeun pour suivre une courbe régulière et fiable.',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
