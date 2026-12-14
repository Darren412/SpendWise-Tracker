'use client';

import { useMemo, useState } from 'react';
import {
  BarChart2, LineChart as LineChartIcon, CalendarRange,
  GitCompareArrows, CalendarClock, LayoutDashboard,
} from 'lucide-react';
import YearlySummary from '@/components/YearlySummary';
import Tabs, { TabPanel } from '@/components/Tabs';
import ErrorBoundary from '@/components/ErrorBoundary';
import ThisMonthTab from '@/components/analysis/ThisMonthTab';
import TrendsTab from '@/components/analysis/TrendsTab';
import CompareTab from '@/components/analysis/CompareTab';
import ForecastTab from '@/components/analysis/ForecastTab';
import { useBudgetStore } from '@/store/budgetStore';
import { todayLocalISO } from '@/utils/financialCycle';
import { buildMonthlySeries, withMoM, categoryTrends } from '@/lib/trends';

export type AnalysisTab = 'this-month' | 'trends' | 'yearly' | 'compare' | 'forecast';
const ANALYSIS_TABS: AnalysisTab[] = ['this-month', 'trends', 'yearly', 'compare', 'forecast'];
const PERIODS = [3, 6, 12] as const;

export default function AnalysisWorkspace({ initialTab }: { initialTab?: string }) {
  const {
    expenses, income, categories,
    selectedMonth, selectedYear, selectedCity,
    excludedCategoryIds, budgetCategoryIds, getMonthlyBudget,
    cycleSchedule, currency,
  } = useBudgetStore();

  const today = todayLocalISO();

  const [months, setMonths] = useState<3 | 6 | 12>(6);
  const [tab, setTab] = useState<AnalysisTab>(
    ANALYSIS_TABS.includes(initialTab as AnalysisTab) ? (initialTab as AnalysisTab) : 'this-month'
  );
  const [compareKeys, setCompareKeys] = useState<string[] | null>(null); // null = not yet customised

  // ── Series for the selected period ────────────────────────────────────────
  const seriesOpts = useMemo(() => ({
    financialCycleStart: cycleSchedule, selectedCity, excludedCategoryIds,
    budgetCategoryIds, getBudget: getMonthlyBudget, today,
  }), [cycleSchedule, selectedCity, excludedCategoryIds, budgetCategoryIds, getMonthlyBudget, today]);

  const series = useMemo(() =>
    withMoM(buildMonthlySeries(expenses, income, {
      ...seriesOpts, endMonth: selectedMonth, endYear: selectedYear, months,
    })),
    [expenses, income, seriesOpts, selectedMonth, selectedYear, months]);

  const catTrends = useMemo(() => categoryTrends(series, categories), [series, categories]);

  // ── Compare pool: last 24 financial months that have any activity ─────────
  const comparePool = useMemo(() =>
    buildMonthlySeries(expenses, income, {
      ...seriesOpts, endMonth: selectedMonth, endYear: selectedYear, months: 24,
    }).filter(p => p.txnCount > 0 || p.income > 0),
    [expenses, income, seriesOpts, selectedMonth, selectedYear]);

  const selected = useMemo(() => {
    const keys = compareKeys ?? comparePool.slice(-3).map(p => p.key);
    return comparePool.filter(p => keys.includes(p.key));
  }, [compareKeys, comparePool]);

  const toggleCompare = (key: string) => {
    const cur = (compareKeys ?? comparePool.slice(-3).map(p => p.key));
    const next = cur.includes(key) ? cur.filter(k => k !== key) : [...cur, key];
    if (next.length <= 6) setCompareKeys(next);
  };

  return (
    <div>
      {/* ── Header ── */}
      <div className="ws-header">
        <div>
          <h1 className="ws-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 'var(--r-md)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <BarChart2 size={16} style={{ color: 'var(--brand-600)' }} />
            </div>
            Analysis
          </h1>
          <p className="ws-subtitle">Spending, trends &amp; forecast</p>
        </div>
        {/* Period length — only the series-driven tabs use it */}
        {(tab === 'trends' || tab === 'compare' || tab === 'forecast') && (
          <div className="ws-tab-bar" role="group" aria-label="Period length">
            {PERIODS.map(p => (
              <button key={p} className={`ws-tab${months === p ? ' active' : ''}`} onClick={() => setMonths(p)}>
                {p}M
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Tabs ── */}
      <Tabs
        ariaLabel="Analysis sections"
        style={{ marginBottom: 16, alignSelf: 'flex-start' }}
        active={tab}
        onChange={id => setTab(id as AnalysisTab)}
        tabs={[
          { id: 'this-month', label: 'This Month', Icon: LayoutDashboard },
          { id: 'trends', label: 'Trends', Icon: LineChartIcon },
          { id: 'yearly', label: 'Yearly', Icon: CalendarRange },
          { id: 'compare', label: 'Compare', Icon: GitCompareArrows },
          { id: 'forecast', label: 'Forecast', Icon: CalendarClock },
        ]}
      />

      {tab === 'this-month' && (
        <TabPanel tabId="this-month"><ErrorBoundary name="This month"><ThisMonthTab /></ErrorBoundary></TabPanel>
      )}
      {tab === 'trends' && (
        <TabPanel tabId="trends"><ErrorBoundary name="Trends"><TrendsTab series={series} catTrends={catTrends} months={months} currency={currency} /></ErrorBoundary></TabPanel>
      )}
      {tab === 'yearly' && (
        <TabPanel tabId="yearly"><ErrorBoundary name="Yearly summary"><YearlySummary /></ErrorBoundary></TabPanel>
      )}
      {tab === 'compare' && (
        <TabPanel tabId="compare"><ErrorBoundary name="Compare"><CompareTab comparePool={comparePool} selected={selected} onToggle={toggleCompare} currency={currency} /></ErrorBoundary></TabPanel>
      )}
      {tab === 'forecast' && (
        <TabPanel tabId="forecast"><ErrorBoundary name="Forecast"><ForecastTab series={series} currency={currency} /></ErrorBoundary></TabPanel>
      )}
    </div>
  );
}
