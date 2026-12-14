'use client';

import { useState } from 'react';
import { Sparkles, Target, PiggyBank, Wallet } from 'lucide-react';
import Tabs, { TabPanel } from '@/components/Tabs';
import PotentialSavingsCard from '@/components/PotentialSavingsCard';
import GoalsSummaryCard from '@/components/GoalsSummaryCard';
import MajorExpensesCard from '@/components/MajorExpensesCard';
import { useBudgetStore } from '@/store/budgetStore';
import { useSavingsAnalysis } from '@/hooks/useSavingsAnalysis';
import { useMajorExpenses } from '@/hooks/useMajorExpenses';

type PlanTab = 'savings' | 'goals' | 'major';

/**
 * "Your plan" — the three plan-related summaries behind one tabbed card.
 * Default tab: Savings when opportunities exist, else Goals when any are
 * active, else Major expenses when any occurred this period, else Savings.
 */
export default function PlanCard({ onNavigate, initialTab }: { onNavigate: (workspace: string, subTab?: string) => void; /** Test/SSR hook: seed the active tab. */ initialTab?: PlanTab }) {
  const { goals } = useBudgetStore();
  const analysis = useSavingsAnalysis(3);
  const { usageThisPeriod } = useMajorExpenses();
  const [tab, setTab] = useState<PlanTab | null>(initialTab ?? null);

  const hasOpportunities = analysis.status === 'ok' && analysis.potentialMonthly > 0;
  const hasActiveGoals = goals.some(g => !g.archived && !(g.targetAmount > 0 && g.savedAmount >= g.targetAmount));
  const hasMajorThisPeriod = usageThisPeriod.count > 0;

  const defaultTab: PlanTab = hasOpportunities ? 'savings'
    : hasActiveGoals ? 'goals'
    : hasMajorThisPeriod ? 'major'
    : 'savings';
  const active = tab ?? defaultTab;

  return (
    <div className="ws-panel" style={{ marginBottom: 20 }}>
      <div className="ws-panel-header">
        <Wallet size={14} style={{ color: 'var(--brand-600)' }} />
        <span>Your plan</span>
      </div>
      <Tabs
        ariaLabel="Plan sections"
        active={active}
        onChange={id => setTab(id as PlanTab)}
        style={{ marginBottom: 14 }}
        tabs={[
          { id: 'savings', label: 'Savings', Icon: Sparkles },
          { id: 'goals', label: 'Goals', Icon: Target },
          { id: 'major', label: 'Major expenses', Icon: PiggyBank },
        ]}
      />
      {active === 'savings' && (
        <TabPanel tabId="savings"><PotentialSavingsCard variant="embedded" onNavigate={onNavigate} /></TabPanel>
      )}
      {active === 'goals' && (
        <TabPanel tabId="goals"><GoalsSummaryCard variant="embedded" onNavigate={onNavigate} /></TabPanel>
      )}
      {active === 'major' && (
        <TabPanel tabId="major"><MajorExpensesCard variant="embedded" onNavigate={onNavigate} /></TabPanel>
      )}
    </div>
  );
}
