'use client';

import { useMemo } from 'react';
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  LineChart as LineChartIcon, TrendingUp, TrendingDown, Minus,
} from 'lucide-react';
import { formatCurrency, formatCurrencyShort } from '@/utils/currency';
import type { MonthPointMoM, CategoryTrend } from '@/lib/trends';
import { useChartTheme } from '@/components/charts/chartTheme';
import ChartTooltip from '@/components/charts/ChartTooltip';

// ── Shared bits (also used by CompareTab / ForecastTab via analysisShared) ──

export const srOnly: React.CSSProperties = {
  position: 'absolute', width: 1, height: 1, padding: 0, margin: -1,
  overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0,
};

export const panelTitle: React.CSSProperties = {
  fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-400)',
  textTransform: 'uppercase', letterSpacing: '0.09em', marginBottom: 14,
};

export const thStyle: React.CSSProperties = {
  fontSize: '0.625rem', fontWeight: 700, color: 'var(--text-400)',
  textTransform: 'uppercase', letterSpacing: '0.07em', textAlign: 'right',
  padding: '0 10px 8px', borderBottom: '1px solid var(--border-default)',
};

export const tdStyle: React.CSSProperties = {
  padding: '9px 10px', borderBottom: '1px solid var(--bg-muted)',
  fontSize: '0.8125rem', fontVariantNumeric: 'tabular-nums',
  color: 'var(--text-700)', textAlign: 'right', whiteSpace: 'nowrap',
};

/** ▲/▼ MoM cell — direction icon + signed text; invert=true flips the sentiment colour (expenses: up is bad). */
export function MomCell({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return <td style={{ ...tdStyle, color: 'var(--text-300)' }}>—</td>;
  const up = value > 0;
  const good = invert ? !up : up;
  const color = Math.abs(value) < 0.05 ? 'var(--text-400)' : good ? 'var(--green-600)' : 'var(--red-500)';
  return (
    <td style={{ ...tdStyle, color, fontWeight: 600 }}>
      {Math.abs(value) < 0.05 ? '•' : up ? '▲' : '▼'} {value > 0 ? '+' : '−'}{Math.abs(value).toFixed(1)}%
    </td>
  );
}

/** Tiny inline-SVG sparkline (no recharts overhead per row). */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const W = 88, H = 26, pad = 2;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => {
    const x = pad + (i / Math.max(1, values.length - 1)) * (W - 2 * pad);
    const y = H - pad - (v / max) * (H - 2 * pad);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block' }}>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ChartBox({ label, summary, height = 260, children }: {
  label: string; summary: string; height?: number; children: React.ReactNode;
}) {
  return (
    <div role="img" aria-label={label}>
      <span style={srOnly}>{summary}</span>
      <div style={{ width: '100%', height }}>{children}</div>
    </div>
  );
}

export function KpiCard({ label, value, sub, color, icon }: {
  label: string; value: string; sub: string; color: string; icon: React.ReactNode;
}) {
  return (
    <div className="panel" style={{ padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ width: 28, height: 28, borderRadius: 8, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', color }}>{icon}</span>
        <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-400)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
      </div>
      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-900)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{value}</div>
      <div style={{ fontSize: '0.7rem', color: 'var(--text-400)', marginTop: 3 }}>{sub}</div>
    </div>
  );
}

export function TrendBadge({ t }: { t: 'up' | 'down' | 'flat' }) {
  return t === 'up'
    ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--red-500)', fontWeight: 700, fontSize: '0.75rem' }}><TrendingUp size={12} /> Rising</span>
    : t === 'down'
      ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--green-600)', fontWeight: 700, fontSize: '0.75rem' }}><TrendingDown size={12} /> Falling</span>
      : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-400)', fontWeight: 700, fontSize: '0.75rem' }}><Minus size={12} /> Flat</span>;
}

// ── Monthly Trends tab ────────────────────────────────────────────────────

