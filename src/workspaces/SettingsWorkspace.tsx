'use client';

import { useState } from 'react';
import { useBudgetStore } from '@/store/budgetStore';
import { useAuth } from '@/components/AuthProvider';
import { useTheme } from '@/hooks/useTheme';
import { currencies, formatCurrency } from '@/utils/currency';
import { formatFinancialPeriodRange, ordinalSuffix, periodKey, startDayFor } from '@/utils/financialCycle';
import CategoryFilterBar from '@/components/CategoryFilterBar';
import CategoryOrderList from '@/components/CategoryOrderList';
import FinancialCycleSettings from '@/components/FinancialCycleSettings';
import OpeningBalanceModal from '@/components/balance/OpeningBalanceModal';
import type { ThemePreference } from '@/lib/theme';
import { Settings, User, DollarSign, Calendar, MapPin, Tag, ListOrdered, LogOut, PiggyBank, Sun, Moon, Monitor, Wallet } from 'lucide-react';

const THEME_OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'light',  label: 'Light',  Icon: Sun },
  { value: 'dark',   label: 'Dark',   Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export default function SettingsWorkspace() {
  const {
    currency, setCurrency,
    cycleSchedule,
    selectedMonth, selectedYear,
    selectedCity, setSelectedCity,
    setExcludedCategoryIds,
    savingsTarget, setSavingsTarget,
    openingBalance,
  } = useBudgetStore();
  const [balanceModal, setBalanceModal] = useState(false);
  const { user, signOut } = useAuth();
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();

  const isDarren   = user?.email === 'darren412@gmail.com';
  const periodRange = formatFinancialPeriodRange(selectedMonth, selectedYear, cycleSchedule);
  const selectedDay = startDayFor(cycleSchedule, periodKey(selectedMonth, selectedYear));

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div style={{ maxWidth: 900 }}>

      {/* ── Header ── */}
      <div className="ws-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="ws-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 'var(--r-md)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Settings size={18} style={{ color: 'var(--brand-600)' }} />
            </div>
            Settings
          </h1>
          <p className="ws-subtitle">Workspace preferences · Financial cycle · Categories · Display</p>
        </div>
      </div>

      <div className="settings-grid stagger-fade">

        {/* ── Account ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <User size={14} style={{ color: 'var(--brand-600)' }} />
            </div>
            Account
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 14 }}>Your profile and authentication</p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px', background: 'var(--bg-subtle)', borderRadius: 'var(--r-lg)', marginBottom: 14, border: '1px solid var(--border-default)' }}>
            <div style={{
              width: 46,
              height: 46,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--brand-500), var(--purple-600))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.875rem',
              fontWeight: 700,
              color: '#fff',
              flexShrink: 0,
              boxShadow: '0 3px 12px rgba(99,102,241,0.25)',
            }}>
              {initials}
            </div>
            <div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-900)' }}>{displayName}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-400)' }}>{user?.email}</div>
            </div>
          </div>

          <button
            onClick={() => signOut()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '10px 14px',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--red-100)',
              background: 'var(--red-50)',
              color: 'var(--red-600)',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--red-100)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--red-50)')}
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>

        {/* ── Appearance ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Moon size={14} style={{ color: 'var(--brand-600)' }} />
            </div>
            Appearance
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 12 }}>
            Light, dark, or follow your device setting
          </p>
          <div
            role="radiogroup"
            aria-label="Theme"
            style={{ display: 'flex', gap: 4, background: 'var(--bg-muted)', padding: 4, borderRadius: 'var(--r-lg)' }}
          >
            {THEME_OPTIONS.map(({ value, label, Icon }) => {
              const checked = themePreference === value;
              return (
                <button
                  key={value}
                  role="radio"
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  onClick={() => setThemePreference(value)}
                  onKeyDown={e => {
                    const idx = THEME_OPTIONS.findIndex(o => o.value === themePreference);
                    let next = -1;
                    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % THEME_OPTIONS.length;
                    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
                    if (next >= 0) {
                      e.preventDefault();
                      setThemePreference(THEME_OPTIONS[next].value);
                      const btns = e.currentTarget.parentElement?.querySelectorAll('button');
                      btns?.[next]?.focus();
                    }
                  }}
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '8px 0',
                    borderRadius: 'var(--r-md)',
                    border: 'none',
                    fontFamily: 'inherit',
                    fontSize: '0.8125rem',
                    fontWeight: checked ? 700 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    background: checked ? 'var(--bg-surface)' : 'transparent',
                    color: checked ? 'var(--brand-600)' : 'var(--text-500)',
                    boxShadow: checked ? 'var(--shadow-xs)' : 'none',
                  }}
                >
                  <Icon size={13} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Currency ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--green-50)', border: '1px solid var(--green-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <DollarSign size={14} style={{ color: 'var(--green-600)' }} />
            </div>
            Currency
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 12 }}>Select your display currency for all amounts</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {currencies.map(c => (
              <button
                key={c.code}
                onClick={() => setCurrency(c.code)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px',
                  borderRadius: 'var(--r-md)',
                  cursor: 'pointer',
                  border: c.code === currency ? '1.5px solid var(--brand-300)' : '1px solid transparent',
                  background: c.code === currency ? 'var(--brand-50)' : 'var(--bg-subtle)',
                  color: c.code === currency ? 'var(--brand-700)' : 'var(--text-700)',
                  fontWeight: c.code === currency ? 700 : 400,
                  fontFamily: 'inherit',
                  fontSize: '0.8125rem',
                  transition: 'all 0.15s',
                }}
              >
                <span>{c.label}</span>
                {c.code === currency && (
                  <span style={{ fontSize: '0.65rem', background: 'var(--brand-600)', color: '#fff', padding: '2px 7px', borderRadius: 99, fontWeight: 700 }}>
                    Active
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── Savings Target ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--green-50)', border: '1px solid var(--green-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <PiggyBank size={14} style={{ color: 'var(--green-600)' }} />
            </div>
            Savings Target
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 12 }}>
            Percentage of income you aim to save each month
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={savingsTarget}
              onChange={e => setSavingsTarget(parseInt(e.target.value, 10))}
              style={{ flex: 1, accentColor: 'var(--green-500)' }}
            />
            <span style={{
              minWidth: 48,
              textAlign: 'center',
              fontSize: '1.1rem',
              fontWeight: 800,
              color: 'var(--green-600)',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {savingsTarget}%
            </span>
          </div>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: 8,
            fontSize: '0.7rem',
            color: 'var(--text-400)',
          }}>
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>

        {/* ── Financial Cycle ── */}
        <div className="settings-card" style={{ gridColumn: 'span 2' }}>
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--amber-50)', border: '1px solid var(--amber-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Calendar size={14} style={{ color: 'var(--amber-600)' }} />
            </div>
            Financial Cycle
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 4 }}>
            This period starts on the {selectedDay}{ordinalSuffix(selectedDay)} of the month
          </p>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-300)', marginBottom: 14 }}>Current period: {periodRange}</p>
          <FinancialCycleSettings />
        </div>

        {/* ── Opening Balance ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--green-50)', border: '1px solid var(--green-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Wallet size={14} style={{ color: 'var(--green-600)' }} />
            </div>
            Opening Balance
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 14 }}>
            Money you started with — carried forward year over year on the Yearly Overview
          </p>
          {openingBalance ? (
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-700)', lineHeight: 1.9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-400)' }}>Balance</span>
                <span className="num-mono" style={{ fontWeight: 700 }}>{formatCurrency(openingBalance.amount, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-400)' }}>From year</span>
                <span style={{ fontWeight: 600 }}>{openingBalance.startYear}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-400)' }}>Effective date</span>
                <span className="num-mono">{openingBalance.effectiveDate}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-400)' }}>Last updated</span>
                <span className="num-mono">{new Date(openingBalance.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
            </div>
          ) : (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-500)', marginBottom: 4 }}>Not set — balances aren&apos;t shown yet.</p>
          )}
          <button
            onClick={() => setBalanceModal(true)}
            style={{
              marginTop: 12, width: '100%', padding: '9px 0', borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-default)', background: 'var(--bg-subtle)',
              color: 'var(--text-700)', fontSize: '0.8125rem', cursor: 'pointer',
              fontFamily: 'inherit', fontWeight: 600,
            }}
          >
            {openingBalance ? 'Edit opening balance' : 'Set opening balance'}
          </button>
        </div>

        {/* ── Categories (order + tax defaults) ── */}
        <div className="settings-card" style={{ gridColumn: 'span 2' }}>
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <ListOrdered size={14} style={{ color: 'var(--brand-600)' }} />
            </div>
            Categories
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 14 }}>
            Reorder categories and set per-category tax defaults
          </p>
          <CategoryOrderList />
        </div>

        {/* ── Location Filter (Darren only) ── */}
        {isDarren && (
          <div className="settings-card">
            <div className="settings-card-title">
              <div style={{
                width: 28, height: 28, borderRadius: 'var(--r-sm)',
                background: 'var(--purple-50)', border: '1px solid var(--purple-200)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <MapPin size={14} style={{ color: 'var(--purple-600)' }} />
              </div>
              Location Filter
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 12 }}>Filter transactions by city</p>
            <div style={{ display: 'flex', gap: 8 }}>
              {['Bangalore', 'Mangalore', 'Both'].map(c => (
                <button
                  key={c}
                  onClick={() => setSelectedCity(c)}
                  style={{
                    flex: 1,
                    padding: '10px 0',
                    borderRadius: 'var(--r-md)',
                    border: c === selectedCity ? '1.5px solid var(--brand-300)' : '1px solid var(--border-default)',
                    cursor: 'pointer',
                    background: c === selectedCity ? 'var(--brand-600)' : 'var(--bg-subtle)',
                    color: c === selectedCity ? '#fff' : 'var(--text-700)',
                    fontWeight: c === selectedCity ? 700 : 500,
                    fontSize: '0.8125rem',
                    fontFamily: 'inherit',
                    transition: 'all 0.15s',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── Category Filter ── */}
        <div className="settings-card">
          <div className="settings-card-title">
            <div style={{
              width: 28, height: 28, borderRadius: 'var(--r-sm)',
              background: 'var(--cyan-50)', border: '1px solid var(--cyan-200)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Tag size={14} style={{ color: 'var(--cyan-500)' }} />
            </div>
            Category Filter
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-400)', marginBottom: 12 }}>Filter which categories appear in analytics</p>
          <CategoryFilterBar />
          <button
            onClick={() => setExcludedCategoryIds([])}
            style={{
              marginTop: 10,
              width: '100%',
              padding: '9px 0',
              borderRadius: 'var(--r-md)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-subtle)',
              color: 'var(--text-700)',
              fontSize: '0.8125rem',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontWeight: 500,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-muted)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-subtle)')}
          >
            Reset all filters
          </button>
        </div>

      </div>

      {balanceModal && <OpeningBalanceModal onClose={() => setBalanceModal(false)} />}
    </div>
  );
}
