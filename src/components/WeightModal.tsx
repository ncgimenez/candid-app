import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  displayWeightNumber,
  toKg,
  type WeightEntry,
  type WeightUnit,
} from '../types/fasting';

interface WeightModalProps {
  open: boolean;
  unit: WeightUnit;
  latestWeightKg: number;
  editingEntry: WeightEntry | null;
  onClose: () => void;
  onSubmit: (data: { weightKg: number; measuredAt: Date; note: string; id?: string }) => Promise<void>;
}

function toDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function WeightModal({
  open,
  unit,
  latestWeightKg,
  editingEntry,
  onClose,
  onSubmit,
}: WeightModalProps) {
  const [weightValue, setWeightValue] = useState('');
  const [dateValue, setDateValue] = useState(toDateInputValue(new Date()));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setWeightValue(String(displayWeightNumber(editingEntry.weightKg, unit)));
      setDateValue(toDateInputValue(editingEntry.measuredAt));
      setNote(editingEntry.note);
    } else {
      setWeightValue(String(displayWeightNumber(latestWeightKg, unit)));
      setDateValue(toDateInputValue(new Date()));
      setNote('');
    }
    setError(null);
  }, [open, editingEntry, latestWeightKg, unit]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(weightValue.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      setError('Veuillez saisir une valeur numérique valide.');
      return;
    }
    const kg = toKg(parsed, unit);
    if (kg < 20 || kg > 350) {
      setError(
        unit === 'kg'
          ? 'Le poids doit être compris entre 20 kg et 350 kg.'
          : 'Le poids doit être compris entre 44 lb et 770 lb.'
      );
      return;
    }

    const [y, m, d] = dateValue.split('-').map(Number);
    const measuredAt = editingEntry
      ? new Date(
          y,
          m - 1,
          d,
          editingEntry.measuredAt.getHours(),
          editingEntry.measuredAt.getMinutes()
        )
      : new Date(y, m - 1, d, new Date().getHours(), new Date().getMinutes());

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        id: editingEntry?.id,
        weightKg: kg,
        measuredAt,
        note: note.trim(),
      });
      onClose();
    } catch {
      setError('Impossible d’enregistrer cette pesée pour le moment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weight-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-md bg-[var(--color-surface)] rounded-t-2xl md:rounded-2xl border border-[var(--color-line)] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden w-10 h-1 bg-[var(--color-line)] rounded-full mx-auto mb-4" />
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2
            id="weight-modal-title"
            className="font-[var(--font-display)] text-xl font-medium text-[var(--color-ink)]"
          >
            {editingEntry ? 'Modifier la pesée' : 'Nouvelle pesée'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--color-muted)] hover:text-[var(--color-ink)] hover:bg-[var(--color-subtle)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                Poids ({unit})
              </span>
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                required
                value={weightValue}
                onChange={(e) => setWeightValue(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] font-mono text-base tabular-nums text-[var(--color-ink)] focus:border-[var(--color-sage)] focus:bg-white transition-colors"
                placeholder={unit === 'kg' ? '72.4' : '159.6'}
              />
            </label>

            <label className="block">
              <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                Date
              </span>
              <input
                type="date"
                required
                max={toDateInputValue(new Date())}
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] focus:border-[var(--color-sage)] focus:bg-white transition-colors"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Note (facultatif)
            </span>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex. à jeun après le réveil"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-canvas)] text-sm text-[var(--color-ink)] focus:border-[var(--color-sage)] focus:bg-white transition-colors"
            />
          </label>

          {error && (
            <p className="text-sm text-[var(--color-danger)]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-subtle)] transition-colors whitespace-nowrap cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
