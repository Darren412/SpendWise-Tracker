'use client';

import { useEffect, useState, useRef, lazy, Suspense } from 'react';
import LeftPane from '@/components/LeftPane';
import MobileNav from '@/components/MobileNav';
import TopToolbar from '@/components/TopToolbar';
import AddTransactionModal from '@/components/AddTransactionModal';
import ErrorBoundary from '@/components/ErrorBoundary';
import LoginPage from '@/components/LoginPage';
import Toast from '@/components/Toast';
import { useBudgetStore } from '@/store/budgetStore';
import { useAuth } from '@/components/AuthProvider';
import { useBudgetAlerts } from '@/hooks/useBudgetAlerts';
import { Loader2, WifiOff } from 'lucide-react';

const OverviewWorkspace     = lazy(() => import('@/workspaces/OverviewWorkspace'));
const AnalysisWorkspace     = lazy(() => import('@/workspaces/AnalysisWorkspace'));
const PlanningWorkspace     = lazy(() => import('@/workspaces/PlanningWorkspace'));
const TransactionsWorkspace = lazy(() => import('@/workspaces/TransactionsWorkspace'));
const InsightsWorkspace     = lazy(() => import('@/workspaces/InsightsWorkspace'));
const ReportsWorkspace      = lazy(() => import('@/workspaces/ReportsWorkspace'));
const SettingsWorkspace     = lazy(() => import('@/workspaces/SettingsWorkspace'));

type Workspace = 'overview' | 'analysis' | 'planning' | 'transactions' | 'insights' | 'reports' | 'settings';
const ANALYSIS_TABS = ['this-month', 'trends', 'yearly', 'compare', 'forecast'] as const;
type AnalysisTab = typeof ANALYSIS_TABS[number];

