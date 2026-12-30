import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  RefreshCw,
  Trash2,
  Search,
  FileText,
  ArrowRight,
} from 'lucide-react';
import type {
  DeliveryRecord,
  ExecutionReport,
  GeneratedNewsletter,
  Innovation,
  Subscriber,
} from '../types.ts';

export type AutomationPhase =
  | 'idle'
  | 'discovering'
  | 'generating'
  | 'sending'
  | 'done'
  | 'error';

interface OverviewViewProps {
  innovations: Innovation[];
  newsletter: GeneratedNewsletter | null;
  subscribers: Subscriber[];
  history: DeliveryRecord[];
  phase: AutomationPhase;
  phaseMessage: string;
  sendingProgress: { index: number; total: number; sent: number; failed: number; skipped: number } | null;
  lastReport: ExecutionReport | null;
  isBusy: boolean;
  onStartFullAutomation: () => void;
  onFetchOnly: () => void;
  onGenerateOnly: () => void;
  onOpenTestEmail: () => void;
  onRetryFailed: () => void;
  onClearResearch: () => void;
  onNavigate: (tab: 'explorer' | 'subscribers' | 'preview' | 'history') => void;
}

export function OverviewView({
  innovations,
  newsletter,
  subscribers,
  history,
  phase,
  phaseMessage,
  sendingProgress,
  lastReport,
  isBusy,
  onStartFullAutomation,
  onFetchOnly,
  onGenerateOnly,
  onOpenTestEmail,
  onRetryFailed,
  onClearResearch,
  onNavigate,
}: OverviewViewProps) {
  const activeSubscribers = subscribers.filter((s) => s.active).length;
  const sentDeliveries = history.filter((r) => r.status === 'sent').length;
  const failedDeliveries = history.filter((r) => r.status === 'failed').length;
  const totalEmailsAttempted = sentDeliveries + failedDeliveries;
  const hasFailed = failedDeliveries > 0;

  const stats = [
    { label: 'Total discoveries', value: innovations.length, action: () => onNavigate('explorer') },
    { label: 'Selected innovations', value: newsletter?.selectedCount ?? 0, action: () => onNavigate('preview') },
    { label: 'Total subscribers', value: subscribers.length, sub: `${activeSubscribers} active`, action: () => onNavigate('subscribers') },
    { label: 'Emails sent', value: totalEmailsAttempted, action: () => onNavigate('history') },
    { label: 'Successful deliveries', value: sentDeliveries, tone: 'success' as const, action: () => onNavigate('history') },
    { label: 'Failed deliveries', value: failedDeliveries, tone: failedDeliveries > 0 ? ('error' as const) : undefined, action: () => onNavigate('history') },
  ];

  const pipelineSteps = [
    { id: 'discovering', label: '1. Discover & verify sources' },
    { id: 'generating', label: '2. Select & draft newsletter' },
    { id: 'sending', label: '3. Send via Gmail' },
  ];

  const stepState = (stepId: string) => {
    if (phase === 'idle') return 'pending';
    if (phase === 'done') return 'done';
    if (phase === 'discovering') return stepId === 'discovering' ? 'active' : 'pending';
    if (phase === 'generating') {
      if (stepId === 'discovering') return 'done';
      return stepId === 'generating' ? 'active' : 'pending';
    }
    if (phase === 'sending') {
      if (stepId === 'discovering' || stepId === 'generating') return 'done';
      return 'active';
    }
    return 'pending';
  };

  return (
    <div className="space-y-8">
      {/* Hero Control Strip */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-navy-900 mb-2">
              Automated Newsletter Run
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Runs the full sequence in order: discovers 10–20 grounded innovations across
              your selected industries, removes duplicates, drafts the HTML &amp; plain-text
              edition, displays the preview, and automatically sends it individually via
              Gmail to active matching subscribers.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onStartFullAutomation}
              disabled={isBusy}
              className="px-6 py-3 text-sm font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isBusy && phase !== 'idle' ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              )}
              Fetch Innovations &amp; Send Newsletter
            </button>
          </div>
        </div>

        {/* Live Progress Indicator */}
        {(phase !== 'idle' || phaseMessage) && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {pipelineSteps.map((step) => {
                const state = stepState(step.id);
                return (
                  <div key={step.id} className="flex items-center gap-2.5 text-sm">
                    {state === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    ) : state === 'active' ? (
                      <Loader2 className="w-4 h-4 text-navy-900 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" aria-hidden="true" />
                    )}
                    <span
                      className={
                        state === 'active'
                          ? 'font-semibold text-navy-900'
                          : state === 'done'
                          ? 'text-slate-700'
                          : 'text-slate-400'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {phaseMessage && (
              <p
                className={`text-sm flex items-center gap-2 ${
                  phase === 'error' ? 'text-red-700' : 'text-slate-600'
                }`}
              >
                {phase === 'error' && (
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{phaseMessage}</span>
              </p>
            )}

            {sendingProgress && sendingProgress.total > 0 && (
              <div className="space-y-2">
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-navy-900 transition-transform duration-200 origin-left"
                    style={{
                      transform: `scaleX(${Math.min(1, sendingProgress.index / sendingProgress.total)})`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                  <span>Progress: {sendingProgress.index}/{sendingProgress.total}</span>
                  <span>Sent: {sendingProgress.sent}</span>
                  <span>Failed: {sendingProgress.failed}</span>
                  {sendingProgress.skipped > 0 && <span>Skipped: {sendingProgress.skipped}</span>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Secondary Actions */}
        <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onFetchOnly}
            disabled={isBusy}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            Fetch innovations only
          </button>
          <button
            type="button"
            onClick={onGenerateOnly}
            disabled={isBusy || innovations.length === 0}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            Generate newsletter only
          </button>
          <button
            type="button"
            onClick={onOpenTestEmail}
            disabled={isBusy}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            Send test email
          </button>
          <button
            type="button"
            onClick={onRetryFailed}
            disabled={isBusy || !hasFailed || !newsletter}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry failed deliveries
          </button>
          <button
            type="button"
            onClick={onClearResearch}
            disabled={isBusy || (innovations.length === 0 && !newsletter)}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50 ml-auto"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear research results
          </button>
        </div>
      </section>

      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 border border-slate-200 rounded-lg bg-white divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-hidden">
        {stats.map((stat) => (
          <button
            key={stat.label}
            type="button"
            onClick={stat.action}
            className="p-5 text-left hover:bg-slate-50 transition-colors flex flex-col justify-between gap-2"
          >
            <span className="text-xs font-medium text-slate-500">{stat.label}</span>
            <div className="flex items-baseline gap-2">
              <span
                className={`font-mono text-2xl font-semibold tabular-nums ${
                  stat.tone === 'success'
                    ? 'text-emerald-700'
                    : stat.tone === 'error'
                    ? 'text-red-700'
                    : 'text-navy-900'
                }`}
              >
                {stat.value}
              </span>
              {stat.sub && (
                <span className="text-xs text-slate-500 tabular-nums">{stat.sub}</span>
              )}
            </div>
          </button>
        ))}
      </section>

      {/* Final Execution Report */}
      {lastReport && (
        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-semibold text-navy-900">
                Latest Execution Report
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Finished {new Date(lastReport.finishedAt).toLocaleString()}
                {lastReport.newsletterSubject ? ` · ${lastReport.newsletterSubject}` : ''}
              </p>
            </div>
            <span
              className={`text-xs font-semibold flex items-center gap-1.5 ${
                lastReport.status === 'completed'
                  ? 'text-emerald-700'
                  : lastReport.status === 'failed'
                  ? 'text-red-700'
                  : 'text-amber-700'
              }`}
            >
              {lastReport.status === 'completed' ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
              )}
              {lastReport.status === 'completed'
                ? 'Completed'
                : lastReport.status === 'partial'
                ? 'Completed with errors'
                : lastReport.status === 'no-subscribers'
                ? 'Preview ready (no active recipients)'
                : 'Failed'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 pt-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Discovered</p>
              <p className="font-mono font-semibold text-navy-900 tabular-nums mt-1">
                {lastReport.discoveredCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Selected</p>
              <p className="font-mono font-semibold text-navy-900 tabular-nums mt-1">
                {lastReport.selectedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Eligible</p>
              <p className="font-mono font-semibold text-navy-900 tabular-nums mt-1">
                {lastReport.eligibleSubscribers}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Sent</p>
              <p className="font-mono font-semibold text-emerald-700 tabular-nums mt-1">
                {lastReport.sentCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Failed</p>
              <p className="font-mono font-semibold text-red-700 tabular-nums mt-1">
                {lastReport.failedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Skipped</p>
              <p className="font-mono font-semibold text-slate-700 tabular-nums mt-1">
                {lastReport.skippedCount}
              </p>
            </div>
          </div>

          {lastReport.errorMessage && (
            <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
              {lastReport.errorMessage}
            </p>
          )}
        </section>
      )}

      {/* Helpful Empty Checklist when starting fresh */}
      {innovations.length === 0 && activeSubscribers === 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-navy-900">
              First step: add at least one active subscriber
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Your in-memory subscriber list is currently empty. Add yourself or import a
              CSV list before running the full automated send workflow.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('subscribers')}
            className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            Manage Subscribers
          </button>
        </section>
      )}
    </div>
  );
}
