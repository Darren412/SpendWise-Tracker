'use client';

import { useEffect } from 'react';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error('[Spendwise] Fatal error:', error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{
        margin: 0, fontFamily: 'system-ui, -apple-system, sans-serif',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        minHeight: '100vh', background: '#f8fafc', padding: 24,
      }}>
        <div style={{
          padding: '32px 24px', borderRadius: 12,
          background: '#fff', border: '1px solid #e2e8f0',
          textAlign: 'center', maxWidth: 420, width: '100%',
        }}>
          <p style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#1e293b', marginBottom: 6 }}>
            Something went wrong.
          </p>
          <p style={{ fontSize: '0.8125rem', color: '#64748b', marginBottom: 16 }}>
            Your data is safe. You can retry or reload the app.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={reset}
              style={{
                padding: '8px 16px', borderRadius: 8, cursor: 'pointer',
                background: '#4f46e5', color: '#fff', border: 'none',
                fontSize: '0.8125rem', fontWeight: 700, fontFamily: 'inherit',
              }}
            >
              Try again
            </button>
            <button
              onClick={() => window.location.reload()}
              style={{
                padding: '8px 16px', borderRadius: 8, cursor: 'pointer',
                background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0',
                fontSize: '0.8125rem', fontWeight: 600, fontFamily: 'inherit',
              }}
            >
              Reload app
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
