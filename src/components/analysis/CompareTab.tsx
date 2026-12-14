'use client';

import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';
import { CalendarDays } from 'lucide-react';
import EmptyState from '@/components/EmptyState';
import { useBudgetStore } from '@/store/budgetStore';
import { formatCurrencyShort } from '@/utils/currency';
import type { MonthPoint } from '@/lib/trends';
import { useChartTheme } from '@/components/charts/chartTheme';
import ChartTooltip from '@/components/charts/ChartTooltip';
import { panelTitle, ChartBox } from './TrendsTab';

export default function CompareTab({ comparePool, selected, onToggle, currency }: {
  comparePool: MonthPoint[];
  selected: MonthPoint[];
  onToggle: (key: string) => void;
  currency: string;
}) {
  const theme = useChartTheme();
  const { categories } = useBudgetStore();

  // ── Compare aggregations ──────────────────────────────────────────────
  const compareCats = useMemo(() => {
    const totals = new Map<string, number>();
    for (const p of selected) {
      for (const [catId, v] of Object.entries(p.byCategory)) {
        totals.set(catId, (totals.get(catId) ?? 0) + v);
      }
    }
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    return sorted.slice(0, 6).map(([id]) => id);
  }, [selected]);

  const catCompareData = useMemo(() => {
    const rows: Record<string, unknown>[] = [];
    const names = compareCats.map(id => categories.find(c => c.id === id)?.name ?? id);
    const hasOther = selected.some(p => Object.keys(p.byCategory).some(c => !compareCats.includes(c)));
    const keys = hasOther ? [...names, 'Other'] : names;
    keys.forEach((name, i) => {
      const row: Record<string, unknown> = { category: name };
      const catId = i < compareCats.length ? compareCats[i] : null;
      for (const p of selected) {
        const val = catId
          ? (p.byCategory[catId] ?? 0)
          : Object.entries(p.byCategory)
              .filter(([c]) => !compareCats.includes(c))
              .reduce((s, [, v]) => s + v, 0);
        row[p.label] = val;
      }
      rows.push(row);
    });
    return rows;
  }, [selected, compareCats, categories]);

  return (
    <>
      {/* Month chips */}
      <div className="panel" style={{ padding: '16px 20px', marginBottom: 16 }}>
        <div style={{ ...panelTitle, marginBottom: 10 }}>Pick 2–6 months to compare</div>
        {comparePool.length === 0 ? (
          <EmptyState icon={CalendarDays} title="No months with data yet." />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="group" aria-label="Months to compare">
            {comparePool.map(p => {
              const active = selected.some(s => s.key === p.key);
              const atMax = !active && selected.length >= 6;
              return (
                <button
                  key={p.key}
                  onClick={() => onToggle(p.key)}
                  disabled={atMax}
                  aria-pressed={active}
                  style={{
                    padding: '6px 12px', borderRadius: 99, cursor: atMax ? 'default' : 'pointer', fontFamily: 'inherit',
                    fontSize: '0.75rem', fontWeight: 600,
                    background: active ? 'var(--brand-600)' : 'var(--bg-surface)',
                    color: active ? '#fff' : atMax ? 'var(--text-300)' : 'var(--text-600)',
                    border: active ? '1px solid var(--brand-600)' : '1px solid var(--border-default)',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        )}
        {selected.length < 2 && comparePool.length > 0 && (
          <div role="alert" style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--amber-600)', fontWeight: 600 }}>
            Select at least 2 months to compare.
          </div>
        )}
      </div>

      {selected.length >= 2 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {/* Income vs expenses */}
          <div className="panel" style={{ padding: '18px 20px' }}>
            <div style={panelTitle}>Income vs expenses</div>
            <ChartBox label="Income vs expenses comparison" summary="Grouped bars of income and expenses per selected month." height={220}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={selected} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => formatCurrencyShort(v, currency)} width={58} />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="income" name="Income" fill={theme.income} radius={[3, 3, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="expenses" name="Regular" stackId="exp" fill={theme.expenses} maxBarSize={24} />
                  <Bar dataKey="majorExpenses" name="Paid from existing balance" stackId="exp" fill={theme.major} radius={[3, 3, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </div>

          {/* Category spending grouped by month */}
          <div className="panel" style={{ padding: '18px 20px' }}>
            <div style={panelTitle}>Category spending (top {compareCats.length})</div>
            <ChartBox label="Category spending by month" summary="Grouped bars of spending per top category for the selected months." height={220}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={catCompareData} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => formatCurrencyShort(v, currency)} />
                  <YAxis type="category" dataKey="category" tick={{ fontSize: 10, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} width={86} />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {selected.map((p, i) => (
                    <Bar key={p.key} dataKey={p.label} name={p.label} fill={theme.series[i % theme.series.length]} maxBarSize={14} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </div>

          {/* Savings */}
          <div className="panel" style={{ padding: '18px 20px' }}>
            <div style={panelTitle}>Savings</div>
            <ChartBox label="Monthly savings comparison" summary="Bar chart of net savings per selected month; negative bars are red." height={220}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={selected} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => formatCurrencyShort(v, currency)} width={58} />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <ReferenceLine y={0} stroke={theme.axis} />
                  <Bar dataKey="savings" name="Savings" radius={[3, 3, 0, 0]} maxBarSize={28}>
                    {selected.map((p, i) => (
                      <Cell key={i} fill={p.savings >= 0 ? theme.savings : theme.expenses} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </div>

          {/* Budget utilisation */}
          <div className="panel" style={{ padding: '18px 20px' }}>
            <div style={panelTitle}>Budget utilisation</div>
            <ChartBox label="Budget utilisation percent per month" summary="Bar chart of budget utilisation with 80 and 100 percent reference lines." height={220}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={selected} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} width={44} />
                  <Tooltip content={({ active, label, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = selected.find(s => s.label === label);
                    if (p && p.budget === null) {
                      return (
                        <div style={{ background: theme.tooltipBg, border: `1px solid ${theme.tooltipBorder}`, borderRadius: 8, padding: '8px 12px', fontSize: '0.72rem', color: theme.tooltipText }}>
                          <strong>{label}</strong><br />No budget
                        </div>
                      );
                    }
                    return <ChartTooltip active={active} label={label} payload={payload} currency={currency} format="percent" />;
                  }} />
                  <ReferenceLine y={100} stroke={theme.expenses} strokeDasharray="4 3" label={{ value: '100%', fontSize: 9, fill: theme.expenses, position: 'right' }} />
                  <ReferenceLine y={80} stroke={theme.budget} strokeDasharray="4 3" label={{ value: '80%', fontSize: 9, fill: theme.budget, position: 'right' }} />
                  <Bar dataKey="budgetUsedPct" name="Budget used" radius={[3, 3, 0, 0]} maxBarSize={28}>
                    {selected.map((p, i) => (
                      <Cell key={i} fill={p.budgetUsedPct === null ? 'transparent' : p.budgetUsedPct >= 100 ? theme.expenses : p.budgetUsedPct >= 80 ? theme.budget : theme.income} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </div>
        </div>
      )}
    </>
  );
}
