import { describe, it, expect, beforeAll, vi } from 'vitest';

// file-saver sniffs DOM globals at module load — stub it in node env
vi.mock('file-saver', () => ({ saveAs: () => {} }));
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import type { Expense, Income, Category, RecurringRule, SavingsGoal, OpeningBalanceBaseline, CycleSchedule } from '@/types';

/**
 * SSR render smoke test — renders every workspace with renderToString under
 * the seeded store. Catches render-time crashes (null derefs, undefined
 * method calls) without a browser. Effects never run, so this only covers
 * the render path — exactly where the FinancialCycleSettings crash lived.
 */

// Fixtures ───────────────────────────────────────────────────────────────────

const CATEGORIES = [
  { id: 'c1', name: 'Rent', color: '#111', icon: '🏠' },
  { id: 'c2', name: 'Food', color: '#222', icon: '🍜', budget: 5000 },
  { id: 'c9', name: 'Salary', color: '#444', icon: '💼', type: 'income' },
] as unknown as Category[];

const LEGACY_EXPENSES = [
  { id: 'e1', category: 'c1', description: 'Rent', amount: 20000, date: '2026-11-26', month: '12', year: 2026 },
  { id: 'e2', category: 'c2', amount: 120, date: '2026-12-02', month: '12', year: 2026 },
  { id: 'e3', category: 'ghost', description: 'Orphan', amount: 50, date: '2026-12-03', month: '12', year: 2026 },
] as unknown as Expense[];

const LEGACY_INCOME = [
  { id: 'i1', amount: 100000, date: '2026-11-28', month: '12', year: 2026 },
] as unknown as Income[];

const RICH_EXPENSES: Expense[] = [
  { id: 'x1', category: 'c1', description: 'Rent', amount: 20000, date: '2026-11-26', month: '12', year: 2026, tax: { isTaxRelated: true, deductible: true } },
  { id: 'x2', category: 'c2', description: 'Dinner', amount: 400, date: '2026-12-02', month: '12', year: 2026, city: 'Bangalore', payee: 'Cafe', notes: 'n' },
  { id: 'x3', category: 'c1', description: 'Car down payment', amount: 300000, date: '2026-12-05', month: '01', year: 2027, funding: { source: 'split', balanceAmount: 250000 } },
  { id: 'x4', category: 'c2', description: 'Flight', amount: 12000, date: '2026-12-07', month: '12', year: 2026, funding: { source: 'balance' }, recurringId: 'r1' },
  { id: 'x5', category: 'c2', description: 'Groceries', amount: 2500, date: '2026-12-08', month: '12', year: 2026 },
];

const RICH_INCOME: Income[] = [
  { id: 'y1', source: 'Salary', category: 'c9', amount: 100000, date: '2026-11-28', month: '12', year: 2026 },
  { id: 'y2', source: 'Interest', amount: 2000, date: '2026-12-01', month: '12', year: 2026 },
];

const RULES = [
  { id: 'r1', type: 'expense', category: 'c2', description: 'Netflix', amount: 649, frequency: 'monthly', startDate: '2026-10-15', createdAt: '2026-10-01' },
] as unknown as RecurringRule[];

const GOALS = [
  { id: 'g1', name: 'Trip', targetAmount: 50000, savedAmount: 10000, targetDate: '2027-06-01', createdAt: '2026-01-01' },
] as unknown as SavingsGoal[];

const BASELINE: OpeningBalanceBaseline = {
  startYear: 2026, amount: 1000000, effectiveDate: '2026-01-25', createdAt: '2026-01-01T00:00:00', updatedAt: '2026-01-01T00:00:00',
};

const MULTI_SCHEDULE: CycleSchedule = [
  { from: null, startDay: 25 },
  { from: '2026-12', startDay: 1 },
  { from: '2027-01', startDay: 20 },
];

