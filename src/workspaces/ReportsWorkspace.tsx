'use client';

import { useRef, useState } from 'react';
import { FileSpreadsheet, FileText, FileDown, Loader2 } from 'lucide-react';
import { useBudgetStore } from '@/store/budgetStore';
import { formatCurrency } from '@/utils/currency';
import { formatFinancialPeriodRange, getFinancialMonthRange, todayLocalISO } from '@/utils/financialCycle';
import { applyTransactionFilters, EMPTY_FILTERS, TxnRow } from '@/lib/transactionFilters';
import { buildMonthlySeries, withMoM } from '@/lib/trends';
import { useBalanceLedger } from '@/hooks/useBalanceLedger';
import { summarizeTax } from '@/lib/tax';
import { availableBalanceOn } from '@/lib/balance';
import { toCSV } from '@/lib/export/csv';
import {
  transactionsDataset, monthlySummaryDataset, categorySpendingDataset,
  budgetReportDataset, taxDataset, majorExpensesDataset, Dataset, BudgetReportDataset,
} from '@/lib/export/datasets';
import { buildReportHTML } from '@/lib/export/pdfReport';
import { downloadText } from '@/lib/export/download';
import { printHTML } from '@/lib/export/print';
import DateInput from '@/components/DateInput';
import { exportToExcel, exportDatasetToExcel } from '@/utils/exportToExcel';
import TaxSummaryPanel from '@/components/TaxSummaryPanel';

type ReportType = 'transactions' | 'monthly' | 'category' | 'budget' | 'major' | 'tax';
type ReportRange = 'period' | '3' | '6' | '12' | 'custom';

// Report types that can be exported as an .xlsx workbook
const EXCEL_TYPES: ReportType[] = ['transactions', 'monthly'];

const REPORT_LABELS: Record<ReportType, string> = {
  transactions: 'Transactions', monthly: 'Monthly summary', category: 'Category spending',
  budget: 'Budget report', major: 'Major expenses', tax: 'Tax report',
};

