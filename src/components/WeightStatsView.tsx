import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import {
  displayWeightNumber,
  formatWeight,
  type FastingSession,
  type UserProfile,
  type WeightEntry,
} from '../types/fasting';

type RangeFilter = '7d' | '30d' | '90d' | 'all';

interface WeightStatsViewProps {
  profile: UserProfile;
  weights: WeightEntry[];
  sessions: FastingSession[];
  onAddWeight: () => void;
  onEditWeight: (entry: WeightEntry) => void;
  onDeleteWeight: (id: string) => Promise<void>;
}

const RANGE_OPTIONS: { id: RangeFilter; label: string }[] = [
  { id: '7d', label: '7 j' },
  { id: '30d', label: '30 j' },
  { id: '90d', label: '90 j' },
  { id: 'all', label: 'Tout' },
];

export function WeightStatsView({
  profile,
  weights,
  sessions,
  onAddWeight,
  onEditWeight,
  onDeleteWeight,
}: WeightStatsViewProps) {
  const [range, setRange] = useState<RangeFilter>('30d');
  const unit = profile.unit;

  const sortedAsc = useMemo(
    () => [...weights].sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime()),
    [weights]
  );

  const filteredAsc = useMemo(() => {
    if (range === 'all') return sortedAsc;
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 86400000;
    return sortedAsc.filter((w) => w.measuredAt.getTime() >= cutoff);
  }, [sortedAsc, range]);

  const weightChartData = useMemo(
    () =>
      filteredAsc.map((w) => ({
        dateLabel: w.measuredAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
        value: displayWeightNumber(w.weightKg, unit),
        note: w.note,
      })),
    [filteredAsc, unit]
  );

  const targetDisplay = displayWeightNumber(profile.targetWeightKg, unit);

  const kpis = useMemo(() => {
    const latestKg = weights.length > 0 ? weights[0].weightKg : profile.startWeightKg;
    const baselineKg =
      sortedAsc.length > 1 ? sortedAsc[0].weightKg : profile.startWeightKg;
    const deltaKg = latestKg - baselineKg;
    const remainingKg = latestKg - profile.targetWeightKg;

    let weeklyRateKg: number | null = null;
    if (sortedAsc.length >= 2) {
      const spanDays =
        (sortedAsc[sortedAsc.length - 1].measuredAt.getTime() -
          sortedAsc[0].measuredAt.getTime()) /
        86400000;
      if (spanDays >= 3) {
        weeklyRateKg = (deltaKg / spanDays) * 7;
      }
    }

    return {
      latestKg,
      deltaKg,
      remainingKg,
      weeklyRateKg,
    };
  }, [weights, sortedAsc, profile.startWeightKg, profile.targetWeightKg]);

  const weeklyFastingData = useMemo(() => {
    const completed = sessions.filter((s) => s.status === 'completed');
    const result: { day: string; hours: number }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const next = new Date(d);
      next.setDate(d.getDate() + 1);

      const mins = completed
        .filter((s) => {
          const ref = s.endTime ?? s.startTime;
          return ref >= d && ref < next;
        })
        .reduce((sum, s) => sum + s.durationMinutes, 0);

      result.push({
        day: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
        hours: Math.round((mins / 60) * 10) / 10,
      });
    }
    return result;
  }, [sessions]);

  const yDomain = useMemo(() => {
    const values = weightChartData.map((d) => d.value);
    if (values.length === 0) return [60, 80];
    values.push(targetDisplay);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(1, (max - min) * 0.25);
    return [Math.floor(min - pad), Math.ceil(max + pad)];
  }, [weightChartData, targetDisplay]);

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl md:text-3xl font-medium tracking-tight text-[var(--color-ink)]">
            Statistiques de perte de poids
          </h1>
          <p className="text-sm text-[var(--color-muted)] mt-1">
            Suivez votre tendance réelle et votre régularité hebdomadaire.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddWeight}
          className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[var(--color-line)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Ajouter une pesée</span>
        </button>
      </div>

      {/* 4-column KPI strip */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--color-line)]">
        <div className="p-5 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">Poids actuel</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {formatWeight(kpis.latestKg, unit)}
          </p>
        </div>
        <div className="p-5 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Évolution totale</p>
          <p
            className={`font-mono text-2xl font-medium tabular-nums ${
              kpis.deltaKg < 0
                ? 'text-[var(--color-sage)]'
                : kpis.deltaKg > 0
                ? 'text-[var(--color-amber-warm)]'
                : 'text-[var(--color-ink)]'
            }`}
          >
            {kpis.deltaKg > 0 ? '+' : ''}
            {formatWeight(kpis.deltaKg, unit)}
          </p>
        </div>
        <div className="p-5 md:p-6">
          <p className="text-xs text-[var(--color-muted)] mb-1">
            Objectif ({formatWeight(profile.targetWeightKg, unit)})
          </p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {Math.abs(kpis.remainingKg) < 0.05
              ? 'Atteint'
              : `${kpis.remainingKg > 0 ? '-' : '+'}${formatWeight(Math.abs(kpis.remainingKg), unit)}`}
          </p>
        </div>
        <div className="p-5 md:p-6 border-l border-[var(--color-line)] lg:border-l-0">
          <p className="text-xs text-[var(--color-muted)] mb-1">Rythme hebdomadaire</p>
          <p className="font-mono text-2xl font-medium text-[var(--color-ink)] tabular-nums">
            {kpis.weeklyRateKg !== null
              ? `${kpis.weeklyRateKg > 0 ? '+' : ''}${formatWeight(kpis.weeklyRateKg, unit)}/sem`
              : '—'}
          </p>
        </div>
      </section>

      {/* Weight Evolution Area Chart */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
              Courbe de poids
            </h2>
            <p className="text-xs text-[var(--color-muted)] mt-1 tabular-nums">
              Ligne pointillée : objectif fixé à {formatWeight(profile.targetWeightKg, unit)}
            </p>
          </div>

          <div
            role="group"
            aria-label="Période affichée"
            className="flex items-center gap-1 p-1 bg-[var(--color-subtle)] rounded-lg"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  range === opt.id
                    ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {weightChartData.length === 0 ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-center border-t border-[var(--color-line)]">
            <p className="text-sm text-[var(--color-muted)] mb-4 max-w-sm">
              Enregistrez au moins une pesée sur cette période pour tracer votre courbe de progression.
            </p>
            <button
              type="button"
              onClick={onAddWeight}
              className="min-h-[42px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors cursor-pointer"
            >
              Première pesée
            </button>
          </div>
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weightChartData} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="sageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2f5a46" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#2f5a46" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eaeee9" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 12, fill: '#59635b' }}
                  axisLine={{ stroke: '#e2e6e0' }}
                  tickLine={false}
                />
                <YAxis
                  domain={yDomain}
                  tick={{ fontSize: 12, fill: '#59635b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e6e0',
                    borderRadius: '10px',
                    fontSize: '13px',
                    color: '#181c19',
                  }}
                  formatter={(value) => [`${String(value).replace('.', ',')} ${unit}`, 'Poids']}
                />
                <ReferenceLine
                  y={targetDisplay}
                  stroke="#a85f21"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Objectif',
                    position: 'insideTopRight',
                    fill: '#a85f21',
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#2f5a46"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#sageFill)"
                  activeDot={{ r: 5, fill: '#2f5a46', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Weekly Fasting Bar Chart */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8">
        <div className="mb-6">
          <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
            Heures de jeûne (7 derniers jours)
          </h2>
          <p className="text-xs text-[var(--color-muted)] mt-1">
            Comparaison quotidienne de vos sessions terminées.
          </p>
        </div>
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyFastingData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#eaeee9" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 12, fill: '#59635b' }}
                axisLine={{ stroke: '#e2e6e0' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: '#59635b' }}
                axisLine={false}
                tickLine={false}
                unit=" h"
              />
              <Tooltip
                cursor={{ fill: '#eff2ee' }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e6e0',
                  borderRadius: '10px',
                  fontSize: '13px',
                }}
                formatter={(value) => [`${String(value).replace('.', ',')} h`, 'Jeûne']}
              />
              <Bar dataKey="hours" fill="#4e8068" radius={[6, 6, 0, 0]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Weight History Table */}
      <section className="bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-6 md:p-8">
        <div className="flex items-baseline justify-between gap-4 mb-5">
          <h2 className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]">
            Journal des pesées
          </h2>
          <span className="text-xs text-[var(--color-muted)] tabular-nums">
            {weights.length} entrée{weights.length > 1 ? 's' : ''}
          </span>
        </div>

        {weights.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)] py-6 border-t border-[var(--color-line)]">
            Aucune mesure enregistrée pour le moment.
          </p>
        ) : (
          <>
            {/* Mobile rows */}
            <ul className="md:hidden divide-y divide-[var(--color-line)] border-t border-[var(--color-line)]">
              {weights.map((entry, idx) => {
                const prev = weights[idx + 1];
                const diff = prev ? entry.weightKg - prev.weightKg : null;
                return (
                  <li key={entry.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--color-ink)]">
                        <span className="font-mono tabular-nums">
                          {formatWeight(entry.weightKg, unit)}
                        </span>
                        {diff !== null && (
                          <span
                            className={`ml-2 font-mono text-xs tabular-nums ${
                              diff < 0
                                ? 'text-[var(--color-sage)]'
                                : diff > 0
                                ? 'text-[var(--color-amber-warm)]'
                                : 'text-[var(--color-muted)]'
                            }`}
                          >
                            {diff > 0 ? '+' : ''}
                            {formatWeight(diff, unit)}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[var(--color-muted)] mt-0.5 truncate">
                        {entry.measuredAt.toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditWeight(entry)}
                        aria-label="Modifier cette pesée"
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-subtle)] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWeight(entry.id)}
                        aria-label="Supprimer cette pesée"
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-[var(--color-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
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
                    <th className="pb-3 pr-4">Note</th>
                    <th className="pb-3 pr-4 text-right">Poids</th>
                    <th className="pb-3 pr-2 text-right">Variation</th>
                    <th className="pb-3 w-24" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-line)]">
                  {weights.map((entry, idx) => {
                    const prev = weights[idx + 1];
                    const diff = prev ? entry.weightKg - prev.weightKg : null;
                    return (
                      <tr key={entry.id} className="hover:bg-[var(--color-canvas)]/70 transition-colors">
                        <td className="py-3.5 pr-4 font-medium text-[var(--color-ink)] whitespace-nowrap">
                          {entry.measuredAt.toLocaleDateString('fr-FR', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3.5 pr-4 text-[var(--color-muted)] max-w-[220px] truncate">
                          {entry.note || '—'}
                        </td>
                        <td className="py-3.5 pr-4 text-right font-mono font-medium text-[var(--color-ink)] tabular-nums whitespace-nowrap">
                          {formatWeight(entry.weightKg, unit)}
                        </td>
                        <td
                          className={`py-3.5 pr-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                            diff === null
                              ? 'text-[var(--color-muted)]'
                              : diff < 0
                              ? 'text-[var(--color-sage)]'
                              : diff > 0
                              ? 'text-[var(--color-amber-warm)]'
                              : 'text-[var(--color-muted)]'
                          }`}
                        >
                          {diff === null
                            ? '—'
                            : `${diff > 0 ? '+' : ''}${formatWeight(diff, unit)}`}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onEditWeight(entry)}
                            aria-label="Modifier cette pesée"
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteWeight(entry.id)}
                            aria-label="Supprimer cette pesée"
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
    </div>
  );
}
