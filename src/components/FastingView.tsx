import { useEffect, useMemo, useState } from 'react';
import { Check, Edit3, Play, Square, Trash2, X } from 'lucide-react';
import {
  clamp,
  FASTING_PHASES,
  formatDurationCompact,
  formatDurationHms,
  getPhaseForHours,
  getProtocolHours,
  PROTOCOL_PRESETS,
  type FastingProtocol,
  type FastingSession,
  type UserProfile,
} from '../types/fasting';

interface FastingViewProps {
  profile: UserProfile;
  sessions: FastingSession[];
  onStartFast: (params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note: string }) => Promise<void>;
  onUpdateActiveFast: (fastId: string, params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note: string }) => Promise<void>;
  onCompleteFast: (fastId: string, startTime: Date, endTime: Date, note: string) => Promise<void>;
  onDeleteFast: (fastId: string) => Promise<void>;
}

function toDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatHourShort(date: Date): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatDayHour(date: Date): string {
  const today = new Date();
  const isToday =
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  const time = formatHourShort(date);
  if (isToday) return `Auj. ${time}`;
  if (isYesterday) return `Hier ${time}`;
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${time}`;
}

export function FastingView({
  profile,
  sessions,
  onStartFast,
  onUpdateActiveFast,
  onCompleteFast,
  onDeleteFast,
}: FastingViewProps) {
  const activeFast = useMemo(
    () => sessions.find((s) => s.status === 'active') ?? null,
    [sessions]
  );
  const completedFasts = useMemo(
    () => sessions.filter((s) => s.status === 'completed'),
    [sessions]
  );

  const [now, setNow] = useState(() => Date.now());
  const [selectedProtocol, setSelectedProtocol] = useState<FastingProtocol>(
    activeFast?.protocol ?? profile.defaultProtocol
  );
  const [customHours, setCustomHours] = useState<number>(
    activeFast?.protocol === 'custom' ? activeFast.targetHours : profile.customFastHours
  );
  const [busy, setBusy] = useState(false);

  // Modal state for adjusting start time / note or ending fast
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editStartInput, setEditStartInput] = useState('');
  const [editNoteInput, setEditNoteInput] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [completeEndInput, setCompleteEndInput] = useState('');
  const [completeNoteInput, setCompleteNoteInput] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeFast) {
      setSelectedProtocol(activeFast.protocol);
      if (activeFast.protocol === 'custom') setCustomHours(activeFast.targetHours);
    } else {
      setSelectedProtocol(profile.defaultProtocol);
      setCustomHours(profile.customFastHours);
    }
  }, [activeFast?.id, activeFast?.protocol, activeFast?.targetHours, profile.defaultProtocol, profile.customFastHours]);

  const targetHours = activeFast
    ? activeFast.targetHours
    : getProtocolHours(selectedProtocol, customHours);
  const elapsedSeconds = activeFast
    ? Math.max(0, Math.floor((now - activeFast.startTime.getTime()) / 1000))
    : 0;
  const elapsedHours = elapsedSeconds / 3600;
  const targetSeconds = targetHours * 3600;
  const progressRatio = activeFast ? Math.min(1, elapsedSeconds / targetSeconds) : 0;
  const remainingSeconds = activeFast ? Math.max(0, targetSeconds - elapsedSeconds) : targetSeconds;
  const goalReached = activeFast ? elapsedSeconds >= targetSeconds : false;

  const estimatedEnd = activeFast
    ? new Date(activeFast.startTime.getTime() + targetSeconds * 1000)
    : new Date(now + targetSeconds * 1000);

  const currentPhase = activeFast ? getPhaseForHours(elapsedHours) : null;

  // SVG Ring math
  const radius = 122;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  // KPI metrics derived strictly from user's completed sessions
  const stats = useMemo(() => {
    const last7 = completedFasts.slice(0, 7);
    const avgMinutes =
      last7.length > 0
        ? Math.round(last7.reduce((sum, s) => sum + s.durationMinutes, 0) / last7.length)
        : 0;
    const goalMetCount = completedFasts.filter(
      (s) => s.durationMinutes >= s.targetHours * 60 - 1
    ).length;
    const totalHours = Math.round(
      completedFasts.reduce((sum, s) => sum + s.durationMinutes, 0) / 60
    );

    // Consecutive days streak
    const dayKeys = new Set(
      completedFasts.map((s) => {
        const d = s.endTime ?? s.startTime;
        return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      })
    );
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 365; i++) {
      const key = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
      if (dayKeys.has(key)) {
        streak++;
      } else if (i > 0) {
        break;
      }
      cursor.setDate(cursor.getDate() - 1);
    }

    return {
      streak,
      avgMinutes,
      goalRate:
        completedFasts.length > 0
          ? Math.round((goalMetCount / completedFasts.length) * 100)
          : 0,
      totalHours,
      completedCount: completedFasts.length,
    };
  }, [completedFasts]);

  const handleSelectProtocol = async (proto: FastingProtocol) => {
    setSelectedProtocol(proto);
    if (!activeFast) return;
    const nextHours = getProtocolHours(proto, customHours);
    setBusy(true);
    try {
      await onUpdateActiveFast(activeFast.id, {
        protocol: proto,
        targetHours: nextHours,
        startTime: activeFast.startTime,
        note: activeFast.note,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCustomHoursChange = async (value: number) => {
    const safe = clamp(value, 1, 72);
    setCustomHours(safe);
    if (activeFast && selectedProtocol === 'custom') {
      await onUpdateActiveFast(activeFast.id, {
        protocol: 'custom',
        targetHours: safe,
        startTime: activeFast.startTime,
        note: activeFast.note,
      });
    }
  };

  const handleStart = async () => {
    setBusy(true);
    try {
      await onStartFast({
        protocol: selectedProtocol,
        targetHours: getProtocolHours(selectedProtocol, customHours),
        startTime: new Date(),
        note: '',
      });
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = () => {
    if (!activeFast) return;
    setEditStartInput(toDateTimeLocal(activeFast.startTime));
    setEditNoteInput(activeFast.note);
    setEditError(null);
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFast) return;
    const parsed = new Date(editStartInput);
    if (Number.isNaN(parsed.getTime())) {
      setEditError('Date de début invalide.');
      return;
    }
    if (parsed.getTime() > Date.now() + 60000) {
      setEditError('L’heure de début ne peut pas être dans le futur.');
      return;
    }
    setBusy(true);
    try {
      await onUpdateActiveFast(activeFast.id, {
        protocol: activeFast.protocol,
        targetHours: activeFast.targetHours,
        startTime: parsed,
        note: editNoteInput,
      });
      setEditModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const openCompleteModal = () => {
    if (!activeFast) return;
    setCompleteEndInput(toDateTimeLocal(new Date()));
    setCompleteNoteInput(activeFast.note);
    setCompleteModalOpen(true);
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFast) return;
    const parsed = new Date(completeEndInput);
    const endTime = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    setBusy(true);
    try {
      await onCompleteFast(activeFast.id, activeFast.startTime, endTime, completeNoteInput);
      setCompleteModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Split: Focal Timer + Physiological Phases */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Main Timer Card */}
        <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-6">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl md:text-3xl font-medium tracking-tight text-[var(--color-ink)]">
                {activeFast ? 'Jeûne en cours' : 'Prêt à démarrer'}
              </h1>
              <p className="text-sm text-[var(--color-muted)] mt-1">
                {activeFast
                  ? `Protocole ${activeFast.protocol === 'custom' ? `${activeFast.targetHours} h` : activeFast.protocol} · Début ${formatDayHour(activeFast.startTime)}`
                  : `Choisissez votre fenêtre avant de lancer le suivi`}
              </p>
            </div>
            {activeFast && (
              <span className="text-sm font-medium text-[var(--color-sage)] tabular-nums">
                {Math.round(progressRatio * 100)} %
              </span>
            )}
          </div>

          {/* Protocol segmented buttons */}
          <div
            role="group"
            aria-label="Protocole de jeûne"
            className="flex flex-wrap items-center gap-1 p-1 bg-[var(--color-subtle)] rounded-xl mb-6"
          >
            {PROTOCOL_PRESETS.map((preset) => {
              const active = selectedProtocol === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSelectProtocol(preset.id)}
                  className={`flex-1 min-w-[54px] min-h-[38px] px-2.5 py-1.5 text-xs md:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {selectedProtocol === 'custom' && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 mb-6 rounded-xl bg-[var(--color-subtle)]">
              <label htmlFor="custom-hours-input" className="text-sm text-[var(--color-ink)] font-medium">
                Durée cible personnalisée
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="custom-hours-input"
                  type="number"
                  min={1}
                  max={72}
                  step={0.5}
                  value={customHours}
                  onChange={(e) => handleCustomHoursChange(Number(e.target.value))}
                  className="w-20 min-h-[38px] px-2.5 text-center rounded-lg border border-[var(--color-line)] bg-white font-mono text-sm tabular-nums"
                />
                <span className="text-sm text-[var(--color-muted)]">h</span>
              </div>
            </div>
          )}

          {/* Circular Progress Ring */}
          <div className="flex flex-col items-center justify-center my-2">
            <div className="relative w-[280px] h-[280px] flex items-center justify-center">
              <svg
                className="w-full h-full -rotate-90"
                viewBox="0 0 280 280"
                aria-hidden="true"
              >
                <circle
                  cx="140"
                  cy="140"
                  r={radius}
                  fill="none"
                  stroke="#e8ece7"
                  strokeWidth="12"
                />
                <circle
                  cx="140"
                  cy="140"
                  r={radius}
                  fill="none"
                  stroke={goalReached ? '#2f5a46' : activeFast ? '#4e8068' : '#cfd6ce'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300 ease-out"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-xs font-medium text-[var(--color-muted)] mb-1">
                  {activeFast
                    ? goalReached
                      ? 'Objectif atteint · Durée écoulée'
                      : 'Temps écoulé'
                    : 'Objectif sélectionné'}
                </span>
                <span className="font-mono text-[2.35rem] leading-none font-medium tracking-tight text-[var(--color-ink)] tabular-nums">
                  {activeFast ? formatDurationHms(elapsedSeconds) : formatDurationHms(targetSeconds)}
                </span>
                <span className="text-xs text-[var(--color-muted)] mt-2.5 tabular-nums">
                  {activeFast
                    ? goalReached
                      ? `Cible de ${targetHours} h dépassée`
                      : `Reste ${formatDurationCompact(remainingSeconds / 60)}`
                    : `Fin estimée : ${formatDayHour(estimatedEnd)}`}
                </span>
              </div>
            </div>

            {activeFast && currentPhase && (
              <div className="text-center max-w-md mt-3">
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  {currentPhase.title}
                </p>
                <p className="text-xs md:text-sm text-[var(--color-muted)] mt-1 leading-relaxed">
                  {currentPhase.description}
                </p>
              </div>
            )}
          </div>

          {/* Primary & Secondary Timer Controls */}
          <div className="mt-7 pt-5 border-t border-[var(--color-line)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="text-sm text-[var(--color-muted)] flex items-center gap-3 tabular-nums">
              {activeFast ? (
                <>
                  <span>Début {formatHourShort(activeFast.startTime)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Fin cible {formatDayHour(estimatedEnd)}</span>
                </>
              ) : (
                <span>
                  {PROTOCOL_PRESETS.find((p) => p.id === selectedProtocol)?.summary ?? 'Fenêtre personnalisée'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {activeFast ? (
                <>
                  <button
                    type="button"
                    onClick={openEditModal}
                    disabled={busy}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" aria-hidden="true" />
                    <span>Ajuster</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCompleteModal}
                    disabled={busy}
                    className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Terminer</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={busy}
                  className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>{busy ? 'Démarrage...' : 'Démarrer le jeûne'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Physiological Stages */}
        <div className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8 flex flex-col justify-between">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)] mb-1">
              Étapes physiologiques
            </h2>
            <p className="text-sm text-[var(--color-muted)] mb-6">
              Repères généraux de votre progression heure par heure.
            </p>

            <ol className="divide-y divide-[var(--color-line)]">
              {FASTING_PHASES.map((phase) => {
                const reached = activeFast ? elapsedHours >= phase.minHours : false;
                const isCurrent =
                  activeFast &&
                  elapsedHours >= phase.minHours &&
                  (phase.maxHours === null || elapsedHours < phase.maxHours);

                return (
                  <li key={phase.minHours} className="py-4 first:pt-0 last:pb-0 flex items-start gap-4">
                    <span
                      className={`mt-0.5 w-6 h-6 rounded-full shrink-0 flex items-center justify-center font-mono text-xs tabular-nums ${
                        isCurrent
                          ? 'bg-[var(--color-sage)] text-white'
                          : reached
                          ? 'bg-[var(--color-sage-soft)] text-[var(--color-sage)]'
                          : 'bg-[var(--color-subtle)] text-[var(--color-muted)]'
                      }`}
                    >
                      {reached && !isCurrent ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        `${phase.minHours}`
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          className={`text-sm font-medium ${
                            isCurrent ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink)]/85'
                          }`}
                        >
                          {phase.title}
                        </p>
                        <span className="font-mono text-xs text-[var(--color-muted)] tabular-nums shrink-0">
                          {phase.maxHours === null
                            ? `${phase.minHours} h+`
                            : `${phase.minHours}–${phase.maxHours} h`}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-muted)] mt-1 leading-relaxed">
                        {phase.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* Full-width 4-metric KPI strip below hero split */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
        <div className="p-5 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">Série actuelle</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.streak} j
          </p>
        </div>
        <div className="p-5 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Moyenne (7 derniers)</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.avgMinutes > 0 ? formatDurationCompact(stats.avgMinutes) : '—'}
          </p>
        </div>
        <div className="p-5 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">Objectifs atteints</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.completedCount > 0 ? `${stats.goalRate} %` : '—'}
          </p>
        </div>
        <div className="p-5 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Total cumulé</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.totalHours} h
          </p>
        </div>
      </section>

      {/* Recent Fasting Sessions History */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
              Historique récent
            </h2>
            <p className="text-sm text-[var(--color-muted)] mt-0.5">
              Vos sessions terminées, enregistrées de manière chronologique.
            </p>
          </div>
          <span className="text-xs text-[var(--color-muted)] tabular-nums shrink-0">
            {completedFasts.length} session{completedFasts.length > 1 ? 's' : ''}
          </span>
        </div>

        {completedFasts.length === 0 ? (
          <div className="py-10 text-center border-t border-[var(--color-line)]">
            <p className="text-sm text-[var(--color-muted)] mb-4">
              Aucune session terminée pour l’instant. Lancez votre premier jeûne pour voir votre historique apparaître ici.
            </p>
            {!activeFast && (
              <button
                type="button"
                onClick={handleStart}
                className="min-h-[42px] px-5 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors cursor-pointer"
              >
                Démarrer maintenant
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-sm border-collapse min-w-[520px]">
              <thead>
                <tr className="border-b border-[var(--color-line)] text-left text-xs font-medium text-[var(--color-muted)]">
                  <th className="pb-3 pr-4">Date</th>
                  <th className="pb-3 pr-4">Protocole</th>
                  <th className="pb-3 pr-4">Fenêtre</th>
                  <th className="pb-3 pr-4">Note</th>
                  <th className="pb-3 pr-2 text-right">Durée</th>
                  <th className="pb-3 w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-line)]">
                {completedFasts.slice(0, 15).map((fast) => {
                  const met = fast.durationMinutes >= fast.targetHours * 60 - 1;
                  return (
                    <tr key={fast.id} className="hover:bg-[var(--color-canvas)]/70 transition-colors">
                      <td className="py-3.5 pr-4 font-medium text-[var(--color-ink)] whitespace-nowrap">
                        {fast.startTime.toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </td>
                      <td className="py-3.5 pr-4 text-[var(--color-muted)] whitespace-nowrap">
                        {fast.protocol === 'custom' ? `${fast.targetHours} h` : fast.protocol}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{met ? 'Atteint' : 'Partiel'}</span>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-[var(--color-muted)] tabular-nums whitespace-nowrap">
                        {formatHourShort(fast.startTime)} →{' '}
                        {fast.endTime ? formatHourShort(fast.endTime) : '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-[var(--color-muted)] max-w-[200px] truncate">
                        {fast.note || '—'}
                      </td>
                      <td className="py-3.5 pr-2 text-right font-mono font-medium text-[var(--color-ink)] tabular-nums whitespace-nowrap">
                        {formatDurationCompact(fast.durationMinutes)}
                      </td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteFast(fast.id)}
                          aria-label="Supprimer cette session"
                          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit Active Fast Modal */}
      {editModalOpen && activeFast && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditModalOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-5">
              <h3 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
                Ajuster le jeûne en cours
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Heure de début
                </span>
                <input
                  type="datetime-local"
                  required
                  value={editStartInput}
                  onChange={(e) => setEditStartInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Ressenti / note
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editNoteInput}
                  onChange={(e) => setEditNoteInput(e.target.value)}
                  placeholder="Ex. énergie stable, bien hydraté..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              {editError && <p className="text-sm text-[var(--color-danger)]">{editError}</p>}

              <div className="flex items-center justify-between pt-2 gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    setEditModalOpen(false);
                    await onDeleteFast(activeFast.id);
                  }}
                  className="min-h-[42px] px-3 py-2 text-sm font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] rounded-lg transition-colors cursor-pointer"
                >
                  Annuler le jeûne
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                  >
                    Fermer
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[42px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Fast Modal */}
      {completeModalOpen && activeFast && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setCompleteModalOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 mb-5">
              <h3 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
                Terminer la session
              </h3>
              <button
                type="button"
                onClick={() => setCompleteModalOpen(false)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmComplete} className="space-y-4">
              <p className="text-sm text-[var(--color-muted)]">
                Durée enregistrée :{' '}
                <strong className="font-mono text-[var(--color-ink)] tabular-nums">
                  {formatDurationCompact(elapsedSeconds / 60)}
                </strong>
                . Vérifiez l’heure de fin avant de valider.
              </p>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Heure de fin
                </span>
                <input
                  type="datetime-local"
                  required
                  value={completeEndInput}
                  onChange={(e) => setCompleteEndInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Note de bilan (facultatif)
                </span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={completeNoteInput}
                  onChange={(e) => setCompleteNoteInput(e.target.value)}
                  placeholder="Ex. reprise douce avec protéines et légumes"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                >
                  Continuer le jeûne
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                >
                  Valider et enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