const RANGE_OPTIONS: { value: ReportRange; label: string }[] = [
  { value: 'period', label: 'This period' },
  { value: '3', label: 'Last 3 months' },
  { value: '6', label: 'Last 6 months' },
  { value: '12', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom range' },
];

export default function ReportsWorkspace({ initialFormat }: { /** Test/SSR hook: seed the export format. */ initialFormat?: 'csv' | 'pdf' | 'excel' } = {}) {
  const {
    expenses, income, categories,
    selectedMonth, selectedYear, selectedCity, excludedCategoryIds,
    budgetCategoryIds, getMonthlyBudget, cycleSchedule, currency,
    categoryBudgets, openingBalance,
  } = useBudgetStore();
  const ledger = useBalanceLedger();

  const reportPanelRef = useRef<HTMLDivElement>(null);

  // ── Reports & Exports card ────────────────────────────────────────────────
  const [reportType, setReportType] = useState<ReportType>('transactions');
  const [range, setRange]           = useState<ReportRange>('period');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo]     = useState('');
  const [format, setFormat]         = useState<'csv' | 'pdf' | 'excel'>(initialFormat ?? 'csv');
  const [generating, setGenerating] = useState(false);
  const [reportError, setReportError] = useState('');

  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--text-400)',
    textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 5,
  };
  const selectStyle: React.CSSProperties = {
    width: '100%', padding: '8px 11px', borderRadius: 'var(--r-sm)', fontSize: '0.8125rem',
    background: 'var(--bg-surface)', border: '1px solid var(--border-default)',
    color: 'var(--text-700)', fontFamily: 'inherit', outline: 'none',
  };

  /** Series covering the chosen range (custom → months intersecting it, capped at 24 back). */
  const rangeSeries = () => {
    const months = range === 'period' ? 1 : range === 'custom' ? 24 : parseInt(range, 10);
    const s = buildMonthlySeries(expenses, income, {
      endMonth: selectedMonth, endYear: selectedYear, months,
      financialCycleStart: cycleSchedule, selectedCity, excludedCategoryIds,
      budgetCategoryIds, getBudget: getMonthlyBudget,
    });
    if (range !== 'custom') return s;
    return s.filter(p => p.start <= customTo && p.end >= customFrom);
  };

  /** Transactions respecting global scoping (city + excluded categories) over the range. */
  const rangeRows = (): TxnRow[] => {
    const { start, end } = getFinancialMonthRange(selectedMonth, selectedYear, cycleSchedule);
    const f = range === 'period'
      ? EMPTY_FILTERS
      : range === 'custom'
        ? { ...EMPTY_FILTERS, dateFrom: customFrom, dateTo: customTo }
        : EMPTY_FILTERS; // N-month ranges are handled via the series bounds below
    // For N-month ranges, bound the filter to the oldest covered period's start
    let dateFrom = f.dateFrom, dateTo = f.dateTo;
    if (range !== 'period' && range !== 'custom') {
      const s = rangeSeries();
      if (s.length) { dateFrom = s[0].start; dateTo = s[s.length - 1].end; }
    }
    return applyTransactionFilters(expenses, income,
      { ...f, dateFrom, dateTo },
      { periodStart: start, periodEnd: end, selectedCity, excludedCategoryIds, categories });
  };

  const rangeLabel = (): string => {
    if (range === 'period') return formatFinancialPeriodRange(selectedMonth, selectedYear, cycleSchedule);
    if (range === 'custom') return `${customFrom} → ${customTo}`;
    const s = rangeSeries();
    return s.length ? `${s[0].start} → ${s[s.length - 1].end}` : '—';
  };

  /** Date bounds for report types that filter entries by date (major expenses). */
  const rangeBounds = (): { from: string; to: string } | undefined => {
    if (range === 'custom') return { from: customFrom, to: customTo };
    const s = rangeSeries();
    if (s.length === 0) return undefined;
    return { from: s[0].start, to: s[s.length - 1].end };
  };

  const buildDataset = (): { dataset: Dataset; title: string; rangeText: string } => {
    const title = REPORT_LABELS[reportType];
    const rangeText = rangeLabel();
    switch (reportType) {
      case 'transactions':
        return { title, rangeText, dataset: transactionsDataset(rangeRows(), categories) };
      case 'monthly':
        return { title, rangeText, dataset: monthlySummaryDataset(withMoM(rangeSeries()), ledger) };
      case 'category':
        return { title, rangeText, dataset: categorySpendingDataset(rangeRows(), categories) };
      case 'budget':
        return { title, rangeText, dataset: budgetReportDataset(rangeSeries(), categoryBudgets, categories) };
      case 'major': {
        const b = rangeBounds();
        const expensesOnly = rangeRows()
          .filter((r): r is Extract<TxnRow, { _type: 'expense' }> => r._type === 'expense');
        const atEnd = availableBalanceOn(
          { baseline: openingBalance, expenses, income, financialCycleStart: cycleSchedule }, b?.to ?? todayLocalISO());
        return { title, rangeText, dataset: majorExpensesDataset(expensesOnly, categories, b, atEnd) };
      }
      case 'tax':
        return { title, rangeText, dataset: taxDataset(summarizeTax(rangeRows(), categories)) };
    }
  };

  const generateReport = async () => {
    setReportError('');
    if (range === 'custom') {
      if (!customFrom || !customTo) { setReportError('Pick both a start and end date.'); return; }
      if (customFrom > customTo) { setReportError('Start date must be on or before the end date.'); return; }
    }
    setGenerating(true);
    try {
      const { dataset, title, rangeText } = buildDataset();
      const extra = (dataset as BudgetReportDataset).categorySection;
      if (format === 'excel') {
        if (reportType === 'monthly') {
          exportDatasetToExcel(dataset, `${title} — ${rangeText}`, `spendwise-${reportType}-${range === 'custom' ? 'custom' : range}`);
        } else {
          const b = rangeBounds() ?? { from: '', to: '' };
          const scoped = rangeRows();
          const fe = scoped.filter((r): r is Extract<TxnRow, { _type: 'expense' }> => r._type === 'expense');
          const fi = scoped.filter((r): r is Extract<TxnRow, { _type: 'income' }> => r._type === 'income');
          exportToExcel(fe, fi, categories, { scope: 'range', from: b.from, to: b.to, label: `${title} — ${rangeText}` }, currency);
        }
      } else if (format === 'csv') {
        let csv = toCSV(dataset.columns, dataset.rows, dataset.totals);
        if (extra) csv += toCSV(extra.columns, extra.rows).slice(1); // strip second BOM
        downloadText(csv,
          `spendwise-${reportType}-${range === 'custom' ? 'custom' : range}.csv`, 'text/csv');
      } else {
        const html = buildReportHTML({
          title: `${title} Report`,
          subtitle: 'Spendwise',
          dateRangeLabel: rangeText,
          currency,
          summary: dataset.summary
            ? dataset.summary.filter(s => s.value !== '').map(s => ({ label: s.label, value: typeof s.value === 'number' ? formatCurrency(s.value, currency) : s.value }))
            : dataset.totals
              ? Object.entries(dataset.totals).filter(([, v]) => v !== '' && v !== undefined).slice(0, 5)
                  .map(([k, v]) => ({ label: k, value: typeof v === 'number' ? formatCurrency(v as number, currency) : String(v) }))
              : [],
          sections: [
            { kind: 'table', title, columns: dataset.columns, rows: dataset.rows, totalsRow: dataset.totals },
            ...(extra ? [{ kind: 'table' as const, title: 'Category budgets', columns: extra.columns, rows: extra.rows }] : []),
          ],
        });
        printHTML(html, `spendwise-${reportType}`);
      }
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ maxWidth: 1400 }}>

      {/* ── Header ── */}
      <div className="ws-header">
        <div>
          <h1 className="ws-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 'var(--r-md)',
              background: 'var(--brand-50)', border: '1px solid var(--brand-100)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <FileText size={16} style={{ color: 'var(--brand-600)' }} />
            </div>
            Reports
          </h1>
          <p className="ws-subtitle">Data exports · Tax summary · Historical analytics</p>
        </div>
        <button
          onClick={() => {
            setReportType('transactions');
            setFormat('excel');
            reportPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            reportPanelRef.current?.focus();
          }}
          className="ws-cta-btn"
          style={{ background: 'var(--green-600)', color: '#fff', borderColor: 'var(--green-700)', boxShadow: 'var(--shadow-green)' }}
        >
          <FileSpreadsheet size={13} /> Export to Excel
        </button>
      </div>

      {/* ── Reports & Exports ── */}
      <div ref={reportPanelRef} tabIndex={-1} className="panel" style={{ padding: '18px 22px', marginBottom: 24, outline: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <FileDown size={14} style={{ color: 'var(--brand-600)' }} />
          <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-400)', textTransform: 'uppercase', letterSpacing: '0.09em' }}>
            Reports &amp; Exports
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={labelStyle}>Report</label>
            <select aria-label="Report type" value={reportType} onChange={e => {
              const t = e.target.value as ReportType;
              setReportType(t);
              if (!EXCEL_TYPES.includes(t) && format === 'excel') setFormat('csv');
            }} style={selectStyle}>
              {(Object.keys(REPORT_LABELS) as ReportType[]).map(t => (
                <option key={t} value={t}>{REPORT_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Range</label>
            <select aria-label="Report range" value={range} onChange={e => setRange(e.target.value as ReportRange)} style={selectStyle}>
              {RANGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {range === 'custom' && (
            <>
              <div>
                <label style={labelStyle}>From</label>
                <DateInput value={customFrom} onChange={setCustomFrom} />
              </div>
              <div>
                <label style={labelStyle}>To</label>
                <DateInput value={customTo} onChange={setCustomTo} />
              </div>
            </>
          )}
          <div>
            <label style={labelStyle}>Format</label>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['csv', 'pdf', 'excel'] as const).map(f => {
                const disabled = f === 'excel' && !EXCEL_TYPES.includes(reportType);
                return (
                  <button
                    key={f}
                    onClick={() => !disabled && setFormat(f)}
                    disabled={disabled}
                    aria-pressed={format === f}
                    title={disabled ? 'Excel is available for the Transactions and Monthly summary reports' : undefined}
                    style={{
                      flex: 1, padding: '8px 0', borderRadius: 'var(--r-sm)', cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit',
                      fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase',
                      background: format === f ? 'var(--brand-600)' : 'var(--bg-surface)',
                      color: format === f ? '#fff' : disabled ? 'var(--text-300)' : 'var(--text-500)',
                      border: format === f ? '1px solid var(--brand-600)' : '1px solid var(--border-default)',
                      opacity: disabled ? 0.6 : 1,
                    }}
                  >
                    {f === 'csv' ? 'CSV' : f === 'pdf' ? 'PDF' : 'XLSX'}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <button
              onClick={generateReport}
              disabled={generating}
              className="ws-cta-btn"
              style={{
                width: '100%', justifyContent: 'center', padding: '8px 14px',
                background: 'var(--brand-600)', color: '#fff', borderColor: 'var(--brand-700)',
                opacity: generating ? 0.7 : 1,
              }}
            >
              {generating ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
              {generating ? 'Generating…' : 'Generate'}
            </button>
          </div>
        </div>
        {reportError && (
          <div role="alert" style={{ marginTop: 10, fontSize: '0.78rem', color: 'var(--red-500)', fontWeight: 600 }}>
            {reportError}
          </div>
        )}
        {range === 'custom' && (
          <div style={{ marginTop: 8, fontSize: '0.68rem', color: 'var(--text-400)' }}>
            Custom ranges cover the financial months they overlap (up to 24 months back).
          </div>
        )}
      </div>

      {/* ── Tax summary (deductible / non-deductible per tax year) ── */}
      <TaxSummaryPanel />

    </div>
  );
}