const BASE_STATE = {
  selectedMonth: '12', selectedYear: 2026,
  selectedCity: 'Both' as const,
  currency: 'INR',
  excludedCategoryIds: [] as string[],
  budgetCategoryIds: [] as string[],
  monthlyBudgets: {} as Record<string, number>,
  categoryBudgets: {} as Record<string, number>,
  spendingTargets: {} as Record<string, { target: number }>,
  savingsGoals: [] as SavingsGoal[],
  recurringRules: [] as RecurringRule[],
  openingBalance: null as OpeningBalanceBaseline | null,
  cycleSchedule: [{ from: null, startDay: 25 }] as CycleSchedule,
  financialCycleStart: 25,
};

// Render matrix ──────────────────────────────────────────────────────────────

type Mods = Awaited<ReturnType<typeof loadMods>>;
let mods: Mods;

async function loadMods() {
  const [
    { default: OverviewWorkspace },
    { default: TransactionsWorkspace },
    { default: AnalysisWorkspace },
    { default: InsightsWorkspace },
    { default: PlanningWorkspace },
    { default: ReportsWorkspace },
    { default: SettingsWorkspace },
    { default: FinancialCycleSettings },
    { default: TopToolbar },
    { default: YearlySummary },
    { default: PlanCard },
  ] = await Promise.all([
    import('@/workspaces/OverviewWorkspace'),
    import('@/workspaces/TransactionsWorkspace'),
    import('@/workspaces/AnalysisWorkspace'),
    import('@/workspaces/InsightsWorkspace'),
    import('@/workspaces/PlanningWorkspace'),
    import('@/workspaces/ReportsWorkspace'),
    import('@/workspaces/SettingsWorkspace'),
    import('@/components/FinancialCycleSettings'),
    import('@/components/TopToolbar'),
    import('@/components/YearlySummary'),
    import('@/components/PlanCard'),
  ]);
  return { OverviewWorkspace, TransactionsWorkspace, AnalysisWorkspace, InsightsWorkspace, PlanningWorkspace, ReportsWorkspace, SettingsWorkspace, FinancialCycleSettings, TopToolbar, YearlySummary, PlanCard };
}

function renderAll() {
  const { OverviewWorkspace, TransactionsWorkspace, AnalysisWorkspace, InsightsWorkspace, PlanningWorkspace, ReportsWorkspace, SettingsWorkspace, FinancialCycleSettings, TopToolbar, YearlySummary, PlanCard } = mods;
  // Defaulted destructured props defeat createElement's generic inference — widen to a loose component type.
  type C = React.ComponentType<Record<string, unknown>>;
  const noop = () => {};
  const cases: [string, ReturnType<typeof createElement>][] = [
    ['Overview', createElement(OverviewWorkspace, { onNavigate: noop })],
    ['Transactions', createElement(TransactionsWorkspace, { onAddExpense: noop, onAddIncome: noop })],
    ['Transactions funding=balance deep-link', createElement(TransactionsWorkspace, { onAddExpense: noop, onAddIncome: noop, initialFunding: 'balance' })],
    ['Analysis/this-month', createElement(AnalysisWorkspace, { initialTab: 'this-month' })],
    ['Analysis/trends', createElement(AnalysisWorkspace, { initialTab: 'trends' })],
    ['Analysis/yearly', createElement(AnalysisWorkspace, { initialTab: 'yearly' })],
    ['Analysis/compare', createElement(AnalysisWorkspace, { initialTab: 'compare' })],
    ['Analysis/forecast', createElement(AnalysisWorkspace, { initialTab: 'forecast' })],
    ['Insights', createElement(InsightsWorkspace)],
    ['Insights/behavior', createElement(InsightsWorkspace as C, { initialTab: 'behavior' })],
    ['Insights/yearly insights', createElement(InsightsWorkspace as C, { initialScope: 'yearly', initialYearlyTab: 'insights' })],
    ['Insights/yearly breakdown', createElement(InsightsWorkspace as C, { initialScope: 'yearly', initialYearlyTab: 'breakdown' })],
    ['Planning/save', createElement(PlanningWorkspace, { initialTab: 'save' })],
    ['Planning/major', createElement(PlanningWorkspace, { initialTab: 'major' })],
    ['Planning/goals', createElement(PlanningWorkspace, { initialTab: 'goals' })],
    ['Planning/budgets', createElement(PlanningWorkspace, { initialTab: 'budgets' })],
    ['Reports', createElement(ReportsWorkspace)],
    ['Reports/pdf', createElement(ReportsWorkspace as C, { initialFormat: 'pdf' })],
    ['Reports/excel', createElement(ReportsWorkspace as C, { initialFormat: 'excel' })],
    ['PlanCard/savings', createElement(PlanCard, { onNavigate: noop, initialTab: 'savings' })],
    ['PlanCard/goals', createElement(PlanCard, { onNavigate: noop, initialTab: 'goals' })],
    ['PlanCard/major', createElement(PlanCard, { onNavigate: noop, initialTab: 'major' })],
    ['Settings', createElement(SettingsWorkspace)],
    ['FinancialCycleSettings open', createElement(FinancialCycleSettings, { defaultOpen: true })],
    ['TopToolbar', createElement(TopToolbar)],
    ['YearlySummary', createElement(YearlySummary, { year: 2026 })],
  ];

  const failures: string[] = [];
  for (const [name, el] of cases) {
    try {
      const html = renderToString(el);
      expect(typeof html).toBe('string');
    } catch (err) {
      failures.push(`${name}: ${(err as Error).message}`);
    }
  }
  return failures;
}

