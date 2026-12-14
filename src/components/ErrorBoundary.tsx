'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  /** Human-readable area name shown in the fallback ("Something went wrong in {name}"). */
  name: string;
  children?: React.ReactNode;
}
interface State {
  hasError: boolean;
}

/**
 * Section-level crash barrier: renders a friendly fallback instead of
 * unmounting the whole app when a child throws. Never shows stack traces or
 * data contents — only the section name. Reset returns to the children.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    // No PII — just the boundary name and the error object.
    console.error(`[Spendwise] Error in ${this.props.name}:`, error);
  }

  reset = () => this.setState({ hasError: false });

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          padding: '32px 24px', borderRadius: 'var(--r-lg)',
          background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
          textAlign: 'center', margin: '12px 0',
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: 12, margin: '0 auto 12px',
          background: 'var(--amber-50)', border: '1px solid var(--amber-200)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <AlertTriangle size={20} style={{ color: 'var(--warning-text)' }} />
        </div>
        <p style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-800)', marginBottom: 6 }}>
          Something went wrong in {this.props.name}.
        </p>
        <p style={{ fontSize: '0.8125rem', color: 'var(--text-500)', marginBottom: 16 }}>
          Your data is safe. You can retry this section or reload the app.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={this.reset}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '8px 16px', borderRadius: 'var(--r-md)', cursor: 'pointer',
              background: 'var(--brand-600)', color: '#fff', border: '1px solid var(--brand-700)',
              fontSize: '0.8125rem', fontWeight: 700, fontFamily: 'inherit',
            }}
          >
            <RotateCcw size={13} /> Try again
          </button>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '8px 16px', borderRadius: 'var(--r-md)', cursor: 'pointer',
              background: 'var(--bg-subtle)', color: 'var(--text-700)',
              border: '1px solid var(--border-default)',
              fontSize: '0.8125rem', fontWeight: 600, fontFamily: 'inherit',
            }}
          >
            Reload app
          </button>
        </div>
      </div>
    );
  }
}
