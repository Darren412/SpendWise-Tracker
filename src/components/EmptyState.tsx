import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  text?: string;
  /** Optional action rendered below the text (button/link). */
  action?: React.ReactNode;
}

/** Consistent empty-state panel used across workspaces. */
export default function EmptyState({ icon: Icon, title, text, action }: EmptyStateProps) {
  return (
    <div style={{ padding: '28px 20px', textAlign: 'center' }}>
      {Icon && (
        <div style={{
          width: 44, height: 44, borderRadius: 12, margin: '0 auto 10px',
          background: 'var(--bg-muted)', border: '1px solid var(--border-default)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={20} style={{ color: 'var(--text-400)' }} />
        </div>
      )}
      <p style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-700)', marginBottom: text ? 4 : 0 }}>
        {title}
      </p>
      {text && <p style={{ fontSize: '0.8125rem', color: 'var(--text-500)' }}>{text}</p>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}
