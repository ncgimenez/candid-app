import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { X } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  addReminder,
  addWeightEntry,
  completeFastingSession,
  createInitialUserProfile,
  deleteFastingSession,
  deleteReminder,
  deleteWeightEntry,
  getUserProfile,
  listFastingSessions,
  listReminders,
  listWeightEntries,
  logCompletedFastingSession,
  seedDefaultReminders,
  startFastingSession,
  syncLocalDataToFirestore,
  toggleReminder,
  updateActiveFastingSession,
  updateReminder,
  updateUserProfile,
  updateWeightEntry,
} from './lib/firestoreService';
import {
  buildLocalDefaultReminders,
  clearLocalData,
  loadLocalData,
  makeLocalId,
  saveLocalData,
} from './lib/localStore';
import {
  clamp,
  type AppTab,
  type FastingProtocol,
  type FastingSession,
  type ReminderSetting,
  type ReminderType,
  type UserProfile,
  type WeightEntry,
  type WeightUnit,
} from './types/fasting';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { FastingView } from './components/FastingView';
import { WeightStatsView } from './components/WeightStatsView';
import { RemindersView } from './components/RemindersView';
import { SettingsView } from './components/SettingsView';
import { WeightModal } from './components/WeightModal';

interface ToastState {
  id: number;
  title: string;
  message?: string;
}

function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

