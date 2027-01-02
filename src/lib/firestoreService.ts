import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  clamp,
  type FastingProtocol,
  type FastingSession,
  type ReminderSetting,
  type ReminderType,
  type UserProfile,
  type WeightEntry,
  type WeightUnit,
} from '../types/fasting';

const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const MAX_DISPLAY_NAME = 80;
const MAX_FAST_NOTE = 500;
const MAX_WEIGHT_NOTE = 300;
const MAX_REMINDER_TITLE = 100;
const MAX_REMINDER_MESSAGE = 240;

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function sanitizeDays(days: number[]): number[] {
  const clean = [...new Set(days.map((d) => Math.trunc(d)).filter((d) => d >= 0 && d <= 6))].sort(
    (a, b) => a - b
  );
  return clean.length > 0 ? clean.slice(0, 7) : [1, 2, 3, 4, 5, 6, 0];
}

function sanitizeTime(value: string): string {
  const trimmed = value.trim();
  return TIME_PATTERN.test(trimmed) ? trimmed : '20:00';
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as UserProfile;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInitialUserProfile(
  uid: string,
  displayNameRaw: string,
  emailRaw: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const safeName = (displayNameRaw.trim() || emailRaw.split('@')[0] || 'Utilisateur').slice(
    0,
    MAX_DISPLAY_NAME
  );
  const safeEmail = emailRaw.trim().slice(0, 200);

  const payload = {
    ownerId: uid,
    displayName: safeName,
    email: safeEmail,
    defaultProtocol: '16:8' as FastingProtocol,
    customFastHours: 16,
    startWeightKg: 75,
    targetWeightKg: 70,
    unit: 'kg' as WeightUnit,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), payload);
    return {
      ownerId: uid,
      displayName: safeName,
      email: safeEmail,
      defaultProtocol: '16:8',
      customFastHours: 16,
      startWeightKg: 75,
      targetWeightKg: 70,
      unit: 'kg',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    defaultProtocol: FastingProtocol;
    customFastHours: number;
    startWeightKg: number;
    targetWeightKg: number;
    unit: WeightUnit;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const payload = {
    displayName: (updates.displayName.trim() || 'Utilisateur').slice(0, MAX_DISPLAY_NAME),
    defaultProtocol: updates.defaultProtocol,
    customFastHours: clamp(Number(updates.customFastHours), 1, 72),
    startWeightKg: clamp(Math.round(Number(updates.startWeightKg) * 100) / 100, 20, 350),
    targetWeightKg: clamp(Math.round(Number(updates.targetWeightKg) * 100) / 100, 20, 350),
    unit: updates.unit,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ----------------------------------------------------------------------
// Fasting Sessions
// ----------------------------------------------------------------------
export async function listFastingSessions(uid: string): Promise<FastingSession[]> {
  const path = `users/${uid}/fasts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'fasts'),
      where('ownerId', '==', uid),
      orderBy('startTime', 'desc'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        protocol: data.protocol as FastingProtocol,
        targetHours: Number(data.targetHours ?? 16),
        startTime: toDateOrNull(data.startTime) ?? new Date(),
        endTime: toDateOrNull(data.endTime),
        status: data.status === 'completed' ? 'completed' : 'active',
        durationMinutes: Number(data.durationMinutes ?? 0),
        note: String(data.note ?? ''),
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function startFastingSession(
  uid: string,
  params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note?: string }
): Promise<FastingSession> {
  const id = makeId('fast');
  const path = `users/${uid}/fasts/${id}`;
  const safeHours = clamp(Number(params.targetHours), 1, 72);
  const safeNote = (params.note ?? '').trim().slice(0, MAX_FAST_NOTE);

  try {
    await setDoc(doc(db, 'users', uid, 'fasts', id), {
      ownerId: uid,
      protocol: params.protocol,
      targetHours: safeHours,
      startTime: Timestamp.fromDate(params.startTime),
      endTime: null,
      status: 'active',
      durationMinutes: 0,
      note: safeNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id,
      ownerId: uid,
      protocol: params.protocol,
      targetHours: safeHours,
      startTime: params.startTime,
      endTime: null,
      status: 'active',
      durationMinutes: 0,
      note: safeNote,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateActiveFastingSession(
  uid: string,
  fastId: string,
  params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note: string }
): Promise<void> {
  const path = `users/${uid}/fasts/${fastId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'fasts', fastId), {
      protocol: params.protocol,
      targetHours: clamp(Number(params.targetHours), 1, 72),
      startTime: Timestamp.fromDate(params.startTime),
      note: params.note.trim().slice(0, MAX_FAST_NOTE),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeFastingSession(
  uid: string,
  fastId: string,
  startTime: Date,
  endTimeInput: Date,
  note: string
): Promise<{ endTime: Date; durationMinutes: number }> {
  const path = `users/${uid}/fasts/${fastId}`;
  const endMs = Math.max(endTimeInput.getTime(), startTime.getTime());
  const endTime = new Date(endMs);
  const durationMinutes = clamp(Math.round((endMs - startTime.getTime()) / 60000), 0, 10080);

  try {
    await updateDoc(doc(db, 'users', uid, 'fasts', fastId), {
      endTime: Timestamp.fromDate(endTime),
      status: 'completed',
      durationMinutes,
      note: note.trim().slice(0, MAX_FAST_NOTE),
      updatedAt: serverTimestamp(),
    });
    return { endTime, durationMinutes };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logCompletedFastingSession(
  uid: string,
  params: {
    protocol: FastingProtocol;
    targetHours: number;
    startTime: Date;
    endTime: Date;
    note?: string;
  }
): Promise<FastingSession> {
  const id = makeId('fast');
  const path = `users/${uid}/fasts/${id}`;
  const endMs = Math.max(params.endTime.getTime(), params.startTime.getTime());
  const safeEnd = new Date(endMs);
  const safeHours = clamp(Number(params.targetHours), 1, 72);
  const durationMinutes = clamp(
    Math.round((endMs - params.startTime.getTime()) / 60000),
    0,
    10080
  );
  const safeNote = (params.note ?? '').trim().slice(0, MAX_FAST_NOTE);

  try {
    await setDoc(doc(db, 'users', uid, 'fasts', id), {
      ownerId: uid,
      protocol: params.protocol,
      targetHours: safeHours,
      startTime: Timestamp.fromDate(params.startTime),
      endTime: Timestamp.fromDate(safeEnd),
      status: 'completed',
      durationMinutes,
      note: safeNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id,
      ownerId: uid,
      protocol: params.protocol,
      targetHours: safeHours,
      startTime: params.startTime,
      endTime: safeEnd,
      status: 'completed',
      durationMinutes,
      note: safeNote,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFastingSession(uid: string, fastId: string): Promise<void> {
  const path = `users/${uid}/fasts/${fastId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'fasts', fastId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ----------------------------------------------------------------------
// Weight Entries
// ----------------------------------------------------------------------
export async function listWeightEntries(uid: string): Promise<WeightEntry[]> {
  const path = `users/${uid}/weights`;
  try {
    const q = query(
      collection(db, 'users', uid, 'weights'),
      where('ownerId', '==', uid),
      orderBy('measuredAt', 'desc'),
      limit(180)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        weightKg: Number(data.weightKg ?? 70),
        measuredAt: toDateOrNull(data.measuredAt) ?? new Date(),
        note: String(data.note ?? ''),
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addWeightEntry(
  uid: string,
  params: { weightKg: number; measuredAt: Date; note?: string }
): Promise<WeightEntry> {
  const id = makeId('weight');
  const path = `users/${uid}/weights/${id}`;
  const safeKg = clamp(Math.round(Number(params.weightKg) * 100) / 100, 20, 350);
  const safeNote = (params.note ?? '').trim().slice(0, MAX_WEIGHT_NOTE);

  try {
    await setDoc(doc(db, 'users', uid, 'weights', id), {
      ownerId: uid,
      weightKg: safeKg,
      measuredAt: Timestamp.fromDate(params.measuredAt),
      note: safeNote,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: uid,
      weightKg: safeKg,
      measuredAt: params.measuredAt,
      note: safeNote,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWeightEntry(
  uid: string,
  weightId: string,
  params: { weightKg: number; measuredAt: Date; note: string }
): Promise<void> {
  const path = `users/${uid}/weights/${weightId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'weights', weightId), {
      weightKg: clamp(Math.round(Number(params.weightKg) * 100) / 100, 20, 350),
      measuredAt: Timestamp.fromDate(params.measuredAt),
      note: params.note.trim().slice(0, MAX_WEIGHT_NOTE),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWeightEntry(uid: string, weightId: string): Promise<void> {
  const path = `users/${uid}/weights/${weightId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'weights', weightId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ----------------------------------------------------------------------
// Reminders
// ----------------------------------------------------------------------
export async function listReminders(uid: string): Promise<ReminderSetting[]> {
  const path = `users/${uid}/reminders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'reminders'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? ''),
          type: data.type as ReminderType,
          timeOfDay: String(data.timeOfDay ?? '20:00'),
          daysOfWeek: Array.isArray(data.daysOfWeek)
            ? data.daysOfWeek.map((x) => Number(x)).filter((x) => x >= 0 && x <= 6)
            : [1, 2, 3, 4, 5, 6, 0],
          message: String(data.message ?? ''),
          enabled: Boolean(data.enabled),
          createdAt: toDateOrNull(data.createdAt),
          updatedAt: toDateOrNull(data.updatedAt),
        };
      })
      .sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addReminder(
  uid: string,
  params: {
    title: string;
    type: ReminderType;
    timeOfDay: string;
    daysOfWeek: number[];
    message: string;
    enabled: boolean;
  }
): Promise<ReminderSetting> {
  const id = makeId('rem');
  const path = `users/${uid}/reminders/${id}`;
  const safeTitle = (params.title.trim() || 'Rappel').slice(0, MAX_REMINDER_TITLE);
  const safeTime = sanitizeTime(params.timeOfDay);
  const safeDays = sanitizeDays(params.daysOfWeek);
  const safeMsg = params.message.trim().slice(0, MAX_REMINDER_MESSAGE);

  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), {
      ownerId: uid,
      title: safeTitle,
      type: params.type,
      timeOfDay: safeTime,
      daysOfWeek: safeDays,
      message: safeMsg,
      enabled: Boolean(params.enabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: uid,
      title: safeTitle,
      type: params.type,
      timeOfDay: safeTime,
      daysOfWeek: safeDays,
      message: safeMsg,
      enabled: Boolean(params.enabled),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleReminder(
  uid: string,
  reminderId: string,
  enabled: boolean
): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
      enabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateReminder(
  uid: string,
  reminderId: string,
  params: {
    title: string;
    type: ReminderType;
    timeOfDay: string;
    daysOfWeek: number[];
    message: string;
    enabled: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
      title: (params.title.trim() || 'Rappel').slice(0, MAX_REMINDER_TITLE),
      type: params.type,
      timeOfDay: sanitizeTime(params.timeOfDay),
      daysOfWeek: sanitizeDays(params.daysOfWeek),
      message: params.message.trim().slice(0, MAX_REMINDER_MESSAGE),
      enabled: Boolean(params.enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminder(uid: string, reminderId: string): Promise<void> {
  const path = `users/${uid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Optional user-triggered starter routine creation (<= 3 reminders)
export async function seedDefaultReminders(uid: string): Promise<void> {
  const path = `users/${uid}/reminders`;
  const defaults = [
    {
      title: 'Début du jeûne 16:8',
      type: 'start_fast' as ReminderType,
      timeOfDay: '20:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      message: 'Fermez votre fenêtre repas et lancez le minuteur pour la nuit.',
      enabled: true,
    },
    {
      title: 'Ouverture de la fenêtre repas',
      type: 'end_fast' as ReminderType,
      timeOfDay: '12:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6, 0],
      message: 'Vos 16 heures sont atteintes. Rompez le jeûne avec un repas équilibré.',
      enabled: true,
    },
    {
      title: 'Pesée matinale',
      type: 'weigh_in' as ReminderType,
      timeOfDay: '07:30',
      daysOfWeek: [1, 4],
      message: 'Pesez-vous à jeun pour suivre une courbe régulière et fiable.',
      enabled: true,
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const item of defaults) {
      const ref = doc(db, 'users', uid, 'reminders', makeId('rem'));
      batch.set(ref, {
        ownerId: uid,
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncLocalDataToFirestore(
  uid: string,
  local: {
    sessions: FastingSession[];
    weights: WeightEntry[];
    reminders: ReminderSetting[];
  }
): Promise<void> {
  const path = `users/${uid}`;
  const sessionsToSync = local.sessions.slice(0, 20);
  const weightsToSync = local.weights.slice(0, 20);
  const remindersToSync = local.reminders.slice(0, 15);
  if (
    sessionsToSync.length === 0 &&
    weightsToSync.length === 0 &&
    remindersToSync.length === 0
  ) {
    return;
  }

  try {
    const batch = writeBatch(db);
    for (const s of sessionsToSync) {
      const ref = doc(db, 'users', uid, 'fasts', makeId('fast'));
      const endMs = s.endTime ? Math.max(s.endTime.getTime(), s.startTime.getTime()) : null;
      const isCompleted = s.status === 'completed' && endMs !== null;
      batch.set(ref, {
        ownerId: uid,
        protocol: s.protocol,
        targetHours: clamp(Number(s.targetHours), 1, 72),
        startTime: Timestamp.fromDate(s.startTime),
        endTime: isCompleted && endMs !== null ? Timestamp.fromDate(new Date(endMs)) : null,
        status: isCompleted ? 'completed' : 'active',
        durationMinutes: isCompleted ? clamp(Number(s.durationMinutes), 0, 10080) : 0,
        note: s.note.trim().slice(0, MAX_FAST_NOTE),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const w of weightsToSync) {
      const ref = doc(db, 'users', uid, 'weights', makeId('weight'));
      batch.set(ref, {
        ownerId: uid,
        weightKg: clamp(Math.round(Number(w.weightKg) * 100) / 100, 20, 350),
        measuredAt: Timestamp.fromDate(w.measuredAt),
        note: w.note.trim().slice(0, MAX_WEIGHT_NOTE),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const r of remindersToSync) {
      const ref = doc(db, 'users', uid, 'reminders', makeId('rem'));
      batch.set(ref, {
        ownerId: uid,
        title: (r.title.trim() || 'Rappel').slice(0, MAX_REMINDER_TITLE),
        type: r.type,
        timeOfDay: sanitizeTime(r.timeOfDay),
        daysOfWeek: sanitizeDays(r.daysOfWeek),
        message: r.message.trim().slice(0, MAX_REMINDER_MESSAGE),
        enabled: Boolean(r.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