function seed(state: Record<string, unknown>) {
  useBudgetStore.setState({ ...BASE_STATE, ...state } as never);
}

let useBudgetStore: typeof import('@/store/budgetStore').useBudgetStore;

beforeAll(async () => {
  mods = await loadMods();
  ({ useBudgetStore } = await import('@/store/budgetStore'));
  seed({ expenses: [], income: [], categories: CATEGORIES });
}, 120000);

describe('workspace SSR render smoke — no throw', () => {
  it('empty data', () => {
    seed({ expenses: [], income: [], categories: CATEGORIES });
    const failures = renderAll();
    expect(failures).toEqual([]);
  });

  it('legacy fixture (missing optional fields, orphan categories)', () => {
    seed({ expenses: LEGACY_EXPENSES, income: LEGACY_INCOME, categories: CATEGORIES, recurringRules: RULES });
    const failures = renderAll();
    expect(failures).toEqual([]);
  });

  it('rich fixture (splits, recurring, goals, baseline, multi-rule schedule)', () => {
    seed({
      expenses: RICH_EXPENSES, income: RICH_INCOME, categories: CATEGORIES,
      recurringRules: RULES, savingsGoals: GOALS, openingBalance: BASELINE,
      cycleSchedule: MULTI_SCHEDULE,
      monthlyBudgets: { _default: 50000 }, categoryBudgets: { c1: 25000 },
      spendingTargets: { c2: { target: 8000 } }, budgetCategoryIds: ['c1', 'c2'],
    });
    const failures = renderAll();
    expect(failures).toEqual([]);
  });
});

// ErrorBoundary fallback — SSR renderToString can't trigger componentDidCatch,
// so drive getDerivedStateFromError + render() directly.
describe('ErrorBoundary', () => {
  it('getDerivedStateFromError flags hasError and the fallback renders', async () => {
    const { default: ErrorBoundary } = await import('@/components/ErrorBoundary');
    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });

    const b = new ErrorBoundary({ name: 'Budget tracker', children: null });
    b.state = { hasError: true };
    const html = renderToString(createElement('div', null, b.render() as React.ReactNode));
    expect(html).toContain('Something went wrong in');
    expect(html).toContain('Budget tracker');
    expect(html).toContain('Your data is safe');
    expect(html).toContain('Try again');
    expect(html).toContain('Reload app');
  });

  it('passes children through when healthy', async () => {
    const { default: ErrorBoundary } = await import('@/components/ErrorBoundary');
    const html = renderToString(
      createElement(ErrorBoundary, { name: 'X' }, createElement('span', null, 'child ok')),
    );
    expect(html).toContain('child ok');
  });
});
