import { describe, it, expect } from 'vitest';
import { computeFinancialHealth, type HealthScoreInput } from './healthScore';

/**
 * Oracle: the inline health-score block that used to live in
 * OverviewWorkspace (copied verbatim before the extraction). The extracted
 * lib must produce the identical total for every input.
 */
function oracleScore(ctx: HealthScoreInput): number {
  const {
    totalIncome, totalExpenses: globalTotalExpenses, netBalance, savingsRate,
    savingsTarget, monthlyBudget, budgetTrackedSpend, prevExpenses,
    expChangePct, topCategorySpend, hasCategories,
  } = ctx;

  if (totalIncome === 0 && globalTotalExpenses === 0) return 0;

  // 1. Savings rate vs target (0-30)
  const target = savingsTarget > 0 ? savingsTarget : 20;
  let srPts = 0;
  if (totalIncome > 0) {
    const ratio = savingsRate / target; // 1.0 = exactly on target
    srPts = Math.min(30, Math.round(ratio * 25)); // on-target = 25, above = up to 30
  }

  // 2. Cash flow (0-20)
  let cfPts = 0;
  if (totalIncome > 0) {
    if (netBalance >= 0) {
      const surplusPct = netBalance / totalIncome;
      cfPts = 15 + Math.min(5, Math.round(surplusPct * 10));
    } else {
      cfPts = Math.max(0, Math.round(20 + (netBalance / totalIncome) * 20));
    }
  }

  // 3. Budget discipline (0-20)
  let budgetPts = 10;
  if (monthlyBudget > 0) {
    const budgetUsed = budgetTrackedSpend / monthlyBudget;
    if (budgetUsed <= 0.8)       budgetPts = 20;
    else if (budgetUsed <= 1.0)  budgetPts = 15;
    else if (budgetUsed <= 1.2)  budgetPts = 8;
    else                         budgetPts = 3;
  }

  // 4. Spending trend — MoM change (0-15)
  let trendPts = 8;
  if (prevExpenses > 0) {
    if (expChangePct <= -15)       trendPts = 15;
    else if (expChangePct <= -5)   trendPts = 13;
    else if (expChangePct <= 5)    trendPts = 10;
    else if (expChangePct <= 15)   trendPts = 6;
    else                           trendPts = 2;
  }

  // 5. Expense diversity (0-15)
  let divPts = 12;
  if (hasCategories && globalTotalExpenses > 0) {
    const topPct = topCategorySpend / globalTotalExpenses;
    if (topPct >= 0.7)       divPts = 5;
    else if (topPct >= 0.5)  divPts = 9;
    else if (topPct >= 0.35) divPts = 12;
    else                     divPts = 15;
  }

  return Math.min(100, srPts + cfPts + budgetPts + trendPts + divPts);
}

const fixtureHealthy: HealthScoreInput = {
  totalIncome: 100000, totalExpenses: 60000, netBalance: 40000, savingsRate: 40,
  savingsTarget: 20, monthlyBudget: 50000, budgetTrackedSpend: 45000,
  prevExpenses: 55000, expChangePct: 9, topCategorySpend: 18000, hasCategories: true,
};

const fixtureNoIncome: HealthScoreInput = {
  totalIncome: 0, totalExpenses: 20000, netBalance: -20000, savingsRate: 0,
  savingsTarget: 0, monthlyBudget: 0, budgetTrackedSpend: 0,
  prevExpenses: 0, expChangePct: 0, topCategorySpend: 12000, hasCategories: true,
};

const fixtureEmpty: HealthScoreInput = {
  totalIncome: 0, totalExpenses: 0, netBalance: 0, savingsRate: 0,
  savingsTarget: 20, monthlyBudget: 0, budgetTrackedSpend: 0,
  prevExpenses: 0, expChangePct: 0, topCategorySpend: 0, hasCategories: false,
};

describe('computeFinancialHealth', () => {
  it.each([
    ['healthy', fixtureHealthy],
    ['no income', fixtureNoIncome],
    ['empty', fixtureEmpty],
  ])('matches the old inline Overview score — %s', (_name, input) => {
    expect(computeFinancialHealth(input).total).toBe(oracleScore(input));
  });

  it('scores a healthy period highly with a breakdown that sums to the total', () => {
    const h = computeFinancialHealth(fixtureHealthy);
    expect(h.total).toBeGreaterThanOrEqual(80);
    expect(h.grade).toBe('A');
    expect(h.components.reduce((s, c) => s + c.score, 0)).toBeGreaterThanOrEqual(h.total);
    expect(h.components.map(c => c.max)).toEqual([30, 20, 20, 15, 15]);
    h.components.forEach(c => expect(c.explanation.length).toBeGreaterThan(0));
  });

  it('returns 0/F/Critical when there is no data at all', () => {
    const h = computeFinancialHealth(fixtureEmpty);
    expect(h.total).toBe(0);
    expect(h.grade).toBe('F');
  });

  it('grade bands follow the Insights scale', () => {
    const at = (totalIncome: number, totalExpenses: number, extra: Partial<HealthScoreInput> = {}) =>
      computeFinancialHealth({
        totalIncome, totalExpenses,
        netBalance: totalIncome - totalExpenses,
        savingsRate: totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 100) : 0,
        savingsTarget: 0, monthlyBudget: 0, budgetTrackedSpend: 0,
        prevExpenses: 0, expChangePct: 0, topCategorySpend: 0, hasCategories: false,
        ...extra,
      });
    expect(at(100000, 0).grade).toBe('A');
    expect(at(100000, 70000).grade).not.toBe('F');
    expect(at(0, 50000).grade).toBe('D');
  });
});
