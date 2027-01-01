import { useState } from 'react';
import { ArrowRight, Droplets } from 'lucide-react';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

const HERO_IMAGE = '/src/assets/images/wellness_fasting_hero_1798771901368.jpg';

export function AuthGate({ onSignIn, error }: AuthGateProps) {
  const [loading, setLoading] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await onSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-8">
        <span className="font-[var(--font-display)] text-2xl font-medium tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0">
          Candid
        </span>
        <span className="text-sm text-[var(--color-muted)] whitespace-nowrap shrink-0">
          Jeûne intermittent &amp; suivi corporel
        </span>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 pb-12 pt-4 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-4 lg:py-10">
            <p className="text-sm font-medium text-[var(--color-sage)] mb-4">
              Suivi quotidien · 16:8, 18:6, 20:4, personnalisé
            </p>
            <h1 className="font-[var(--font-display)] text-[clamp(2.4rem,4.4vw,3.85rem)] font-medium leading-[1.08] tracking-tight text-[var(--color-ink)] mb-6">
              Un rythme clair pour vos heures de jeûne
            </h1>
            <p className="text-base text-[var(--color-muted)] leading-relaxed max-w-xl mb-8">
              Suivez votre fenêtre en direct, recevez des rappels calmes aux bons moments et visualisez l’évolution de votre poids d’une semaine à l’autre — le tout synchronisé en toute confidentialité sur votre compte.
            </p>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-10">
              <button
                type="button"
                onClick={handleClick}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-6 py-3 rounded-lg bg-[var(--color-sage)] text-white text-sm font-medium hover:bg-[var(--color-sage-hover)] active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{loading ? 'Connexion en cours...' : 'Continuer avec Google'}</span>
                {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>

            {error && (
              <p className="text-sm text-[var(--color-danger)] mb-6" role="alert">
                {error}
              </p>
            )}

            <div className="pt-8 border-t border-[var(--color-line)] grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <p className="font-mono text-lg font-medium text-[var(--color-ink)] tabular-nums mb-1">
                  En direct
                </p>
                <p className="text-sm text-[var(--color-muted)] leading-snug">
                  Minuteur circulaire et repères physiologiques
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-medium text-[var(--color-ink)] tabular-nums mb-1">
                  Rappels
                </p>
                <p className="text-sm text-[var(--color-muted)] leading-snug">
                  Début, fin, hydratation et pesée programmés
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-medium text-[var(--color-ink)] tabular-nums mb-1">
                  Courbes
                </p>
                <p className="text-sm text-[var(--color-muted)] leading-snug">
                  Historique du poids et régularité hebdomadaire
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[340px] lg:min-h-[540px] rounded-2xl overflow-hidden bg-[var(--color-subtle)] border border-[var(--color-line)]">
            {!imageFailed ? (
              <img
                src={HERO_IMAGE}
                alt="Carafe d’eau fraîche avec une branche de sauge et tasse en céramique sur pierre claire"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover object-center lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#edf2ee] via-[#f7f8f6] to-[#e2eae5]">
                <Droplets className="w-10 h-10 text-[var(--color-sage)] mb-4" aria-hidden="true" />
                <p className="font-[var(--font-display)] text-2xl text-[var(--color-ink)]">
                  Candid
                </p>
                <p className="text-sm text-[var(--color-muted)] mt-2 max-w-xs">
                  Simplicité, hydratation et constance au quotidien.
                </p>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="font-mono text-xs tracking-wide text-white/85 tabular-nums">
                Protocole recommandé · 16 h de jeûne / 8 h de repas
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
