import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Edit3, Play, Plus, Square, Trash2, X } from 'lucide-react';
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
  onStartFast: (params: {
    protocol: FastingProtocol;
    targetHours: number;
    startTime: Date;
    note: string;
  }) => Promise<void>;
  onUpdateActiveFast: (
    fastId: string,
    params: { protocol: FastingProtocol; targetHours: number; startTime: Date; note: string }
  ) => Promise<void>;
  onCompleteFast: (fastId: string, startTime: Date, endTime: Date, note: string) => Promise<void>;
  onLogCompletedFast: (params: {
    protocol: FastingProtocol;
    targetHours: number;
    startTime: Date;
    endTime: Date;
    note: string;
  }) => Promise<void>;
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

function getYesterdayAt20(): Date {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(20, 0, 0, 0);
  return d;
}

export function FastingView({
  profile,
  sessions,
  onStartFast,
  onUpdateActiveFast,
  onCompleteFast,
  onLogCompletedFast,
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

  // Retroactive start modal ("Déjà commencé ?")
  const [startEarlierOpen, setStartEarlierOpen] = useState(false);
  const [earlierStartInput, setEarlierStartInput] = useState('');
  const [earlierError, setEarlierError] = useState<string | null>(null);

  // Direct log past fast modal
  const [logPastOpen, setLogPastOpen] = useState(false);
  const [pastStartInput, setPastStartInput] = useState('');
  const [pastEndInput, setPastEndInput] = useState('');
  const [pastNoteInput, setPastNoteInput] = useState('');
  const [pastError, setPastError] = useState<string | null>(null);

  // Edit active fast modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editStartInput, setEditStartInput] = useState('');
  const [editNoteInput, setEditNoteInput] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Complete fast modal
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
  }, [
    activeFast?.id,
    activeFast?.protocol,
    activeFast?.targetHours,
    profile.defaultProtocol,
    profile.customFastHours,
  ]);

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

  // SVG Ring math (single viewBox, scales smoothly between mobile 236px and desktop 276px)
  const radius = 118;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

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

  const handleStart = async (startTime = new Date()) => {
    setBusy(true);
    try {
      await onStartFast({
        protocol: selectedProtocol,
        targetHours: getProtocolHours(selectedProtocol, customHours),
        startTime,
        note: '',
      });
    } finally {
      setBusy(false);
    }
  };

  const openStartEarlier = () => {
    setEarlierStartInput(toDateTimeLocal(getYesterdayAt20()));
    setEarlierError(null);
    setStartEarlierOpen(true);
  };

  const handleConfirmStartEarlier = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = new Date(earlierStartInput);
    if (Number.isNaN(parsed.getTime())) {
      setEarlierError('Veuillez choisir une heure valide.');
      return;
    }
    if (parsed.getTime() > Date.now() + 60000) {
      setEarlierError('L’heure de début ne peut pas être dans le futur.');
      return;
    }
    await handleStart(parsed);
    setStartEarlierOpen(false);
  };

  const openLogPast = () => {
    const end = new Date();
    const start = new Date(end.getTime() - targetHours * 3600000);
    setPastStartInput(toDateTimeLocal(start));
    setPastEndInput(toDateTimeLocal(end));
    setPastNoteInput('');
    setPastError(null);
    setLogPastOpen(true);
  };

  const handleConfirmLogPast = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(pastStartInput);
    const end = new Date(pastEndInput);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setPastError('Dates invalides.');
      return;
    }
    if (end.getTime() <= start.getTime()) {
      setPastError('La fin doit être après le début.');
      return;
    }
    if (end.getTime() - start.getTime() > 7 * 86400000) {
      setPastError('La durée maximale est de 7 jours.');
      return;
    }
    setBusy(true);
    try {
      await onLogCompletedFast({
        protocol: selectedProtocol,
        targetHours: getProtocolHours(selectedProtocol, customHours),
        startTime: start,
        endTime: end,
        note: pastNoteInput,
      });
      setLogPastOpen(false);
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
    <div className="space-y-6 md:space-y-8">
      {/* Top Split: Mobile-First Focal Timer + Quick Action Above the Fold */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-5 md:p-8 flex flex-col justify-between">
          {/* Compact Title Row */}
          <div className="flex items-baseline justify-between gap-3 mb-4 md:mb-5">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl md:text-3xl font-medium tracking-tight text-[var(--color-ink)]">
                {activeFast ? 'Jeûne en cours' : 'Nouveau jeûne'}
              </h1>
              <p className="text-xs md:text-sm text-[var(--color-muted)] mt-0.5 tabular-nums">
                {activeFast
                  ? `${activeFast.protocol === 'custom' ? `${activeFast.targetHours} h` : activeFast.protocol} · Début ${formatDayHour(activeFast.startTime)}`
                  : `Fin estimée : ${formatDayHour(estimatedEnd)}`}
              </p>
            </div>
            {activeFast && (
              <span className="font-mono text-sm font-medium text-[var(--color-sage)] tabular-nums shrink-0">
                {Math.round(progressRatio * 100)} %
              </span>
            )}
          </div>

          {/* Single-row horizontal protocol strip (no wrapping clutter on phones) */}
          <div
            role="group"
            aria-label="Protocole de jeûne"
            className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 p-1 bg-[var(--color-subtle)] rounded-xl mb-4 md:mb-6"
          >
            {PROTOCOL_PRESETS.map((preset) => {
              const active = selectedProtocol === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSelectProtocol(preset.id)}
                  className={`flex-1 min-w-[58px] min-h-[40px] px-2.5 py-1.5 text-xs md:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 mb-4 rounded-xl bg-[var(--color-subtle)]">
              <label
                htmlFor="custom-hours-input"
                className="text-sm text-[var(--color-ink)] font-medium"
              >
                Durée cible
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
                  className="w-20 min-h-[40px] px-2.5 text-center rounded-lg border border-[var(--color-line)] bg-white font-mono text-sm tabular-nums"
                />
                <span className="text-sm text-[var(--color-muted)]">h</span>
              </div>
            </div>
          )}

          {/* Clean Circular Timer Ring */}
          <div className="flex flex-col items-center justify-center my-1 md:my-2">
            <div className="relative w-[228px] h-[228px] sm:w-[260px] sm:h-[260px] md:w-[276px] md:h-[276px] flex items-center justify-center">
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
                  stroke="#e9ede8"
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

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
                <span className="text-xs font-medium text-[var(--color-muted)] mb-1">
                  {activeFast
                    ? goalReached
                      ? 'Objectif atteint'
                      : 'Temps écoulé'
                    : 'Objectif choisi'}
                </span>
                <span className="font-mono text-[2.1rem] sm:text-[2.35rem] leading-none font-medium tracking-tight text-[var(--color-ink)] tabular-nums">
                  {activeFast ? formatDurationHms(elapsedSeconds) : formatDurationHms(targetSeconds)}
                </span>
                <span className="text-xs text-[var(--color-muted)] mt-2 tabular-nums">
                  {activeFast
                    ? goalReached
                      ? `Cible de ${targetHours} h dépassée`
                      : `Reste ${formatDurationCompact(remainingSeconds / 60)}`
                    : `Fin cible ${formatDayHour(estimatedEnd)}`}
                </span>
              </div>
            </div>

            {activeFast && currentPhase && (
              <p className="text-xs md:text-sm text-[var(--color-muted)] text-center mt-2 max-w-md leading-relaxed">
                <span className="font-medium text-[var(--color-ink)]">{currentPhase.title}</span>
                {' · '}
                {currentPhase.description}
              </p>
            )}
          </div>

          {/* Primary One-Tap Thumb-Friendly Action Area */}
          <div className="mt-5 md:mt-6 pt-4 border-t border-[var(--color-line)] space-y-3">
            {activeFast ? (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={openCompleteModal}
                  disabled={busy}
                  className="flex-1 min-h-[50px] px-5 py-3 text-sm md:text-base font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Terminer et enregistrer</span>
                </button>
                <button
                  type="button"
                  onClick={openEditModal}
                  disabled={busy}
                  className="sm:w-auto min-h-[50px] px-4 py-3 text-sm font-medium rounded-xl border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                  <span>Ajuster</span>
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleStart()}
                  disabled={busy}
                  className="w-full min-h-[52px] px-6 py-3 text-base font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2.5 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>{busy ? 'Démarrage...' : 'Démarrer le jeûne'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={openStartEarlier}
                    disabled={busy}
                    className="min-h-[44px] px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                    <span>Déjà commencé ?</span>
                  </button>
                  <button
                    type="button"
                    onClick={openLogPast}
                    disabled={busy}
                    className="min-h-[44px] px-3 py-2 text-xs sm:text-sm font-medium rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--color-muted)] shrink-0" aria-hidden="true" />
                    <span>Jeûne passé</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Column on Desktop / Below Timer on Mobile: Physiological Stages */}
        <div className="lg:col-span-5 bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-5 md:p-8 flex flex-col justify-between">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)] mb-1">
              Étapes physiologiques
            </h2>
            <p className="text-xs md:text-sm text-[var(--color-muted)] mb-5">
              Repères généraux de progression heure par heure.
            </p>

            <ol className="divide-y divide-[var(--color-line)]">
              {FASTING_PHASES.map((phase) => {
                const reached = activeFast ? elapsedHours >= phase.minHours : false;
                const isCurrent =
                  activeFast &&
                  elapsedHours >= phase.minHours &&
                  (phase.maxHours === null || elapsedHours < phase.maxHours);

                return (
                  <li
                    key={phase.minHours}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5"
                  >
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
                      <p className="text-xs text-[var(--color-muted)] mt-0.5 leading-relaxed">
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

      {/* Full-width 4-metric KPI strip */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
        <div className="p-4 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">Série actuelle</p>
          <p className="font-mono text-xl md:text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.streak} j
          </p>
        </div>
        <div className="p-4 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Moyenne (7 derniers)</p>
          <p className="font-mono text-xl md:text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.avgMinutes > 0 ? formatDurationCompact(stats.avgMinutes) : '—'}
          </p>
        </div>
        <div className="p-4 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">Objectifs atteints</p>
          <p className="font-mono text-xl md:text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.completedCount > 0 ? `${stats.goalRate} %` : '—'}
          </p>
        </div>
        <div className="p-4 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Total cumulé</p>
          <p className="font-mono text-xl md:text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {stats.totalHours} h
          </p>
        </div>
      </section>

      {/* Recent Fasting Sessions History (stacked tap rows on mobile, table on desktop) */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-5 md:p-8">
        <div className="flex items-baseline justify-between gap-4 mb-4 md:mb-5">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
              Historique récent
            </h2>
            <p className="text-xs md:text-sm text-[var(--color-muted)] mt-0.5">
              Vos dernières sessions enregistrées.
            </p>
          </div>
          <button
            type="button"
            onClick={openLogPast}
            className="text-xs md:text-sm font-medium text-[var(--color-sage)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ajouter une session
          </button>
        </div>

        {completedFasts.length === 0 ? (
          <div className="py-8 text-center border-t border-[var(--color-line)]">
            <p className="text-sm text-[var(--color-muted)] mb-4">
              Aucune session terminée pour l’instant.
            </p>
            {!activeFast && (
              <button
                type="button"
                onClick={() => handleStart()}
                className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-xl border border-[var(--color-line)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors cursor-pointer"
              >
                Lancer mon premier jeûne
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile compact rows */}
            <ul className="md:hidden divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
              {completedFasts.slice(0, 15).map((fast) => {
                const met = fast.durationMinutes >= fast.targetHours * 60 - 1;
                return (
                  <li key={fast.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        {fast.startTime.toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                        })}
                        <span className="mx-1.5 text-[var(--color-muted)]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatDurationCompact(fast.durationMinutes)}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-muted)] mt-0.5 truncate tabular-nums">
                        {fast.protocol === 'custom' ? `${fast.targetHours} h` : fast.protocol}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {formatHourShort(fast.startTime)} →{' '}
                        {fast.endTime ? formatHourShort(fast.endTime) : '—'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {met ? 'Atteint' : 'Partiel'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteFast(fast.id)}
                      aria-label="Supprimer cette session"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--color-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm border-collapse">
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
          </>
        )}
      </section>

      {/* Modal: "Déjà commencé ?" (quick start from earlier time) */}
      {startEarlierOpen && !activeFast && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setStartEarlierOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 bg-[var(--color-line)] rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
                Quand avez-vous commencé ?
              </h3>
              <button
                type="button"
                onClick={() => setStartEarlierOpen(false)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              {[
                { label: 'Il y a 1 h', fn: () => new Date(Date.now() - 3600000) },
                { label: 'Il y a 4 h', fn: () => new Date(Date.now() - 4 * 3600000) },
                { label: 'Hier 20h', fn: getYesterdayAt20 },
              ].map((shortcut) => (
                <button
                  key={shortcut.label}
                  type="button"
                  onClick={() => setEarlierStartInput(toDateTimeLocal(shortcut.fn()))}
                  className="min-h-[42px] px-2 text-xs font-medium rounded-lg bg-[var(--color-subtle)] text-[var(--color-ink)] hover:bg-[var(--color-line)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {shortcut.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleConfirmStartEarlier} className="space-y-4">
              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Date et heure de début
                </span>
                <input
                  type="datetime-local"
                  required
                  value={earlierStartInput}
                  onChange={(e) => setEarlierStartInput(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
                />
              </label>

              {earlierError && <p className="text-sm text-[var(--color-danger)]">{earlierError}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStartEarlierOpen(false)}
                  className="min-h-[46px] px-4 text-sm font-medium rounded-xl text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] px-5 text-sm font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                >
                  Lancer depuis cette heure
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Log a completed past fast directly */}
      {logPastOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setLogPastOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 bg-[var(--color-line)] rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
                Enregistrer un jeûne passé
              </h3>
              <button
                type="button"
                onClick={() => setLogPastOpen(false)}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmLogPast} className="space-y-4">
              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Début du jeûne
                </span>
                <input
                  type="datetime-local"
                  required
                  value={pastStartInput}
                  onChange={(e) => setPastStartInput(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Fin du jeûne
                </span>
                <input
                  type="datetime-local"
                  required
                  value={pastEndInput}
                  onChange={(e) => setPastEndInput(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                  Note (facultatif)
                </span>
                <input
                  type="text"
                  maxLength={500}
                  value={pastNoteInput}
                  onChange={(e) => setPastNoteInput(e.target.value)}
                  placeholder="Ex. très bonne forme au réveil"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              {pastError && <p className="text-sm text-[var(--color-danger)]">{pastError}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setLogPastOpen(false)}
                  className="min-h-[46px] px-4 text-sm font-medium rounded-xl text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] px-5 text-sm font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Active Fast */}
      {editModalOpen && activeFast && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditModalOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 bg-[var(--color-line)] rounded-full mx-auto mb-4" />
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
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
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
                  className="min-h-[44px] px-3 py-2 text-sm font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] rounded-xl transition-colors cursor-pointer"
                >
                  Annuler le jeûne
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-xl text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                  >
                    Fermer
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Complete Active Fast */}
      {completeModalOpen && activeFast && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setCompleteModalOpen(false)}
        >
          <div
            className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="md:hidden w-10 h-1 bg-[var(--color-line)] rounded-full mx-auto mb-4" />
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
                .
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
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] tabular-nums"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)]"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCompleteModalOpen(false)}
                  className="min-h-[46px] px-4 py-2 text-sm font-medium rounded-xl text-[var(--color-muted)] hover:bg-[var(--color-subtle)] cursor-pointer"
                >
                  Continuer
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] px-5 py-2 text-sm font-medium rounded-xl bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] cursor-pointer"
                >
                  Valider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
