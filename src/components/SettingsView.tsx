import { useEffect, useState } from 'react';
import { Download, LogOut } from 'lucide-react';
import {
  clamp,
  displayWeightNumber,
  PROTOCOL_PRESETS,
  toKg,
  type FastingProtocol,
  type FastingSession,
  type ReminderSetting,
  type UserProfile,
  type WeightEntry,
  type WeightUnit,
} from '../types/fasting';

interface SettingsViewProps {
  profile: UserProfile;
  sessions: FastingSession[];
  weights: WeightEntry[];
  reminders: ReminderSetting[];
  isAuthenticated: boolean;
  authError: string | null;
  onSaveProfile: (updates: {
    displayName: string;
    defaultProtocol: FastingProtocol;
    customFastHours: number;
    startWeightKg: number;
    targetWeightKg: number;
    unit: WeightUnit;
  }) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  profile,
  sessions,
  weights,
  reminders,
  isAuthenticated,
  authError,
  onSaveProfile,
  onSignIn,
  onSignOut,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [defaultProtocol, setDefaultProtocol] = useState<FastingProtocol>(profile.defaultProtocol);
  const [customFastHours, setCustomFastHours] = useState(profile.customFastHours);
  const [unit, setUnit] = useState<WeightUnit>(profile.unit);
  const [startWeight, setStartWeight] = useState(
    String(displayWeightNumber(profile.startWeightKg, profile.unit))
  );
  const [targetWeight, setTargetWeight] = useState(
    String(displayWeightNumber(profile.targetWeightKg, profile.unit))
  );
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setDefaultProtocol(profile.defaultProtocol);
    setCustomFastHours(profile.customFastHours);
    setUnit(profile.unit);
    setStartWeight(String(displayWeightNumber(profile.startWeightKg, profile.unit)));
    setTargetWeight(String(displayWeightNumber(profile.targetWeightKg, profile.unit)));
  }, [profile]);

  const handleUnitChange = (next: WeightUnit) => {
    if (next === unit) return;
    const startKg = toKg(parseFloat(startWeight.replace(',', '.')) || profile.startWeightKg, unit);
    const targetKg = toKg(parseFloat(targetWeight.replace(',', '.')) || profile.targetWeightKg, unit);
    setUnit(next);
    setStartWeight(String(displayWeightNumber(startKg, next)));
    setTargetWeight(String(displayWeightNumber(targetKg, next)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const startKg = clamp(
      toKg(parseFloat(startWeight.replace(',', '.')) || profile.startWeightKg, unit),
      20,
      350
    );
    const targetKg = clamp(
      toKg(parseFloat(targetWeight.replace(',', '.')) || profile.targetWeightKg, unit),
      20,
      350
    );

    setSaving(true);
    setFeedback(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        defaultProtocol,
        customFastHours: clamp(Number(customFastHours), 1, 72),
        startWeightKg: startKg,
        targetWeightKg: targetKg,
        unit,
      });
      setFeedback('Préférences enregistrées.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      profile: {
        displayName: profile.displayName,
        defaultProtocol: profile.defaultProtocol,
        customFastHours: profile.customFastHours,
        startWeightKg: profile.startWeightKg,
        targetWeightKg: profile.targetWeightKg,
        unit: profile.unit,
      },
      sessions: sessions.map((s) => ({
        protocol: s.protocol,
        targetHours: s.targetHours,
        startTime: s.startTime.toISOString(),
        endTime: s.endTime ? s.endTime.toISOString() : null,
        status: s.status,
        durationMinutes: s.durationMinutes,
        note: s.note,
      })),
      weights: weights.map((w) => ({
        weightKg: w.weightKg,
        measuredAt: w.measuredAt.toISOString(),
        note: w.note,
      })),
      reminders: reminders.map((r) => ({
        title: r.title,
        type: r.type,
        timeOfDay: r.timeOfDay,
        daysOfWeek: r.daysOfWeek,
        message: r.message,
        enabled: r.enabled,
      })),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `candid-donnees-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="font-[var(--font-display)] text-2xl md:text-3xl font-medium tracking-tight text-[var(--color-ink)]">
          Réglages et objectifs
        </h1>
        <p className="text-sm text-[var(--color-muted)] mt-1">
          Personnalisez votre protocole par défaut et vos objectifs de poids.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8 space-y-5"
      >
        <label className="block">
          <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
            Prénom ou nom affiché
          </span>
          <input
            type="text"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Protocole par défaut
            </span>
            <select
              value={defaultProtocol}
              onChange={(e) => setDefaultProtocol(e.target.value as FastingProtocol)}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
            >
              {PROTOCOL_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} — {p.summary}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Durée personnalisée (h)
            </span>
            <input
              type="number"
              min={1}
              max={72}
              step={0.5}
              value={customFastHours}
              onChange={(e) => setCustomFastHours(Number(e.target.value))}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-sm tabular-nums text-[var(--color-ink)]"
            />
          </label>
        </div>

        <div>
          <span className="block text-sm font-medium text-[var(--color-ink)] mb-2">
            Unité de poids
          </span>
          <div className="inline-flex p-1 bg-[var(--color-subtle)] rounded-lg">
            {(['kg', 'lb'] as WeightUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitChange(u)}
                className={`min-h-[38px] px-5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  unit === u
                    ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Poids de départ ({unit})
            </span>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              required
              value={startWeight}
              onChange={(e) => setStartWeight(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-sm tabular-nums text-[var(--color-ink)]"
            />
          </label>

          <label className="block">
            <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Poids objectif ({unit})
            </span>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              required
              value={targetWeight}
              onChange={(e) => setTargetWeight(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-sm tabular-nums text-[var(--color-ink)]"
            />
          </label>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm text-[var(--color-sage)]">{feedback ?? ''}</span>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {saving ? 'Enregistrement...' : 'Sauvegarder'}
          </button>
        </div>
      </form>

      {/* Account & Optional Cloud Sync */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8 flex flex-col gap-5">
        <div>
          <h2 className="font-[var(--font-display)] text-lg font-medium text-[var(--color-ink)]">
            Compte et synchronisation
          </h2>
          {isAuthenticated ? (
            <p className="text-sm text-[var(--color-muted)] mt-1">
              Synchronisé avec votre compte Google · {profile.email}
            </p>
          ) : (
            <p className="text-sm text-[var(--color-muted)] mt-1 leading-relaxed">
              Vos données sont enregistrées localement sur cet appareil, sans compte requis. Connectez-vous avec Google uniquement si vous souhaitez sauvegarder et synchroniser votre historique entre plusieurs appareils.
            </p>
          )}
        </div>

        {authError && (
          <p className="text-sm text-[var(--color-danger)]" role="alert">
            {authError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--color-line)]">
          {!isAuthenticated ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                setSigningIn(true);
                try {
                  await onSignIn();
                } finally {
                  setSigningIn(false);
                }
              }}
              className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {signingIn ? 'Connexion...' : 'Se connecter avec Google'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Se déconnecter</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Exporter (JSON)</span>
          </button>
        </div>
      </section>
    </div>
  );
}
