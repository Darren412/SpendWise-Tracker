'use client';

import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import { Activity, Info } from 'lucide-react';
import { useBudgetStore } from '@/store/budgetStore';
import { useRegularExpenses } from '@/hooks/useRegularExpenses';
import { currencySymbol, formatCurrency, formatCurrencyShort } from '@/utils/currency';
import { getFinancialMonthRange } from '@/utils/financialCycle';
import { buildMonthHistory, buildPrediction } from '@/utils/aiInsights';
import { forecast, ForecastPoint } from '@/lib/forecast';
import type { MonthPointMoM } from '@/lib/trends';
import { useChartTheme } from '@/components/charts/chartTheme';
import ChartTooltip from '@/components/charts/ChartTooltip';
import { panelTitle, thStyle, tdStyle, ChartBox } from './TrendsTab';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/**
 * "This month's projection" — moved from Insights' Forecast tab: spent so far,
 * daily burn, projected total, projected savings vs income, risk level and a
 * budget progress bar. Uses regular spend only (balance-funded outflows are
 * excluded by useRegularExpenses, matching Insights' semantics).
 */
function ThisMonthProjection() {
  const {
    income, selectedMonth, selectedYear, selectedCity,
    excludedCategoryIds, cycleSchedule, currency,
  } = useBudgetStore();

  const sym = currencySymbol(currency);
  const { start, end } = getFinancialMonthRange(selectedMonth, selectedYear, cycleSchedule);
  const regularAll = useRegularExpenses();
  const selectedMonthLabel = `${MONTH_NAMES[parseInt(selectedMonth) - 1]} ${selectedYear}`;

  const periodExpenses = useMemo(() =>
    regularAll.filter(e => {
      const d = new Date(e.date + 'T00:00:00');
      return d >= start && d <= end &&
        (selectedCity === 'Both' || !e.city || e.city === selectedCity) &&
        (excludedCategoryIds.length === 0 || !excludedCategoryIds.includes(e.category));
    }),
    [regularAll, start, end, selectedCity, excludedCategoryIds]);

  const totalIncome = useMemo(() =>
    income.filter(i => { const d = new Date(i.date + 'T00:00:00'); return d >= start && d <= end; })
      .reduce((s, i) => s + i.amount, 0),
    [income, start, end]);

  const monthHistory = useMemo(() =>
    buildMonthHistory(regularAll, income, selectedMonth, selectedYear, cycleSchedule, 6),
    [regularAll, income, selectedMonth, selectedYear, cycleSchedule]);

  const prediction = useMemo(() =>
    buildPrediction(periodExpenses, monthHistory, start, end, totalIncome),
    [periodExpenses, monthHistory, start, end, totalIncome]);

  const spentSoFar = periodExpenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div
      className="ai-forecast-banner"
      style={{
        background: prediction.riskLevel === 'high' ? 'var(--red-50)' : prediction.riskLevel === 'medium' ? 'var(--amber-50)' : 'var(--green-50)',
        borderColor: prediction.riskLevel === 'high' ? 'var(--red-200)' : prediction.riskLevel === 'medium' ? 'var(--amber-200)' : 'var(--green-200)',
        marginBottom: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: prediction.riskLevel === 'high' ? 'var(--red-100)' : prediction.riskLevel === 'medium' ? 'var(--amber-100)' : 'var(--green-100)',
          color: prediction.riskLevel === 'high' ? 'var(--danger-text)' : prediction.riskLevel === 'medium' ? 'var(--warning-text)' : 'var(--success-text)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Activity size={16} />
        </div>
        <div>
          <div style={{ fontSize: '0.9375rem', fontWeight: 800, color: 'var(--text-800)' }}>This month&rsquo;s projection — {selectedMonthLabel}</div>
          <div style={{ fontSize: '0.75rem', color: prediction.riskLevel === 'high' ? 'var(--danger-text)' : prediction.riskLevel === 'medium' ? 'var(--warning-text)' : 'var(--success-text)', fontWeight: 600 }}>
            Risk: {prediction.riskLevel.charAt(0).toUpperCase() + prediction.riskLevel.slice(1)} · {prediction.riskReason}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
        {[
          { label: 'Spent So Far',      value: `${sym}${Math.round(spentSoFar).toLocaleString('en-IN')}`, note: `${prediction.daysRemaining} days left` },
          { label: 'Daily Burn Rate',   value: `${sym}${Math.round(prediction.dailyBurnRate).toLocaleString('en-IN')}`, note: 'per day avg' },
          { label: 'Projected Total',   value: `${sym}${Math.round(prediction.projectedMonthEnd).toLocaleString('en-IN')}`, note: 'by period end', bold: true },
          { label: 'Projected Savings', value: totalIncome > 0 ? `${sym}${Math.round(Math.max(0, prediction.projectedSavings)).toLocaleString('en-IN')}` : '—', note: totalIncome > 0 ? `${Math.max(0, Math.round(prediction.projectedSavings / totalIncome * 100))}% of income` : 'add income' },
          { label: 'Historical Avg',    value: prediction.previousAvgMonthly > 0 ? `${sym}${Math.round(prediction.previousAvgMonthly).toLocaleString('en-IN')}` : '—', note: 'past periods' },
        ].map(item => (
          <div key={item.label} style={{ padding: '10px 14px', background: 'rgba(255,255,255,0.7)', borderRadius: 10, border: '1px solid rgba(0,0,0,0.06)' }}>
            <div style={{ fontSize: '0.6875rem', fontWeight: 700, color: 'var(--text-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>{item.label}</div>
            <div style={{ fontSize: item.bold ? '1.0625rem' : '0.9375rem', fontWeight: 800, color: 'var(--text-800)', fontVariantNumeric: 'tabular-nums' }}>{item.value}</div>
            <div style={{ fontSize: '0.625rem', color: 'var(--text-400)', marginTop: 2 }}>{item.note}</div>
          </div>
        ))}
      </div>

      {/* Progress bar: spent vs projected vs income */}
      {totalIncome > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: 'var(--text-500)' }}>Budget Progress</span>
            <span style={{ fontSize: '0.6875rem', fontWeight: 700, color: 'var(--text-500)' }}>
              {Math.round((spentSoFar / totalIncome) * 100)}% of income used
            </span>
          </div>
          <div style={{ height: 8, background: 'var(--border-default)', borderRadius: 99, overflow: 'hidden', position: 'relative' }}>
            {/* Spent */}
            <div style={{
              position: 'absolute', left: 0, top: 0, height: '100%',
              width: `${Math.min(100, Math.round((spentSoFar / totalIncome) * 100))}%`,
              background: '#ef4444', borderRadius: 99, transition: 'width 0.5s ease',
            }} />
            {/* Projected overlay */}
            {prediction.daysRemaining > 0 && (
              <div style={{
                position: 'absolute', left: 0, top: 0, height: '100%',
                width: `${Math.min(100, Math.round((prediction.projectedMonthEnd / totalIncome) * 100))}%`,
                background: 'rgba(239,68,68,0.25)', borderRadius: 99,
              }} />
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
            <span style={{ fontSize: '0.5625rem', color: 'var(--text-400)' }}>{sym}0</span>
            <span style={{ fontSize: '0.5625rem', color: 'var(--danger-text)', fontWeight: 700 }}>Projected: {Math.min(100, Math.round((prediction.projectedMonthEnd / totalIncome) * 100))}%</span>
            <span style={{ fontSize: '0.5625rem', color: 'var(--text-400)' }}>Income {sym}{Math.round(totalIncome).toLocaleString('en-IN')}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ForecastTab({ series, currency }: {
  series: MonthPointMoM[];
  currency: string;
}) {
  const theme = useChartTheme();

  // ── Forecast (rolling-average over the selected window) ───────────────────
  const fc = useMemo(() => forecast(series, 3), [series]);

  // Combined actual + forecast chart data (last 6 actuals + forecast points)
  const forecastChartData = useMemo(() => {
    if (fc.status !== 'ok') return [];
    const actuals = series.slice(-6).map(p => ({
      label: p.label, expenses: p.expenses, kind: p.isComplete ? 'actual' : 'todate',
      low: undefined as number | undefined, high: undefined as number | undefined,
    }));
    const fwd = fc.points.map((p: ForecastPoint) => ({
      label: p.label, expenses: p.expenses, kind: 'forecast' as const,
      low: p.low, high: p.high,
    }));
    return [...actuals, ...fwd];
  }, [fc, series]);

  return (
    <>
      <ThisMonthProjection />

      {fc.status === 'insufficient' ? (
        <div className="panel" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>📉</div>
          <div style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-700)', marginBottom: 6 }}>
            Need {fc.monthsNeeded} complete months of data — you have {fc.monthsAvailable}
          </div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-400)' }}>
            Keep logging transactions — forecasts appear once enough complete months exist.
          </div>
        </div>
      ) : (
        <>
          <div className="panel" style={{ padding: '20px 24px', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              <div style={panelTitle}>Next 3 months</div>
              {/* Legend */}
              <div style={{ display: 'flex', gap: 14, fontSize: '0.72rem', color: 'var(--text-500)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: theme.expenses, display: 'inline-block' }} /> Actual
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: 'transparent', border: `2px solid ${theme.expenses}`, display: 'inline-block' }} /> Actual to date
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: theme.forecastDim, border: `1.5px dashed ${theme.forecast}`, display: 'inline-block' }} /> Forecast (estimate)
                </span>
              </div>
            </div>

            <ChartBox
              label="Expense forecast chart"
              summary={`Bar chart of the last ${Math.min(6, series.length)} actual months plus 3 forecast months using a rolling average.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecastChartData} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: theme.axis }} axisLine={{ stroke: theme.grid }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: theme.axis }} axisLine={false} tickLine={false} tickFormatter={v => formatCurrencyShort(v, currency)} width={58} />
                  <Tooltip content={({ active, label, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0]?.payload as { kind?: string; low?: number; high?: number } | undefined;
                    const footer = d?.kind === 'forecast' && d.low !== undefined && d.high !== undefined
                      ? [`Expected range: ${formatCurrencyShort(d.low, currency)} – ${formatCurrencyShort(d.high, currency)}`]
                      : d?.kind === 'todate' ? ['Month still in progress — actual to date'] : undefined;
                    return <ChartTooltip active={active} label={label} payload={payload} currency={currency} footer={footer} />;
                  }} />
                  <Bar dataKey="expenses" name="Expenses" maxBarSize={32} radius={[4, 4, 0, 0]}>
                    {forecastChartData.map((d, i) => (
                      <Cell
                        key={i}
                        fill={d.kind === 'forecast' ? theme.forecastDim : d.kind === 'todate' ? 'transparent' : theme.expenses}
                        stroke={d.kind === 'forecast' ? theme.forecast : d.kind === 'todate' ? theme.expenses : 'none'}
                        strokeWidth={d.kind === 'actual' ? 0 : 1.5}
                        strokeDasharray={d.kind === 'actual' ? undefined : '4 3'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, fontSize: '0.72rem', color: 'var(--text-400)' }}>
              <Info size={12} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                <strong style={{ color: 'var(--text-600)' }}>{fc.method}</strong>
                {' — '}estimates based on your past {fc.basis.length} complete months, not a guarantee.
                {' '}Major expenses paid from the existing balance are excluded from forecasts.
              </span>
            </div>
          </div>

          {/* Forecast table */}
          <div className="panel" style={{ padding: '20px 24px' }}>
            <div style={panelTitle}>Forecast breakdown</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, textAlign: 'left' }}>Month</th>
                    <th style={thStyle}>Est. income</th>
                    <th style={thStyle}>Est. expenses</th>
                    <th style={thStyle}>Est. savings</th>
                    <th style={thStyle}>Expense range</th>
                  </tr>
                </thead>
                <tbody>
                  {fc.points.map(p => (
                    <tr key={p.key}>
                      <td style={{ ...tdStyle, textAlign: 'left', fontWeight: 700, color: 'var(--text-900)' }}>
                        {p.label}
                        <span style={{ marginLeft: 6, fontSize: '0.62rem', fontWeight: 800, color: 'var(--brand-600)', textTransform: 'uppercase' }}>estimate</span>
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--green-600)', fontWeight: 600 }}>{formatCurrency(p.income, currency)}</td>
                      <td style={{ ...tdStyle, color: 'var(--red-500)', fontWeight: 600 }}>{formatCurrency(p.expenses, currency)}</td>
                      <td style={{ ...tdStyle, color: p.savings >= 0 ? 'var(--green-600)' : 'var(--red-500)', fontWeight: 700 }}>{formatCurrency(p.savings, currency)}</td>
                      <td style={tdStyle}>{formatCurrencyShort(p.low, currency)} – {formatCurrencyShort(p.high, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
