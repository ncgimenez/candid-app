import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
    isQuotaError: false,
  };

  static getDerivedStateFromError(error: Error): State {
    const raw = error.message || '';
    const isQuotaError = raw.toLowerCase().includes('quota exceeded');
    let friendly = 'Une erreur inattendue est survenue lors du chargement de vos données.';

    if (isQuotaError) {
      friendly =
        'Le quota quotidien gratuit de la base de données est temporairement atteint. Il sera réinitialisé demain (minuit, heure du Pacifique).';
    } else if (raw.includes('Missing or insufficient permissions')) {
      friendly =
        'Accès refusé. Veuillez vous reconnecter avec un compte Google dont l’adresse e-mail est vérifiée.';
    }

    return {
      hasError: true,
      errorMessage: friendly,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-line)] rounded-2xl p-8 text-center">
            <h1 className="font-[var(--font-display)] text-2xl font-medium text-[var(--color-ink)] mb-3">
              {this.state.isQuotaError ? 'Limite quotidienne atteinte' : 'Petit imprévu'}
            </h1>
            <p className="text-sm text-[var(--color-muted)] leading-relaxed mb-6">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] transition-colors whitespace-nowrap"
            >
              Recharger la page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
