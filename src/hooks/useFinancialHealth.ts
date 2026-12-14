import { useMemo } from 'react';
import { useBudgetStore } from '@/store/budgetStore';
import { useRegularExpenses } from '@/hooks/useRegularExpenses';
import { computeFinancialHealth, type FinancialHealth } from '@/lib/healthScore';

/**
 * The single financial-health score for the selected period. Uses regular
 * (budget) spend across all cities — the same inputs the Overview card has
 * always used — so the number is identical wherever it is displayed.
 */
export function useFinancialHealth(): FinancialHealth {
  const {
    selectedMonth, selectedYear,
    getMonthlyIncome, getMonthlyBudget,
    categories, budgetCategoryIds, excludedCategoryIds,
    savingsTarget,
  } = useBudgetStore();

  const regularAll = useRegularExpenses();

  const globalExpensesThisPeriod = useMemo(() =>
    regularAll.filter(e => e.month === selectedMonth && e.year === selectedYear),
    [regularAll, selectedMonth, selectedYear]);

  const totalExpenses = useMemo(() =>
    globalExpensesThisPeriod.reduce((sum, e) => sum + e.amount, 0),
    [globalExpensesThisPeriod]);

  const totalIncome = getMonthlyIncome(selectedMonth, selectedYear);
  const netBalance = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? Math.round((netBalance / totalIncome) * 100) : 0;

  const prevM = useMemo(() => {
    let m = parseInt(selectedMonth) - 1, y = selectedYear;
    if (m < 1) { m = 12; y -= 1; }
    return { month: m.toString().padStart(2, '0'), year: y };
  }, [selectedMonth, selectedYear]);

  const prevExpenses = useMemo(() =>
    regularAll
      .filter(e => e.month === prevM.month && e.year === prevM.year)
      .reduce((sum, e) => sum + e.amount, 0),
    [regularAll, prevM]);

  const expChangePct = prevExpenses > 0 ? Math.round((totalExpenses - prevExpenses) / prevExpenses * 100) : 0;

  const monthlyBudget = getMonthlyBudget(selectedMonth, selectedYear);

  const budgetTrackedSpend = useMemo(() => {
    const budgetCats = budgetCategoryIds.length > 0
      ? budgetCategoryIds
      : categories.filter(c => c.type !== 'income').map(c => c.id);
    return globalExpensesThisPeriod
      .filter(e => budgetCats.includes(e.category))
      .reduce((s, e) => s + e.amount, 0);
  }, [globalExpensesThisPeriod, budgetCategoryIds, categories]);

  const topCategory = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const e of globalExpensesThisPeriod) {
      if (excludedCategoryIds.length === 0 || !excludedCategoryIds.includes(e.category)) {
        totals[e.category] = (totals[e.category] ?? 0) + e.amount;
      }
    }
    const top = categories
      .filter(c => c.type !== 'income' && (excludedCategoryIds.length === 0 || !excludedCategoryIds.includes(c.id)))
      .map(c => totals[c.id] ?? 0)
      .filter(spent => spent > 0)
      .sort((a, b) => b - a)[0];
    return { spent: top ?? 0, hasAny: top !== undefined };
  }, [categories, globalExpensesThisPeriod, excludedCategoryIds]);

  return useMemo(() => computeFinancialHealth({
    totalIncome, totalExpenses, netBalance, savingsRate, savingsTarget,
    monthlyBudget, budgetTrackedSpend, prevExpenses, expChangePct,
    topCategorySpend: topCategory.spent,
    hasCategories: topCategory.hasAny,
  }), [totalIncome, totalExpenses, netBalance, savingsRate, savingsTarget,
       monthlyBudget, budgetTrackedSpend, prevExpenses, expChangePct, topCategory]);
}
