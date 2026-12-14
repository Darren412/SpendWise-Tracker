import { describe, it, expect } from 'vitest';
import type { Expense, Income, Category, RecurringRule, SavingsGoal, OpeningBalanceBaseline } from '@/types';
import { applyTransactionFilters, EMPTY_FILTERS, type TxnRow } from '@/lib/transactionFilters';
import { buildMonthlySeries, withMoM } from '@/lib/trends';
import { forecast } from '@/lib/forecast';
import { analyzeSavings } from '@/lib/savings';
import { buildBalanceLedger, availableBalanceOn } from '@/lib/balance';
import { fundingParts, fundingSource } from '@/lib/funding';
import { summarizeTax, taxYearForDate } from '@/lib/tax';
import { generateDue } from '@/lib/recurring';
import {
  transactionsDataset, monthlySummaryDataset, categorySpendingDataset,
  budgetReportDataset, taxDataset, majorExpensesDataset,
} from '@/lib/export/datasets';
import { toCSV } from '@/lib/export/csv';
import { buildReportHTML } from '@/lib/export/pdfReport';
import {
  getFinancialPeriod, getFinancialMonthRange, normalizeSchedule,
  scheduleFromLegacy,
} from '@/utils/financialCycle';
import type { CycleSchedule } from '@/types';

// ── Legacy-shaped data: records written by older versions ──────────────────
// Missing optional fields (funding, tax, recurringId, payee, notes, city,
// income.category, income.source), legacy 'reserve' funding, categories with
// extra fields, unlabelled month/year, malformed rows.
const CATEGORIES = [
  { id: 'c1', name: 'Rent', color: '#111', icon: '🏠' },
  { id: 'c2', name: 'Food', color: '#222', icon: '🍜', budget: 5000 },     // legacy extra field
  { id: 'c3', color: '#333' },                                             // no name/icon
  { id: 'c9', name: 'Salary', color: '#444', icon: '💼', type: 'income' },
] as unknown as Category[];

const EXPENSES = [
  { id: 'e1', category: 'c1', description: 'Rent', amount: 20000, date: '2026-11-26', month: '12', year: 2026 },
  { id: 'e2', category: 'c2', amount: 120, date: '2026-12-02', month: '12', year: 2026 },           // no description/city/payee/notes/funding
  { id: 'e3', category: 'ghost', description: 'Orphan cat', amount: 50, date: '2026-12-03', month: '12', year: 2026 },
  { id: 'e4', category: 'c1', description: 'Car down payment', amount: 300000, date: '2026-12-05', month: '01', year: 2027,
    funding: { source: 'split', reserveAmount: 250000 } },                                          // legacy split w/ reserveAmount → balance
  { id: 'e5', category: 'c1', description: 'Null funding', amount: 10, date: '2026-12-06', month: '12', year: 2026, funding: null },
  { id: 'e6', category: 'c1', description: 'Unlabelled', amount: 77, date: '2026-10-10' },          // missing month/year labels
  { id: 'e7', category: 'c1', description: 'Bad date', amount: 5, date: 'garbage', month: '12', year: 2026 },
] as unknown as Expense[];

const INCOME = [
  { id: 'i1', amount: 100000, date: '2026-11-28', month: '12', year: 2026 },                        // no source, no category
  { id: 'i2', source: 'Bonus', amount: 15000, date: '2026-12-10', month: '01', year: 2027, category: 'c9' },
  { id: 'i3', amount: 999, date: '2026-12-11', month: '12', year: 2026, category: 'ghost' },
] as unknown as Income[];

const RULES = [
  { id: 'r1', type: 'expense', category: 'c1', description: 'Netflix', amount: 649,
    frequency: 'monthly', startDate: '2026-10-15', createdAt: '2026-10-01' },                        // no paused/endDate/generatedThrough/city/funding/tax
  { id: 'r2', type: 'income', category: 'c9', description: 'Salary', amount: 100000,
    frequency: 'monthly', startDate: '2026-11-01', createdAt: '2026-10-25' },
] as unknown as RecurringRule[];

const BASELINE: OpeningBalanceBaseline = {
  startYear: 2026, amount: 1000000, effectiveDate: '2026-01-25', createdAt: '2026-01-01T00:00:00', updatedAt: '2026-01-01T00:00:00',
};

const SCHEDULE: CycleSchedule = [
  { from: null, startDay: 25 },
  { from: '2027-01', startDay: 1 },   // year-rollover edge: Dec-2026 period ends Dec 31
];

const TODAY = '2026-12-15';

const finite = (n: unknown): boolean => typeof n !== 'number' || Number.isFinite(n);
const allFinite = (obj: Record<string, unknown>): boolean => Object.values(obj).every(finite);

// ─────────────────────────────────────────────────────────────────────────────