export default function TrendsTab({ series, catTrends, months, currency }: {
  series: MonthPointMoM[];
  catTrends: CategoryTrend[];
  months: number;
  currency: string;
}) {
  const theme = useChartTheme();

  const kpis = useMemo(() => {
    const n = Math.max(1, series.length);
    const avgIncome = series.reduce((s, p) => s + p.income, 0) / n;
    const avgExpenses = series.reduce((s, p) => s + p.expenses, 0) / n;
    const rates = series.map(p => p.savingsRate).filter((r): r is number => r !== null);
    const avgRate = rates.length ? rates.reduce((s, r) => s + r, 0) / rates.length : null;
    const totalSavings = series.reduce((s, p) => s + p.savings, 0);
    return { avgIncome, avgExpenses, avgRate, totalSavings };
  }, [series]);

  return (
    <>
      {/* KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 16 }}>
        <KpiCard label="Avg income" value={formatCurrency(kpis.avgIncome, currency)} sub={`per month over ${months} months`} color="var(--green-600)" icon={<TrendingUp size={14} />} />
        <KpiCard label="Avg expenses" value={formatCurrency(kpis.avgExpenses, currency)} sub={`per month over ${months} months`} color="var(--red-500)" icon={<TrendingDown size={14} />} />
        <KpiCard label="Avg operating rate" value={kpis.avgRate !== null ? `${kpis.avgRate.toFixed(1)}%` : '—'} sub={kpis.avgRate !== null ? 'of monthly income · regular spend' : 'no income recorded'} color="var(--brand-600)" icon={<LineChartIcon size={14} />} />
        <KpiCard label="Operating surplus" value={formatCurrency(kpis.totalSavings, currency)} sub={kpis.totalSavings >= 0 ? 'income − regular expenses' : 'deficit across the period'} color={kpis.totalSavings >= 0 ? 'var(--green-600)' : 'var(--red-500)'} icon={<Minus size={14} />} />
      </div>

      {/* Composed chart */}
      <div className="panel" style={{ padding: '20px 24px', marginBottom: 16 }}>
        <div style={panelTitle}>Income · Expenses · Operating savings</div>
        <ChartBox
          label="Monthly income, expenses and savings chart"
          summary={`Bar chart of monthly income, regular expenses and balance-funded expenses with an operating-savings line for the last ${months} months.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => formatCurrencyShort(v, currency)} width={64} />
              <Tooltip content={<ChartTooltip currency={currency} />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="income" name="Income" fill={theme.income} radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="expenses" name="Regular expenses" stackId="exp" fill={theme.expenses} maxBarSize={36} />
              <Bar dataKey="majorExpenses" name="Paid from existing balance" stackId="exp" fill={theme.major} radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Line type="monotone" dataKey="savings" name="Operating savings" stroke={theme.savings} strokeWidth={2.4} dot={{ r: 3, fill: theme.savings }} />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartBox>
      </div>

      {/* Monthly table */}
      <div className="panel" style={{ padding: '20px 24px', marginBottom: 16 }}>
        <div style={panelTitle}>Month by month</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, textAlign: 'left' }}>Month</th>
                <th style={thStyle}>Income</th>
                <th style={thStyle}>Regular</th>
                <th style={thStyle}>Existing Bal.</th>
                <th style={thStyle}>Actual</th>
                <th style={thStyle}>Operating</th>
                <th style={thStyle}>Net cash flow</th>
                <th style={thStyle}>Budget used</th>
                <th style={thStyle}>Inc Δ</th>
                <th style={thStyle}>Exp Δ</th>
                <th style={thStyle}>Sav Δ</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p: MonthPointMoM) => (
                <tr key={p.key} style={{ background: p.isCurrent ? 'var(--brand-50)' : 'transparent' }}>
                  <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, color: 'var(--text-900)' }}>
                    {p.label}{p.isCurrent && <span style={{ marginLeft: 6, fontSize: '0.62rem', fontWeight: 800, color: 'var(--brand-600)', textTransform: 'uppercase' }}>current</span>}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--green-600)', fontWeight: 600 }}>{formatCurrencyShort(p.income, currency)}</td>
                  <td style={{ ...tdStyle, color: 'var(--red-500)', fontWeight: 600 }}>{formatCurrencyShort(p.expenses, currency)}</td>
                  <td style={{ ...tdStyle, color: p.majorExpenses > 0 ? 'var(--amber-600)' : 'var(--text-300)', fontWeight: 600 }}>
                    {p.majorExpenses > 0 ? formatCurrencyShort(p.majorExpenses, currency) : '—'}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--red-500)' }}>{formatCurrencyShort(p.actualExpenses, currency)}</td>
                  <td style={{ ...tdStyle, color: p.savings >= 0 ? 'var(--green-600)' : 'var(--red-500)', fontWeight: 700 }}>{formatCurrencyShort(p.savings, currency)}</td>
                  <td style={{ ...tdStyle, color: p.netCashFlow >= 0 ? 'var(--green-600)' : 'var(--red-500)' }}>{formatCurrencyShort(p.netCashFlow, currency)}</td>
                  <td style={tdStyle}>{p.budgetUsedPct !== null ? `${p.budgetUsedPct}%` : '—'}</td>
                  <MomCell value={p.incomeMoM} />
                  <MomCell value={p.expensesMoM} invert />
                  <MomCell value={p.savingsMoM} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category trends */}
      {catTrends.length > 0 && (
        <div className="panel" style={{ padding: '20px 24px' }}>
          <div style={panelTitle}>Category trends</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
              <thead>
                <tr>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Category</th>
                  <th style={thStyle}>Trend</th>
                  <th style={thStyle}>Total</th>
                  <th style={thStyle}>Avg / month</th>
                  <th style={thStyle}>Latest Δ</th>
                  <th style={{ ...thStyle, textAlign: 'left' }}>Direction</th>
                </tr>
              </thead>
              <tbody>
                {catTrends.map(t => (
                  <tr key={t.catId}>
                    <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, color: 'var(--text-900)' }}>
                      {t.icon} {t.name}
                    </td>
                    <td style={tdStyle}><Sparkline values={t.values} color={t.color} /></td>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{formatCurrency(t.total, currency)}</td>
                    <td style={tdStyle}>{formatCurrency(t.avg, currency)}</td>
                    <MomCell value={t.latestMoM} invert />
                    <td style={{ ...tdStyle, textAlign: 'left' }}><TrendBadge t={t.trend} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
