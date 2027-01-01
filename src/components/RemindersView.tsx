import { useState } from 'react';
import { Bell, BellOff, Edit3, Plus, Trash2, X } from 'lucide-react';
import {
  formatDaysLabel,
  REMINDER_TYPES,
  WEEKDAYS_SHORT,
  type ReminderSetting,
  type ReminderType,
} from '../types/fasting';

interface RemindersViewProps {
  reminders: ReminderSetting[];
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onTestReminder: (title: string, message: string) => void;
  onAddReminder: (params: {
    title: string;
    type: ReminderType;
    timeOfDay: string;
    daysOfWeek: number[];
    message: string;
    enabled: boolean;
  }) => Promise<void>;
  onUpdateReminder: (
    id: string,
    params: {
      title: string;
      type: ReminderType;
      timeOfDay: string;
      daysOfWeek: number[];
      message: string;
      enabled: boolean;
    }
  ) => Promise<void>;
  onToggleReminder: (id: string, enabled: boolean) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onSeedDefaults: () => Promise<void>;
}

export function RemindersView({
  reminders,
  notificationPermission,
  onRequestNotificationPermission,
  onTestReminder,
  onAddReminder,
  onUpdateReminder,
  onToggleReminder,
  onDeleteReminder,
  onSeedDefaults,
}: RemindersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ReminderSetting | null>(null);
  const [type, setType] = useState<ReminderType>('start_fast');
  const [title, setTitle] = useState('Début de la fenêtre de jeûne');
  const [timeOfDay, setTimeOfDay] = useState('20:00');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5, 6, 0]);
  const [message, setMessage] = useState(
    'Il est temps de lancer votre minuteur et de boire un grand verre d’eau.'
  );
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const openCreateModal = () => {
    const preset = REMINDER_TYPES[0];
    setEditing(null);
    setType(preset.id);
    setTitle(preset.defaultTitle);
    setTimeOfDay('20:00');
    setDaysOfWeek([1, 2, 3, 4, 5, 6, 0]);
    setMessage(preset.defaultMessage);
    setModalOpen(true);
  };

  const openEditModal = (rem: ReminderSetting) => {
    setEditing(rem);
    setType(rem.type);
    setTitle(rem.title);
    setTimeOfDay(rem.timeOfDay);
    setDaysOfWeek(rem.daysOfWeek.length > 0 ? rem.daysOfWeek : [1, 2, 3, 4, 5, 6, 0]);
    setMessage(rem.message);
    setModalOpen(true);
  };

  const handleTypeChange = (next: ReminderType) => {
    setType(next);
    if (!editing) {
      const preset = REMINDER_TYPES.find((t) => t.id === next);
      if (preset) {
        setTitle(preset.defaultTitle);
        setMessage(preset.defaultMessage);
      }
    }
  };

  const toggleDay = (dayValue: number) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(dayValue)) {
        return prev.length === 1 ? prev : prev.filter((d) => d !== dayValue);
      }
      return [...prev, dayValue];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title: title.trim() || 'Rappel',
        type,
        timeOfDay,
        daysOfWeek,
        message: message.trim(),
        enabled: editing ? editing.enabled : true,
      };
      if (editing) {
        await onUpdateReminder(editing.id, payload);
      } else {
        await onAddReminder(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedDefaults();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl md:text-3xl font-medium tracking-tight text-[var(--color-ink)]">
            Rappels personnalisés
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-1">
            Programmez vos alertes de début, fin de jeûne, hydratation et pesée.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nouveau rappel</span>
        </button>
      </div>

      {/* Browser notification status strip */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          {notificationPermission === 'granted' ? (
            <Bell className="w-5 h-5 text-[var(--color-sage)] mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <BellOff className="w-5 h-5 text-[var(--color-muted)] mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-medium text-[var(--color-ink)]">
              {notificationPermission === 'granted'
                ? 'Notifications du navigateur activées'
                : notificationPermission === 'denied'
                ? 'Notifications bloquées par le navigateur'
                : notificationPermission === 'unsupported'
                ? 'Alertes intégrées actives dans l’application'
                : 'Activer les alertes du navigateur'}
            </p>
            <p className="text-xs text-[var(--color-muted)] mt-0.5 leading-relaxed">
              {notificationPermission === 'granted'
                ? 'Vous recevrez une notification à l’heure choisie lorsque l’application est ouverte.'
                : notificationPermission === 'denied'
                ? 'Les rappels s’afficheront tout de même en bannière dans Candid. Vous pouvez réautoriser les alertes dans les paramètres du navigateur.'
                : 'Recevez un rappel discret en plus des bannières intégrées lorsque vous gardez Candid ouvert.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={onRequestNotificationPermission}
              className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              Autoriser
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onTestReminder(
                'Rappel Candid',
                'Vos notifications personnalisées fonctionnent correctement.'
              )
            }
            className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors whitespace-nowrap cursor-pointer"
          >
            Tester
          </button>
        </div>
      </section>

      {/* Reminders List */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8">
        {reminders.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-[var(--color-muted)] mb-5 max-w-md mx-auto">
              Vous n’avez pas encore de rappel programmé. Ajoutez une routine classique 16:8 en un clic ou créez votre propre horaire.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeed}
                className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {seeding ? 'Ajout en cours...' : 'Ajouter la routine 16:8 recommandée'}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Créer manuellement
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--color-line)]">
            {reminders.map((rem) => {
              const typeLabel =
                REMINDER_TYPES.find((t) => t.id === rem.type)?.label ?? 'Rappel';
              return (
                <li
                  key={rem.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <span
                      className={`font-mono text-2xl font-medium tabular-nums shrink-0 ${
                        rem.enabled ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]/60'
                      }`}
                    >
                      {rem.timeOfDay}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          rem.enabled ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'
                        }`}
                      >
                        {rem.title}
                      </p>
                      <p className="text-xs text-[var(--color-muted)] mt-0.5">
                        {typeLabel}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatDaysLabel(rem.daysOfWeek)}
                      </p>
                      {rem.message && (
                        <p className="text-xs text-[var(--color-muted)]/85 mt-1 max-w-xl">
                          {rem.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.enabled}
                      aria-label={rem.enabled ? 'Désactiver le rappel' : 'Activer le rappel'}
                      onClick={() => onToggleReminder(rem.id, !rem.enabled)}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                          rem.enabled ? 'bg-[var(--color-sage)]' : 'bg-[var(--color-line)]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                            rem.enabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(rem)}
                      aria-label="Modifier le rappel"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label="Supprimer le rappel"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Add / Edit Reminder Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full md:max-w-lg bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
                {editing ? 'Modifier le rappel' : 'Nouveau rappel'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                    Type
                  </span>
                  <select
                    value={type}
                    onChange={(e) => handleTypeChange(e.target.value as ReminderType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                  >
                    {REMINDER_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                    Heure
                  </span>
                  <input
                    type="time"
                    required
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-base tabular-nums text-[var(--color-ink)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Titre
                </span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              <div>
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-2">
                  Jours actifs
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAYS_SHORT.map((d) => {
                    const selected = daysOfWeek.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => toggleDay(d.value)}
                        aria-pressed={selected}
                        aria-label={d.full}
                        className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[var(--color-sage)] text-white'
                            : 'bg-[var(--color-subtle)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Message (facultatif)
                </span>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
