'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { translate } from '@/lib/i18n';
import { DEFAULT_LOCALE } from '@/lib/locales';

interface Props {
  children: ReactNode;
  fallback?: (reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    if (process.env.NODE_ENV !== 'production') {
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
  }

  reset = () => this.setState({ error: null });

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.reset);
    const t = (key: string) => translate(DEFAULT_LOCALE, key);
    return (
      <div
        role="alert"
        className="pcs-card"
        style={{ margin: '2rem auto', maxWidth: 520, padding: '1.5rem' }}
      >
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.1rem' }}>{t('error.title')}</h2>
        <p style={{ margin: '0 0 1rem', color: 'var(--muted)', fontSize: '0.9rem' }}>
          {t('error.fallback')}
        </p>
        <button
          type="button"
          className="pcs-btn pcs-btn--primary"
          onClick={() => window.location.reload()}
        >
          {t('error.reload')}
        </button>
      </div>
    );
  }
}
