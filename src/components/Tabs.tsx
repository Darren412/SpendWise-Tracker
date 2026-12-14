'use client';

import { useRef } from 'react';

export interface TabItem {
  id: string;
  label: string;
  Icon?: React.ElementType;
}

/**
 * Shared accessible tab bar: role=tablist/tab, aria-selected, roving tabindex
 * and arrow-key (Left/Right/Home/End) navigation. Pair each tab with a
 * <TabPanel tabId={id}> so screen readers get the tab/tabpanel relationship.
 */
export default function Tabs({ tabs, active, onChange, ariaLabel, style }: {
  tabs: TabItem[];
  active: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  style?: React.CSSProperties;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const focusTab = (i: number) => {
    const idx = (i + tabs.length) % tabs.length;
    refs.current[idx]?.focus();
    onChange(tabs[idx].id);
  };

  return (
    <div className="ws-tab-bar" role="tablist" aria-label={ariaLabel} style={style}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={el => { refs.current[i] = el; }}
          id={`tab-${t.id}`}
          role="tab"
          aria-selected={active === t.id}
          aria-controls={`tabpanel-${t.id}`}
          tabIndex={active === t.id ? 0 : -1}
          className={`ws-tab${active === t.id ? ' active' : ''}`}
          onClick={() => onChange(t.id)}
          onKeyDown={e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); focusTab(i + 1); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); focusTab(i - 1); }
            else if (e.key === 'Home') { e.preventDefault(); focusTab(0); }
            else if (e.key === 'End') { e.preventDefault(); focusTab(tabs.length - 1); }
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          {t.Icon && <t.Icon size={13} aria-hidden="true" />} {t.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ tabId, children }: { tabId: string; children: React.ReactNode }) {
  return (
    <div role="tabpanel" id={`tabpanel-${tabId}`} aria-labelledby={`tab-${tabId}`}>
      {children}
    </div>
  );
}