function WorkspaceSkeleton() {
  return (
    <div style={{ padding: '28px 28px', maxWidth: 1400 }}>
      {/* Header skeleton */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div className="skeleton" style={{ width: 36, height: 36, borderRadius: 12 }} />
          <div className="skeleton" style={{ width: 200, height: 28, borderRadius: 8 }} />
        </div>
        <div className="skeleton" style={{ width: 320, height: 14, borderRadius: 6 }} />
      </div>
      {/* KPI skeleton */}
      <div className="stagger-fade" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16, marginBottom: 24 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 110, borderRadius: 16 }} />
        ))}
      </div>
      {/* Panels skeleton */}
      <div className="stagger-fade" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton" style={{ height: 200, borderRadius: 16 }} />
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const { user, loading: authLoading } = useAuth();
  const { loadFromLocalStorage, setUserId, networkError } = useBudgetStore();
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace>('overview');
  const [addModal, setAddModal] = useState<{ open: boolean; tab: 'expense' | 'income' }>({ open: false, tab: 'expense' });

  // Depend on the user id only — token refreshes hand us a new `user` object
  // for the same person and must not trigger a reload.
  const userId = user?.id;
  useEffect(() => {
    if (userId) { setUserId(userId); loadFromLocalStorage(); }
  }, [userId, loadFromLocalStorage, setUserId]);

  // Session expired or signed out in another tab — clear the previous user's data
  useEffect(() => {
    if (!authLoading && !userId && useBudgetStore.getState().userId) {
      useBudgetStore.getState().resetForLogout();
    }
  }, [authLoading, userId]);

  const [planningTab, setPlanningTab] = useState<'save' | 'major' | 'goals' | 'budgets' | undefined>(undefined);
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab | undefined>(undefined);
  const [txnFunding, setTxnFunding] = useState<'budget' | 'balance' | 'split' | undefined>(undefined);

  const handleWorkspaceChange = (id: string, subTab?: string) => {
    // 'reserve' kept as a legacy deep-link alias for the Major Expenses tab /
    // existing-balance funding filter.
    const planTab = subTab === 'reserve' ? 'major' : subTab;
    const fund = subTab === 'reserve' ? 'balance' : subTab;
    // Legacy workspace ids → Analysis workspace tabs.
    if (id === 'analytics') { id = 'analysis'; subTab = 'this-month'; }
    else if (id === 'trends') {
      id = 'analysis';
      subTab = subTab === 'yearly' || subTab === 'compare' || subTab === 'forecast' ? subTab : 'trends';
    }
    setPlanningTab(id === 'planning' ? (planTab as 'save' | 'major' | 'goals' | 'budgets' | undefined) : undefined);
    setAnalysisTab(id === 'analysis'
      ? (ANALYSIS_TABS.includes(subTab as AnalysisTab) ? (subTab as AnalysisTab) : 'this-month')
      : undefined);
    setTxnFunding(id === 'transactions'
      ? (['budget', 'balance', 'split'].includes(fund ?? '') ? (fund as 'budget' | 'balance' | 'split') : undefined)
      : undefined);
    setActiveWorkspace(id as Workspace);
  };

  // One-time budget-alert toast: fires for newly breached thresholds on any
  // workspace, then records the keys so reloads don't repeat it.
  const { newOnes } = useBudgetAlerts();
  const [alertToast, setAlertToast] = useState('');
  const toastedRef = useRef<Set<string>>(new Set());

  // Available-balance shortfall notices from recurring generation — surfaced
  // once via toast, then cleared from the store.
  const fundingNotices = useBudgetStore(s => s.fundingNotices);
  const clearFundingNotices = useBudgetStore(s => s.clearFundingNotices);
  const [fundingToast, setFundingToast] = useState('');
  useEffect(() => {
    if (fundingNotices.length === 0) return;
    setFundingToast(fundingNotices.slice(0, 2).join(' ')
      + (fundingNotices.length > 2 ? ` …and ${fundingNotices.length - 2} more.` : ''));
    clearFundingNotices();
  }, [fundingNotices, clearFundingNotices]);
  useEffect(() => {
    const fresh = newOnes.filter(a => !toastedRef.current.has(a.key));
    if (fresh.length === 0) return;
    fresh.forEach(a => toastedRef.current.add(a.key));
    const first = fresh[0];
    const msg = fresh.length === 1
      ? `${first.name}: ${first.pct}% of ${first.isTarget ? 'target' : 'budget'} used`
      : `${fresh.length} budget alerts — ${first.name} at ${first.pct}% and ${fresh.length - 1} more`;
    setAlertToast(msg);
    useBudgetStore.getState().markAlertsNotified(fresh.map(a => a.key));
  }, [newOnes]);

  /* ── Auth loading ── */
  if (authLoading) {
    return (
      <div style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-canvas)',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'linear-gradient(135deg, var(--brand-500), var(--purple-600))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'var(--shadow-brand)',
          }}>
            <Loader2 size={22} color="#fff" className="animate-spin" />
          </div>
          <p style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-400)' }}>
            Loading Spendwise…
          </p>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;

  return (
    <>
      <div className="sw-app-shell">

        {/* ── Fixed sidebar nav ── */}
        <LeftPane
          activeWorkspace={activeWorkspace}
          onWorkspaceChange={handleWorkspaceChange}
        />

        {/* ── Mobile bottom nav (<768px) ── */}
        <MobileNav
          activeWorkspace={activeWorkspace}
          onWorkspaceChange={handleWorkspaceChange}
        />

        {/* ── Main column: toolbar + viewport ── */}
        <div className="sw-workspace-container">

          {/* Sticky toolbar */}
          <TopToolbar
            onAddExpense={() => setAddModal({ open: true, tab: 'expense' })}
            onAddIncome={()  => setAddModal({ open: true, tab: 'income' })}
            onExport={() => handleWorkspaceChange('reports')}
          />

          {/* Network error banner */}
          {networkError && (
            <div className="sw-network-banner">
              <WifiOff size={13} />
              Sync issue — changes saved locally and will sync on reconnect.
            </div>
          )}

          {/* Workspace viewport */}
          <div className="sw-workspace-viewport">
            <div key={activeWorkspace} className="sw-workspace-fade">
              <ErrorBoundary key={activeWorkspace} name={activeWorkspace === 'analysis' ? 'Analysis' : `${activeWorkspace.charAt(0).toUpperCase()}${activeWorkspace.slice(1)}`}>
              <Suspense fallback={<WorkspaceSkeleton />}>
                {activeWorkspace === 'overview'     && <OverviewWorkspace     onNavigate={handleWorkspaceChange} />}
                {activeWorkspace === 'analysis'     && <AnalysisWorkspace     initialTab={analysisTab} />}
                {activeWorkspace === 'planning'     && <PlanningWorkspace     initialTab={planningTab} onNavigate={handleWorkspaceChange} />}
                {activeWorkspace === 'transactions' && <TransactionsWorkspace onAddExpense={() => setAddModal({ open: true, tab: 'expense' })} onAddIncome={() => setAddModal({ open: true, tab: 'income' })} initialFunding={txnFunding} />}
                {activeWorkspace === 'insights'     && <InsightsWorkspace     />}
                {activeWorkspace === 'reports'      && <ReportsWorkspace      />}
                {activeWorkspace === 'settings'     && <SettingsWorkspace     />}
              </Suspense>
              </ErrorBoundary>
            </div>
          </div>

        </div>
      </div>

      {/* ── Add transaction modal ── */}
      <ErrorBoundary name="Add transaction">
        <AddTransactionModal
          open={addModal.open}
          defaultTab={addModal.tab}
          onClose={() => setAddModal(v => ({ ...v, open: false }))}
        />
      </ErrorBoundary>

      {/* Budget-alert toast (one-time per newly breached threshold) */}
      <Toast
        open={!!alertToast}
        message={alertToast}
        accent="var(--amber-500)"
        onClose={() => setAlertToast('')}
      />

      {/* Available-balance shortfall toast (recurring occurrences capped to fit) */}
      <Toast
        open={!!fundingToast}
        message={fundingToast}
        accent="var(--amber-500)"
        onClose={() => setFundingToast('')}
      />
    </>
  );
}
