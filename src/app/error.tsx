'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error('[Spendwise] Route error:', error);
  }, [error]);

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', padding: 24 }}>
      <div style={{
        padding: '32px 24px', borderRadius: 'var(--r-lg)',
        background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
        textAlign: 'center', maxWidth: 420, width: '100%',
      }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12, margin: '0 auto 12px',
          background: 'var(--amber-50)', border: '1px solid var(--amber-200)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <AlertTriangle size={20} style={{ color: 'var(--warning-text)' }} />
        </div>
        <p style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-800)', marginBottom: 6 }}>
          Something went wrong.
        </p>
        <p style={{ fontSize: '0.8125rem', color: 'var(--text-500)', marginBottom: 16 }}>
          Your data is safe. You can retry or reload the app.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={reset}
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
    </div>
  );
}
