// Unified financial-health score — the single implementation used by both the
// Overview and Insights workspaces (previously two different algorithms).
//
// Five components for a meaningful, differentiated score:
//   1. Savings rate vs target     (0-30)
//   2. Cash flow direction        (0-20)
//   3. Budget discipline          (0-20)  — uses monthly budget if set
//   4. Spending trend (MoM)       (0-15)
//   5. Expense diversity          (0-15)  — penalises if one category dominates

export interface HealthScoreInput {
  totalIncome: number;        // income recorded for the period
  totalExpenses: number;      // regular (budget) spend for the period, all cities
  netBalance: number;         // totalIncome − totalExpenses
  savingsRate: number;        // % of income saved (0 when no income)
  savingsTarget: number;      // % target (≤0 → default 20)
  monthlyBudget: number;      // period budget (0 → neutral discipline score)
  budgetTrackedSpend: number; // spend inside budget-tracked categories
  prevExpenses: number;       // previous period regular spend (0 → neutral trend)
  expChangePct: number;       // MoM expense change %
  topCategorySpend: number;   // largest single-category spend
  hasCategories: boolean;     // any categorised spend this period
}

export interface HealthComponent {
  key: 'savings' | 'cashflow' | 'budget' | 'trend' | 'diversity';
  label: string;
  score: number;
  max: number;
  description: string;
  explanation: string;
}

export interface FinancialHealth {
  total: number;                 // 0–100
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'F';
  label: string;                 // "Excellent", "Good", …
  color: string;
  components: HealthComponent[];
}

export function computeFinancialHealth(input: HealthScoreInput): FinancialHealth {
  const {
    totalIncome, totalExpenses, netBalance, savingsRate, savingsTarget,
    monthlyBudget, budgetTrackedSpend, prevExpenses, expChangePct,
    topCategorySpend, hasCategories,
  } = input;

  const empty = totalIncome === 0 && totalExpenses === 0;

  // 1. Savings rate vs target (0-30)
  const target = savingsTarget > 0 ? savingsTarget : 20;
  let savingsScore = 0;
  let savingsExpl = 'No income recorded this period';
  if (totalIncome > 0) {
    const ratio = savingsRate / target; // 1.0 = exactly on target
    savingsScore = Math.min(30, Math.round(ratio * 25)); // on-target = 25, above = up to 30
    savingsExpl = ratio >= 1
      ? `Savings rate ${savingsRate}% meets the ${target}% target`
      : savingsRate > 0
        ? `Savings rate ${savingsRate}% is below the ${target}% target`
        : 'Nothing saved this period';
  }

  // 2. Cash flow (0-20)
  let cashflowScore = 0;
  let cashflowExpl = 'No income recorded this period';
  if (totalIncome > 0) {
    if (netBalance >= 0) {
      // Positive: 15-20 based on how much surplus
      const surplusPct = netBalance / totalIncome;
      cashflowScore = 15 + Math.min(5, Math.round(surplusPct * 10));
      cashflowExpl = `Positive cash flow — ${Math.round(surplusPct * 100)}% of income kept`;
    } else {
      // Negative: proportional penalty
      cashflowScore = Math.max(0, Math.round(20 + (netBalance / totalIncome) * 20));
      cashflowExpl = 'Spending exceeded income this period';
    }
  }

  // 3. Budget discipline (0-20)
  let budgetScore = 10; // neutral if no budget set
  let budgetExpl = 'No budget set for this period';
  if (monthlyBudget > 0) {
    const budgetUsed = budgetTrackedSpend / monthlyBudget;
    if (budgetUsed <= 0.8)       { budgetScore = 20; budgetExpl = `${Math.round(budgetUsed * 100)}% of budget used — well under`; }
    else if (budgetUsed <= 1.0)  { budgetScore = 15; budgetExpl = `${Math.round(budgetUsed * 100)}% of budget used — within budget`; }
    else if (budgetUsed <= 1.2)  { budgetScore = 8;  budgetExpl = `${Math.round(budgetUsed * 100)}% of budget used — slightly over`; }
    else                         { budgetScore = 3;  budgetExpl = `${Math.round(budgetUsed * 100)}% of budget used — significantly over`; }
  }

  // 4. Spending trend — MoM change (0-15)
  let trendScore = 8; // neutral if no previous data
  let trendExpl = 'No previous period to compare against';
  if (prevExpenses > 0) {
    if (expChangePct <= -15)       { trendScore = 15; trendExpl = `Spending down ${Math.abs(expChangePct)}% vs last period`; }
    else if (expChangePct <= -5)   { trendScore = 13; trendExpl = `Spending down ${Math.abs(expChangePct)}% vs last period`; }
    else if (expChangePct <= 5)    { trendScore = 10; trendExpl = 'Spending is stable vs last period'; }
    else if (expChangePct <= 15)   { trendScore = 6;  trendExpl = `Spending up ${expChangePct}% vs last period`; }
    else                           { trendScore = 2;  trendExpl = `Spending up ${expChangePct}% vs last period`; }
  }

  // 5. Expense diversity (0-15) — penalise if one category dominates
  let diversityScore = 12; // default good
  let diversityExpl = 'No category spend to assess';
  if (hasCategories && totalExpenses > 0) {
    const topPct = topCategorySpend / totalExpenses;
    if (topPct >= 0.7)       { diversityScore = 5;  diversityExpl = `One category holds ${Math.round(topPct * 100)}% of spend — heavily concentrated`; }
    else if (topPct >= 0.5)  { diversityScore = 9;  diversityExpl = `Top category holds ${Math.round(topPct * 100)}% of spend`; }
    else if (topPct >= 0.35) { diversityScore = 12; diversityExpl = 'Reasonable spread across categories'; }
    else                     { diversityScore = 15; diversityExpl = 'Well-diversified spending across categories'; }
  }

  const components: HealthComponent[] = [
    { key: 'savings',   label: 'Savings rate',      score: savingsScore,   max: 30, description: 'Income saved vs your target',  explanation: savingsExpl },
    { key: 'cashflow',  label: 'Cash flow',         score: cashflowScore,  max: 20, description: 'Income minus spending',        explanation: cashflowExpl },
    { key: 'budget',    label: 'Budget discipline', score: budgetScore,    max: 20, description: 'Tracked spend vs budget',      explanation: budgetExpl },
    { key: 'trend',     label: 'Spending trend',    score: trendScore,     max: 15, description: 'Change vs previous period',    explanation: trendExpl },
    { key: 'diversity', label: 'Expense diversity', score: diversityScore, max: 15, description: 'Spread across categories',     explanation: diversityExpl },
  ];

  const total = empty ? 0 : Math.min(100, components.reduce((s, c) => s + c.score, 0));

  let grade: FinancialHealth['grade'] = 'F';
  let label = 'Critical';
  let color = '#ef4444';
  if (total >= 92)      { grade = 'A+'; label = 'Exceptional';  color = '#059669'; }
  else if (total >= 80) { grade = 'A';  label = 'Excellent';    color = '#16a34a'; }
  else if (total >= 70) { grade = 'B+'; label = 'Very Good';    color = '#22c55e'; }
  else if (total >= 60) { grade = 'B';  label = 'Good';         color = '#84cc16'; }
  else if (total >= 50) { grade = 'C+'; label = 'Fair';         color = '#eab308'; }
  else if (total >= 40) { grade = 'C';  label = 'Needs Work';   color = '#f59e0b'; }
  else if (total >= 25) { grade = 'D';  label = 'Poor';         color = '#f97316'; }

  return { total, grade, label, color, components };
}