describe('legacy data robustness — pure pipelines', () => {
  it('applyTransactionFilters tolerates missing optional fields', () => {
    const rows = applyTransactionFilters(EXPENSES, INCOME, EMPTY_FILTERS, {
      periodStart: new Date(2026, 10, 25), periodEnd: new Date(2026, 11, 24),
      selectedCity: 'Both', excludedCategoryIds: [], categories: CATEGORIES,
    });
    expect(rows.every(r => r._type === 'expense' || r._type === 'income')).toBe(true);
    // search across missing payee/notes/source must not throw
    const searched = applyTransactionFilters(EXPENSES, INCOME, { ...EMPTY_FILTERS, search: 'x' }, {
      periodStart: new Date(2020, 0, 1), periodEnd: new Date(2030, 0, 1),
      selectedCity: 'Both', excludedCategoryIds: [], categories: CATEGORIES,
    });
    expect(Array.isArray(searched)).toBe(true);
  });

  it('buildMonthlySeries + forecast produce finite numbers', () => {
    const series = buildMonthlySeries(EXPENSES, INCOME, {
      endMonth: '12', endYear: 2026, months: 6,
      financialCycleStart: SCHEDULE,
      selectedCity: 'Both', excludedCategoryIds: [], budgetCategoryIds: [],
      getBudget: () => 0, today: TODAY,
    });
    expect(series).toHaveLength(6);
    for (const p of series) {
      expect(finite(p.expenses)).toBe(true);
      expect(finite(p.actualExpenses)).toBe(true);
      expect(finite(p.netCashFlow)).toBe(true);
      expect(finite(p.majorExpenses)).toBe(true);
      expect(p.savingsRate === null || finite(p.savingsRate)).toBe(true);
    }
    const mom = withMoM(series);
    expect(mom.every(p => p.expensesMoM === null || finite(p.expensesMoM))).toBe(true);
    const fc = forecast(series);
    if (fc.status === 'ok') fc.points.forEach(p => expect(allFinite(p as unknown as Record<string, unknown>)).toBe(true));
  });

  it('analyzeSavings does not throw on missing descriptions/categories', () => {
    const out = analyzeSavings({
      expenses: EXPENSES, categories: CATEGORIES, recurring: RULES,
      categoryBudgets: {}, financialCycleStart: SCHEDULE,
      selectedMonth: '12', selectedYear: 2026, selectedCity: 'Both',
      excludedCategoryIds: [], baselineWindow: 3, today: TODAY,
      dismissed: [], mutedCategoryIds: [], spendingTargets: {}, currency: 'INR',
    });
    expect(['ok', 'insufficient']).toContain(out.status);
    if (out.status === 'ok') {
      expect(Array.isArray(out.opportunities)).toBe(true);
      out.opportunities.forEach(o => {
        expect(finite(o.estMonthly)).toBe(true);
        expect(finite(o.score)).toBe(true);
      });
      out.majorOutflows.forEach(o => expect(finite(o.amount)).toBe(true));
    }
  });

  it('buildBalanceLedger + availableBalanceOn are finite and count e4 once', () => {
    const ledger = buildBalanceLedger(EXPENSES, INCOME, BASELINE, {
      financialCycleStart: SCHEDULE, throughYear: 2027, today: TODAY,
    });
    expect(ledger.length).toBeGreaterThan(0);
    for (const y of ledger) {
      expect(finite(y.closing)).toBe(true);
      expect(y.regularExpenses + y.majorExpenses).toBeCloseTo(y.expenses, 6);
    }
    const bal = availableBalanceOn(
      { baseline: BASELINE, expenses: EXPENSES, income: INCOME, financialCycleStart: SCHEDULE },
      '2026-12-15');
    expect(bal).not.toBeNull();
    expect(Number.isFinite(bal!)).toBe(true);
  });

  it('funding helpers normalise legacy reserve and null funding', () => {
    const e4 = EXPENSES.find(e => e.id === 'e4')!;
    expect(fundingSource(e4)).toBe('split');
    expect(fundingParts(e4)).toEqual({ budget: 50000, balance: 250000 });
    // legacy fully-reserve rows normalise to fully balance-funded
    const legacy = { amount: 100, funding: { source: 'reserve' as const } };
    expect(fundingSource(legacy)).toBe('balance');
    expect(fundingParts(legacy)).toEqual({ budget: 0, balance: 100 });
    const e5 = EXPENSES.find(e => e.id === 'e5')!;
    expect(fundingSource(e5)).toBe('budget');
    expect(fundingParts(e5)).toEqual({ budget: 10, balance: 0 });
  });

  it('summarizeTax and taxYearForDate do not throw', () => {
    const rows = [
      ...EXPENSES.map(e => ({ ...e, _type: 'expense' as const })),
      ...INCOME.map(i => ({ ...i, _type: 'income' as const })),
    ];
    const summary = summarizeTax(rows, CATEGORIES);
    expect(typeof summary).toBe('object');
    expect(taxYearForDate('garbage')).toBeTruthy();
  });

  it('export datasets + CSV + report HTML survive legacy rows', () => {
    const rows: TxnRow[] = [
      ...EXPENSES.map(e => ({ ...e, _type: 'expense' as const })),
      ...INCOME.map(i => ({ ...i, _type: 'income' as const })),
    ];
    const txn = transactionsDataset(rows, CATEGORIES);
    const cat = categorySpendingDataset(rows, CATEGORIES);
    const series = buildMonthlySeries(EXPENSES, INCOME, {
      endMonth: '12', endYear: 2026, months: 3, financialCycleStart: SCHEDULE,
      selectedCity: 'Both', excludedCategoryIds: [], budgetCategoryIds: [],
      getBudget: () => 0, today: TODAY,
    });
    const ledger = buildBalanceLedger(EXPENSES, INCOME, BASELINE, {
      financialCycleStart: SCHEDULE, throughYear: 2026, today: TODAY,
    });
    const monthly = monthlySummaryDataset(withMoM(series), ledger);
    const budget = budgetReportDataset(withMoM(series), {}, CATEGORIES);
    const tax = taxDataset(summarizeTax(rows, CATEGORIES));
    const major = majorExpensesDataset(EXPENSES, CATEGORIES);

    for (const ds of [txn, cat, monthly, budget, tax]) {
      expect(ds.columns.length).toBeGreaterThan(0);
      const csv = toCSV(ds.columns, ds.rows);
      expect(typeof csv).toBe('string');
      expect(csv).not.toContain('NaN');
      ds.rows.forEach(r => expect(allFinite(r)).toBe(true));
    }
    expect(major.rows.length).toBeGreaterThan(0);

    const html = buildReportHTML({
      title: 'Audit', currency: 'INR',
      summary: [{ label: 'X', value: '1' }],
      sections: [{ kind: 'table', title: 'T', columns: txn.columns, rows: txn.rows.slice(0, 3), totalsRow: txn.totals }],
    });
    expect(html).toContain('<!DOCTYPE html>');
  });

  it('generateDue tolerates rules missing optional fields', () => {
    const due = generateDue(RULES, new Set(EXPENSES.map(e => e.id)), TODAY);
    expect(due.expenses.length).toBeGreaterThan(0);
    expect(due.income.length).toBeGreaterThan(0);
    for (const e of due.expenses) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isFinite(e.amount)).toBe(true);
    }
  });

  it('getFinancialPeriod handles schedule edge keys and malformed dates without NaN', () => {
    // year-rollover rule boundary: Dec-2026 @25 → Jan-2027 @1
    expect(getFinancialPeriod('2026-12-24', SCHEDULE)).toEqual({ month: '12', year: 2026 });
    expect(getFinancialPeriod('2026-12-25', SCHEDULE)).toEqual({ month: '12', year: 2026 });
    expect(getFinancialPeriod('2027-01-01', SCHEDULE)).toEqual({ month: '01', year: 2027 });
    expect(getFinancialPeriod('2027-01-31', SCHEDULE)).toEqual({ month: '01', year: 2027 });
    expect(getFinancialPeriod('2027-02-01', SCHEDULE)).toEqual({ month: '02', year: 2027 });
    // month before the first explicit rule falls back to base
    expect(getFinancialPeriod('2025-06-30', SCHEDULE)).toEqual({ month: '07', year: 2025 });
    // malformed date → no throw, no NaN labels
    const bad = getFinancialPeriod('garbage', SCHEDULE);
    expect(Number.isFinite(bad.year)).toBe(true);
    expect(bad.month).toMatch(/^\d{2}$/);
    const range = getFinancialMonthRange('01', 2027, SCHEDULE);
    expect(range.end.getTime()).toBeGreaterThan(range.start.getTime());
    // uniform + schedule equivalence on a normal date
    expect(getFinancialPeriod('2026-06-10', scheduleFromLegacy(25)))
      .toEqual(getFinancialPeriod('2026-06-10', 25));
    // normalizeSchedule survives garbage input
    expect(normalizeSchedule(null)).toHaveLength(1);
    expect(normalizeSchedule({ not: 'an array' })).toHaveLength(1);
    expect(normalizeSchedule([{ from: null, startDay: 99 }, { from: 'bad', startDay: 1 }])).toHaveLength(1);
  });
});

describe('legacy goals', () => {
  it('goals without targetDate sort without throwing', async () => {
    const { sortGoals } = await import('@/lib/goals');
    const goals = [
      { id: 'g1', name: 'A', target: 100, saved: 0, createdAt: '2026-01-01' },
      { id: 'g2', name: 'B', target: 200, saved: 0, createdAt: '2026-02-01', targetDate: '2027-01-01' },
      { id: 'g3', name: 'C', target: 50, saved: 50, createdAt: '2026-03-01', targetDate: '2026-01-01' },
    ] as unknown as SavingsGoal[];
    expect(() => sortGoals(goals)).not.toThrow();
    expect(sortGoals(goals)).toHaveLength(3);
  });
});