function CandidApp() {
  const initialLocal = useRef(loadLocalData()).current;

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(initialLocal.profile);
  const [sessions, setSessions] = useState<FastingSession[]>(initialLocal.sessions);
  const [weights, setWeights] = useState<WeightEntry[]>(initialLocal.weights);
  const [reminders, setReminders] = useState<ReminderSetting[]>(initialLocal.reminders);

  const [activeTab, setActiveTab] = useState<AppTab>('fasting');
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [editingWeight, setEditingWeight] = useState<WeightEntry | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [toast, setToast] = useState<ToastState | null>(null);

  const firedRemindersRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((title: string, message?: string) => {
    const id = Date.now();
    setToast({ id, title, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 5200);
  }, []);

  const triggerNotification = useCallback(
    (title: string, message: string) => {
      showToast(title, message);
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(title, { body: message });
        } catch {
          // Ignore environments blocking Notification constructor
        }
      }
    },
    [showToast]
  );

  // Persist locally whenever user is NOT signed in
  useEffect(() => {
    if (user) return;
    saveLocalData({ profile, sessions, weights, reminders });
  }, [user, profile, sessions, weights, reminders]);

  // Listen to Firebase Auth state (non-blocking: app stays fully usable immediately)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // When a verified Google user signs in, sync any local entries & load Firestore data
  useEffect(() => {
    if (!authReady || !user) return;

    if (!user.emailVerified) {
      setAuthError('Votre adresse e-mail Google doit être vérifiée pour synchroniser vos données.');
      return;
    }

    let cancelled = false;
    setAuthError(null);

    const syncAndLoad = async () => {
      try {
        let userProf = await getUserProfile(user.uid);
        if (!userProf) {
          userProf = await createInitialUserProfile(
            user.uid,
            user.displayName ?? '',
            user.email ?? ''
          );
        }

        // Migrate guest data stored locally on this device (if any) once on sign-in
        const pendingLocal = loadLocalData();
        const hasPending =
          pendingLocal.sessions.length > 0 ||
          pendingLocal.weights.length > 0 ||
          pendingLocal.reminders.length > 0;
        if (hasPending) {
          await syncLocalDataToFirestore(user.uid, {
            sessions: pendingLocal.sessions,
            weights: pendingLocal.weights,
            reminders: pendingLocal.reminders,
          });
          clearLocalData();
        }

        const [fastsList, weightsList, remindersList] = await Promise.all([
          listFastingSessions(user.uid),
          listWeightEntries(user.uid),
          listReminders(user.uid),
        ]);

        if (cancelled) return;
        setProfile(userProf);
        setSessions(fastsList);
        setWeights(weightsList);
        setReminders(remindersList);
        if (hasPending) {
          showToast(
            'Données synchronisées',
            'Votre historique local a été transféré sur votre compte.'
          );
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('quota exceeded')) {
          setAuthError(
            'Le quota quotidien gratuit de la base de données est atteint. Vos données locales restent disponibles.'
          );
        } else {
          setAuthError('Synchronisation impossible pour le moment.');
        }
      }
    };

    void syncAndLoad();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, showToast]);

  // Active foreground reminder scheduler (checks every 30s)
  useEffect(() => {
    if (reminders.length === 0) return;

    const checkReminders = () => {
      const now = new Date();
      const day = now.getDay();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${hh}:${mm}`;
      const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;

      for (const rem of reminders) {
        if (!rem.enabled) continue;
        if (!rem.daysOfWeek.includes(day)) continue;
        if (rem.timeOfDay !== currentTime) continue;

        const dedupKey = `${rem.id}:${dayKey}:${currentTime}`;
        if (firedRemindersRef.current.has(dedupKey)) continue;
        firedRemindersRef.current.add(dedupKey);
        triggerNotification(rem.title, rem.message || 'C’est l’heure de votre rappel Candid.');
      }
    };

    const id = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(id);
  }, [reminders, triggerNotification]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Compte connecté', 'Synchronisation en cours...');
    } catch {
      setAuthError('La connexion Google a été annulée ou n’a pas abouti.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    const freshLocal = loadLocalData();
    setProfile(freshLocal.profile);
    setSessions(freshLocal.sessions);
    setWeights(freshLocal.weights);
    setReminders(freshLocal.reminders);
    showToast('Déconnecté', 'Vous continuez en mode local sur cet appareil.');
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      showToast('Notifications activées', 'Vos rappels apparaîtront à l’heure programmée.');
    }
  };

  // Fasting handlers (local OR Firestore seamlessly)
  const handleStartFast = async (params: {
    protocol: FastingProtocol;
    targetHours: number;
    startTime: Date;
    note: string;
  }) => {
    if (user && user.emailVerified) {
      const created = await startFastingSession(user.uid, params);
      setSessions((prev) => [created, ...prev]);
    } else {
      const created: FastingSession = {
        id: makeLocalId('fast'),
        ownerId: 'local',
        protocol: params.protocol,
        targetHours: clamp(Number(params.targetHours), 1, 72),
        startTime: params.startTime,
        endTime: null,
        status: 'active',
        durationMinutes: 0,
        note: params.note.trim().slice(0, 500),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setSessions((prev) => [created, ...prev]);
    }
    showToast('Jeûne démarré', `Objectif de ${params.targetHours} h lancé.`);
  };

  const handleUpdateActiveFast = async (
    fastId: string,
    params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note: string }
  ) => {
    if (user && user.emailVerified) {
      await updateActiveFastingSession(user.uid, fastId, params);
    }
    setSessions((prev) =>
      prev.map((s) =>
        s.id === fastId
          ? {
              ...s,
              protocol: params.protocol,
              targetHours: params.targetHours,
              startTime: params.startTime,
              note: params.note,
            }
          : s
      )
    );
    showToast('Session mise à jour');
  };

  const handleCompleteFast = async (
    fastId: string,
    startTime: Date,
    endTime: Date,
    note: string
  ) => {
    let finalEnd = new Date(Math.max(endTime.getTime(), startTime.getTime()));
    let durationMinutes = clamp(
      Math.round((finalEnd.getTime() - startTime.getTime()) / 60000),
      0,
      10080
    );

    if (user && user.emailVerified) {
      const res = await completeFastingSession(user.uid, fastId, startTime, endTime, note);
      finalEnd = res.endTime;
      durationMinutes = res.durationMinutes;
    }

    setSessions((prev) =>
      prev.map((s) =>
        s.id === fastId
          ? {
              ...s,
              status: 'completed',
              endTime: finalEnd,
              durationMinutes,
              note,
            }
          : s
      )
    );
    showToast('Session enregistrée', 'Bravo pour votre régularité.');
  };

  const handleLogCompletedFast = async (params: {
    protocol: FastingProtocol;
    targetHours: number;
    startTime: Date;
    endTime: Date;
    note: string;
  }) => {
    if (user && user.emailVerified) {
      const created = await logCompletedFastingSession(user.uid, params);
      setSessions((prev) =>
        [created, ...prev].sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
      );
    } else {
      const endMs = Math.max(params.endTime.getTime(), params.startTime.getTime());
      const created: FastingSession = {
        id: makeLocalId('fast'),
        ownerId: 'local',
        protocol: params.protocol,
        targetHours: clamp(Number(params.targetHours), 1, 72),
        startTime: params.startTime,
        endTime: new Date(endMs),
        status: 'completed',
        durationMinutes: clamp(
          Math.round((endMs - params.startTime.getTime()) / 60000),
          0,
          10080
        ),
        note: params.note.trim().slice(0, 500),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setSessions((prev) =>
        [created, ...prev].sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
      );
    }
    showToast('Session ajoutée', 'Votre jeûne passé a bien été enregistré.');
  };

  const handleDeleteFast = async (fastId: string) => {
    if (user && user.emailVerified) {
      await deleteFastingSession(user.uid, fastId);
    }
    setSessions((prev) => prev.filter((s) => s.id !== fastId));
    showToast('Session supprimée');
  };

  // Weight handlers
  const handleSaveWeight = async (data: {
    id?: string;
    weightKg: number;
    measuredAt: Date;
    note: string;
  }) => {
    if (data.id) {
      if (user && user.emailVerified) {
        await updateWeightEntry(user.uid, data.id, {
          weightKg: data.weightKg,
          measuredAt: data.measuredAt,
          note: data.note,
        });
      }
      setWeights((prev) =>
        prev
          .map((w) =>
            w.id === data.id
              ? { ...w, weightKg: data.weightKg, measuredAt: data.measuredAt, note: data.note }
              : w
          )
          .sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime())
      );
      showToast('Pesée modifiée');
    } else if (user && user.emailVerified) {
      const created = await addWeightEntry(user.uid, {
        weightKg: data.weightKg,
        measuredAt: data.measuredAt,
        note: data.note,
      });
      setWeights((prev) =>
        [created, ...prev].sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime())
      );
      showToast('Pesée enregistrée');
    } else {
      const created: WeightEntry = {
        id: makeLocalId('weight'),
        ownerId: 'local',
        weightKg: clamp(Math.round(data.weightKg * 100) / 100, 20, 350),
        measuredAt: data.measuredAt,
        note: data.note.trim().slice(0, 300),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setWeights((prev) =>
        [created, ...prev].sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime())
      );
      showToast('Pesée enregistrée');
    }
  };

  const handleDeleteWeight = async (id: string) => {
    if (user && user.emailVerified) {
      await deleteWeightEntry(user.uid, id);
    }
    setWeights((prev) => prev.filter((w) => w.id !== id));
    showToast('Pesée supprimée');
  };

  // Reminder handlers
  const handleAddReminder = async (params: {
    title: string;
    type: ReminderType;
    timeOfDay: string;
    daysOfWeek: number[];
    message: string;
    enabled: boolean;
  }) => {
    if (user && user.emailVerified) {
      const created = await addReminder(user.uid, params);
      setReminders((prev) =>
        [...prev, created].sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay))
      );
    } else {
      const created: ReminderSetting = {
        id: makeLocalId('rem'),
        ownerId: 'local',
        ...params,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      setReminders((prev) =>
        [...prev, created].sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay))
      );
    }
    showToast('Rappel ajouté');
  };

  const handleUpdateReminder = async (
    id: string,
    params: {
      title: string;
      type: ReminderType;
      timeOfDay: string;
      daysOfWeek: number[];
      message: string;
      enabled: boolean;
    }
  ) => {
    if (user && user.emailVerified) {
      await updateReminder(user.uid, id, params);
    }
    setReminders((prev) =>
      prev
        .map((r) => (r.id === id ? { ...r, ...params } : r))
        .sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay))
    );
    showToast('Rappel mis à jour');
  };

  const handleToggleReminder = async (id: string, enabled: boolean) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, enabled } : r)));
    if (user && user.emailVerified) {
      await toggleReminder(user.uid, id, enabled);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    if (user && user.emailVerified) {
      await deleteReminder(user.uid, id);
    }
    setReminders((prev) => prev.filter((r) => r.id !== id));
    showToast('Rappel supprimé');
  };

  const handleSeedDefaultReminders = async () => {
    if (user && user.emailVerified) {
      await seedDefaultReminders(user.uid);
      const updated = await listReminders(user.uid);
      setReminders(updated);
    } else {
      const defaults = buildLocalDefaultReminders();
      setReminders(defaults.sort((a, b) => a.timeOfDay.localeCompare(b.timeOfDay)));
    }
    showToast('Routine 16:8 ajoutée', 'Vos 3 rappels de base sont actifs.');
  };

  // Profile handler
  const handleSaveProfile = async (updates: {
    displayName: string;
    defaultProtocol: FastingProtocol;
    customFastHours: number;
    startWeightKg: number;
    targetWeightKg: number;
    unit: WeightUnit;
  }) => {
    if (user && user.emailVerified) {
      await updateUserProfile(user.uid, updates);
    }
    setProfile((prev) => ({ ...prev, ...updates }));
    showToast('Préférences sauvegardées');
  };

  const latestWeightKg = weights.length > 0 ? weights[0].weightKg : profile.startWeightKg;

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] pb-24 md:pb-12">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenWeighModal={() => {
          setEditingWeight(null);
          setWeightModalOpen(true);
        }}
      />

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-4 sm:py-6 md:py-9">
        {activeTab === 'fasting' && (
          <FastingView
            profile={profile}
            sessions={sessions}
            onStartFast={handleStartFast}
            onUpdateActiveFast={handleUpdateActiveFast}
            onCompleteFast={handleCompleteFast}
            onLogCompletedFast={handleLogCompletedFast}
            onDeleteFast={handleDeleteFast}
          />
        )}

        {activeTab === 'stats' && (
          <WeightStatsView
            profile={profile}
            weights={weights}
            sessions={sessions}
            onAddWeight={() => {
              setEditingWeight(null);
              setWeightModalOpen(true);
            }}
            onEditWeight={(entry) => {
              setEditingWeight(entry);
              setWeightModalOpen(true);
            }}
            onDeleteWeight={handleDeleteWeight}
          />
        )}

        {activeTab === 'reminders' && (
          <RemindersView
            reminders={reminders}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            onTestReminder={triggerNotification}
            onAddReminder={handleAddReminder}
            onUpdateReminder={handleUpdateReminder}
            onToggleReminder={handleToggleReminder}
            onDeleteReminder={handleDeleteReminder}
            onSeedDefaults={handleSeedDefaultReminders}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            profile={profile}
            sessions={sessions}
            weights={weights}
            reminders={reminders}
            isAuthenticated={Boolean(user && user.emailVerified)}
            authError={authError}
            onSaveProfile={handleSaveProfile}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <WeightModal
        open={weightModalOpen}
        unit={profile.unit}
        latestWeightKg={latestWeightKg}
        editingEntry={editingWeight}
        onClose={() => {
          setWeightModalOpen(false);
          setEditingWeight(null);
        }}
        onSubmit={handleSaveWeight}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 max-w-sm bg-[var(--color-ink)] text-white rounded-xl px-4 py-3 shadow-lg flex items-start gap-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{toast.title}</p>
            {toast.message && (
              <p className="text-xs text-white/75 mt-0.5 leading-snug">{toast.message}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fermer la notification"
            className="text-white/70 hover:text-white p-0.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CandidApp />
    </ErrorBoundary>
  );
}
