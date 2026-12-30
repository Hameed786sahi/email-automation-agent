import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  LayoutDashboard,
  Compass,
  Users,
  FileText,
  History,
  Settings as SettingsIcon,
  Radar,
  Menu,
  X,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import {
  initAuth,
  googleSignIn,
  logout,
  clearAccessToken,
} from './auth.ts';
import {
  ALL_INDUSTRIES,
  type AppSettings,
  type DashboardTab,
  type DeliveryRecord,
  type ExecutionReport,
  type GeneratedNewsletter,
  type GroundingCitation,
  type Innovation,
  type Subscriber,
} from './types.ts';
import { SignedOutLanding } from './components/SignedOutLanding.tsx';
import { OverviewView, type AutomationPhase } from './components/OverviewView.tsx';
import { InnovationExplorerView } from './components/InnovationExplorerView.tsx';
import { SubscribersView } from './components/SubscribersView.tsx';
import { NewsletterPreviewView } from './components/NewsletterPreviewView.tsx';
import { EmailHistoryView } from './components/EmailHistoryView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { ConfirmModal } from './components/ConfirmModal.tsx';
import { TestEmailModal } from './components/TestEmailModal.tsx';

const DEFAULT_SETTINGS: AppSettings = {
  preferredIndustries: [...ALL_INDUSTRIES],
  targetDiscoveries: 14,
  maxNewsletterItems: 7,
  dateRange: '30d',
  senderDisplayName: 'Innovation Radar AI',
};

const NAV_ITEMS: Array<{ id: DashboardTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Innovation Explorer', icon: Compass },
  { id: 'subscribers', label: 'Subscribers', icon: Users },
  { id: 'preview', label: 'Newsletter Preview', icon: FileText },
  { id: 'history', label: 'Email History', icon: History },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [senderEmail, setSenderEmail] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [innovations, setInnovations] = useState<Innovation[]>([]);
  const [citations, setCitations] = useState<GroundingCitation[]>([]);
  const [newsletter, setNewsletter] = useState<GeneratedNewsletter | null>(null);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [history, setHistory] = useState<DeliveryRecord[]>([]);

  const [phase, setPhase] = useState<AutomationPhase>('idle');
  const [phaseMessage, setPhaseMessage] = useState('');
  const [sendingProgress, setSendingProgress] = useState<{
    index: number;
    total: number;
    sent: number;
    failed: number;
    skipped: number;
  } | null>(null);
  const [lastReport, setLastReport] = useState<ExecutionReport | null>(null);

  const [confirmAutoOpen, setConfirmAutoOpen] = useState(false);
  const [confirmSendPreviewOpen, setConfirmSendPreviewOpen] = useState(false);
  const [confirmRetryOpen, setConfirmRetryOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const isBusy = phase === 'discovering' || phase === 'generating' || phase === 'sending' || testBusy;

  const showToast = useCallback((kind: 'ok' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  }, []);

  const handleUnauthorized = useCallback((message?: string) => {
    clearAccessToken();
    setToken(null);
    setUser(null);
    setSenderEmail('');
    setNeedsAuth(true);
    setAuthNotice(message || 'Your Gmail session expired. Please sign in again.');
  }, []);

  const apiFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const currentToken = tokenRef.current;
      if (!currentToken) {
        handleUnauthorized();
        throw new Error('Please sign in with Google first.');
      }
      const res = await fetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentToken}`,
          ...(init.headers ?? {}),
        },
      });
      if (res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        handleUnauthorized(body.error);
        throw new Error(body.error || 'Gmail session expired.');
      }
      return res;
    },
    [handleUnauthorized]
  );

  const loadWorkspaceData = useCallback(
    async (accessToken: string, fallbackEmail?: string | null) => {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [meRes, subRes, histRes] = await Promise.all([
        fetch('/api/gmail/me', { headers }),
        fetch('/api/subscribers', { headers }),
        fetch('/api/history', { headers }),
      ]);

      if (meRes.status === 401) {
        handleUnauthorized();
        return;
      }

      if (meRes.ok) {
        const meData = (await meRes.json()) as { email: string };
        setSenderEmail(meData.email);
      } else if (fallbackEmail) {
        setSenderEmail(fallbackEmail);
      }

      if (subRes.ok) {
        const subData = (await subRes.json()) as { subscribers: Subscriber[] };
        setSubscribers(subData.subscribers ?? []);
      }
      if (histRes.ok) {
        const histData = (await histRes.json()) as { history: DeliveryRecord[] };
        setHistory(histData.history ?? []);
      }
    },
    [handleUnauthorized]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        tokenRef.current = accessToken;
        setSenderEmail(signedInUser.email || '');
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        void loadWorkspaceData(accessToken, signedInUser.email);
      },
      () => {
        setUser(null);
        setToken(null);
        tokenRef.current = null;
        setSenderEmail('');
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [loadWorkspaceData]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        tokenRef.current = result.accessToken;
        setSenderEmail(result.user.email || '');
        setNeedsAuth(false);
        await loadWorkspaceData(result.accessToken, result.user.email);
      }
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthNotice(
        'Sign-in was cancelled or blocked. Please allow pop-ups and grant Gmail sending permission.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setToken(null);
    tokenRef.current = null;
    setSenderEmail('');
    setNeedsAuth(true);
  };

  const activeSubscribers = useMemo(
    () => subscribers.filter((s) => s.active),
    [subscribers]
  );

  const eligibleForCurrentNewsletter = useMemo(() => {
    if (!newsletter) return activeSubscribers.length;
    const issueIndustries = new Set<string>();
    if (newsletter.topInnovation?.industry) {
      issueIndustries.add(newsletter.topInnovation.industry.toLowerCase());
    }
    for (const sec of newsletter.sections) {
      issueIndustries.add(sec.industry.toLowerCase());
    }
    return activeSubscribers.filter((sub) => {
      if (!sub.industries || sub.industries.length === 0) return true;
      return sub.industries.some((ind) => issueIndustries.has(ind.toLowerCase()));
    }).length;
  }, [newsletter, activeSubscribers]);

  const failedEmailsForCurrentIssue = useMemo(() => {
    if (!newsletter) return [];
    const failed = new Set<string>();
    const sent = new Set<string>();
    for (const rec of history) {
      if (rec.campaignId !== newsletter.id || rec.isTest) continue;
      if (rec.status === 'sent') sent.add(rec.recipientEmail.toLowerCase());
      if (rec.status === 'failed') failed.add(rec.recipientEmail.toLowerCase());
    }
    return Array.from(failed).filter((email) => !sent.has(email));
  }, [history, newsletter]);

  // Subscriber CRUD handlers
  const handleAddSubscriber = async (payload: {
    name: string;
    email: string;
    industries: string[];
    active: boolean;
  }) => {
    const res = await apiFetch('/api/subscribers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { subscribers?: Subscriber[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Could not add subscriber.');
    setSubscribers(data.subscribers ?? []);
  };

  const handleBulkImport = async (
    items: Array<{ name?: string; email: string; industries?: string[]; active?: boolean }>,
    defaultIndustries: string[]
  ) => {
    const res = await apiFetch('/api/subscribers/bulk', {
      method: 'POST',
      body: JSON.stringify({ items, defaultIndustries }),
    });
    const data = (await res.json()) as {
      added: number;
      duplicates: number;
      invalid: number;
      subscribers: Subscriber[];
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || 'Bulk import failed.');
    setSubscribers(data.subscribers ?? []);
    return { added: data.added, duplicates: data.duplicates, invalid: data.invalid };
  };

  const handleUpdateSubscriber = async (
    id: string,
    payload: Partial<Pick<Subscriber, 'name' | 'email' | 'industries' | 'active'>>
  ) => {
    const res = await apiFetch(`/api/subscribers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { subscribers?: Subscriber[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Could not update subscriber.');
    setSubscribers(data.subscribers ?? []);
  };

  const handleDeleteSubscriber = async (id: string) => {
    const res = await apiFetch(`/api/subscribers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = (await res.json()) as { subscribers?: Subscriber[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Could not remove subscriber.');
    setSubscribers(data.subscribers ?? []);
  };

  // Core API Steps
  const runDiscover = async (): Promise<Innovation[]> => {
    setPhase('discovering');
    setPhaseMessage(
      `Searching live sources across ${settings.preferredIndustries.length} industries for ${settings.targetDiscoveries} innovations...`
    );
    const res = await apiFetch('/api/innovations/discover', {
      method: 'POST',
      body: JSON.stringify({
        industries: settings.preferredIndustries,
        targetCount: settings.targetDiscoveries,
        dateRange: settings.dateRange,
      }),
    });
    const data = (await res.json()) as {
      innovations?: Innovation[];
      citations?: GroundingCitation[];
      error?: string;
    };
    if (!res.ok || !data.innovations) {
      throw new Error(data.error || 'Innovation discovery failed.');
    }
    setInnovations(data.innovations);
    setCitations(data.citations ?? []);
    return data.innovations;
  };

  const runGenerate = async (pool: Innovation[]): Promise<GeneratedNewsletter> => {
    setPhase('generating');
    setPhaseMessage(
      `Selecting the top ${Math.min(settings.maxNewsletterItems, pool.length)} breakthroughs and drafting the newsletter...`
    );
    const res = await apiFetch('/api/newsletter/generate', {
      method: 'POST',
      body: JSON.stringify({
        innovations: pool,
        maxItems: settings.maxNewsletterItems,
      }),
    });
    const data = (await res.json()) as {
      newsletter?: GeneratedNewsletter;
      error?: string;
    };
    if (!res.ok || !data.newsletter) {
      throw new Error(data.error || 'Newsletter generation failed.');
    }
    setNewsletter(data.newsletter);
    return data.newsletter;
  };

  const runStreamSend = async (
    targetNewsletter: GeneratedNewsletter,
    retryEmails?: string[]
  ): Promise<{ total: number; sentCount: number; failedCount: number; skippedCount: number }> => {
    setPhase('sending');
    setPhaseMessage('Sending emails individually through Gmail...');
    setSendingProgress({ index: 0, total: retryEmails?.length ?? eligibleForCurrentNewsletter, sent: 0, failed: 0, skipped: 0 });

    const res = await apiFetch('/api/newsletter/send-stream', {
      method: 'POST',
      body: JSON.stringify({
        newsletter: targetNewsletter,
        senderDisplayName: settings.senderDisplayName,
        retryEmails,
      }),
    });

    if (!res.ok || !res.body) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || 'Failed to start Gmail delivery stream.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalSummary = { total: 0, sentCount: 0, failedCount: 0, skippedCount: 0 };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line) as {
          type: string;
          total?: number;
          index?: number;
          record?: DeliveryRecord;
          sentCount?: number;
          failedCount?: number;
          skippedCount?: number;
          authError?: boolean;
        };

        if (event.type === 'start') {
          const total = event.total ?? 0;
          finalSummary.total = total;
          setSendingProgress({ index: 0, total, sent: 0, failed: 0, skipped: 0 });
          setPhaseMessage(
            total > 0
              ? `Sending newsletter to ${total} active subscriber(s) individually via Gmail...`
              : 'No active subscribers match this issue.'
          );
        } else if (event.type === 'progress' && event.record) {
          setHistory((prev) => [event.record!, ...prev]);
          setSendingProgress({
            index: event.index ?? 0,
            total: event.total ?? 0,
            sent: event.sentCount ?? 0,
            failed: event.failedCount ?? 0,
            skipped: event.skippedCount ?? 0,
          });
          setPhaseMessage(
            `Sent ${event.index}/${event.total}: ${event.record.recipientEmail} (${event.record.status})`
          );
          if (event.authError) {
            handleUnauthorized('Gmail authorization expired while sending. Please sign in again.');
          }
        } else if (event.type === 'done') {
          finalSummary = {
            total: event.total ?? finalSummary.total,
            sentCount: event.sentCount ?? 0,
            failedCount: event.failedCount ?? 0,
            skippedCount: event.skippedCount ?? 0,
          };
        }
      }
    }

    return finalSummary;
  };

  // Main 1-Click Automated Workflow (after initial confirmation modal)
  const executeFullAutomation = async () => {
    setConfirmAutoOpen(false);
    setActiveTab('overview');
    setSendingProgress(null);
    const startedAt = new Date().toISOString();
    let discoveredCount = 0;
    let selectedCount = 0;
    let generated: GeneratedNewsletter | null = null;

    try {
      const discovered = await runDiscover();
      discoveredCount = discovered.length;

      generated = await runGenerate(discovered);
      selectedCount = generated.selectedCount;

      const sendStats = await runStreamSend(generated);

      const status: ExecutionReport['status'] =
        sendStats.total === 0
          ? 'no-subscribers'
          : sendStats.failedCount === 0
          ? 'completed'
          : 'partial';

      setLastReport({
        runId: crypto.randomUUID(),
        campaignId: generated.id,
        newsletterSubject: generated.subject,
        discoveredCount,
        selectedCount,
        eligibleSubscribers: sendStats.total,
        sentCount: sendStats.sentCount,
        failedCount: sendStats.failedCount,
        skippedCount: sendStats.skippedCount,
        startedAt,
        finishedAt: new Date().toISOString(),
        status,
      });

      setPhase('done');
      setPhaseMessage(
        sendStats.total === 0
          ? `Discovered ${discoveredCount} innovations and generated preview. Add active subscribers to send emails.`
          : `Run finished: ${sendStats.sentCount} sent, ${sendStats.failedCount} failed, ${sendStats.skippedCount} skipped.`
      );
      showToast(
        sendStats.failedCount > 0 ? 'error' : 'ok',
        sendStats.total === 0
          ? 'Newsletter preview generated. No active subscribers to send to.'
          : `Delivered to ${sendStats.sentCount}/${sendStats.total} subscriber(s).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Automated run failed.';
      setPhase('error');
      setPhaseMessage(msg);
      setLastReport({
        runId: crypto.randomUUID(),
        campaignId: generated?.id,
        newsletterSubject: generated?.subject,
        discoveredCount,
        selectedCount,
        eligibleSubscribers: activeSubscribers.length,
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        startedAt,
        finishedAt: new Date().toISOString(),
        status: 'failed',
        errorMessage: msg,
      });
      showToast('error', msg);
    }
  };

  const handleFetchOnly = async () => {
    setSendingProgress(null);
    try {
      const found = await runDiscover();
      setPhase('idle');
      setPhaseMessage(`Discovered ${found.length} verified innovations.`);
      setActiveTab('explorer');
      showToast('ok', `Discovered ${found.length} innovations.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Discovery failed.';
      setPhase('error');
      setPhaseMessage(msg);
      showToast('error', msg);
    }
  };

  const handleGenerateOnly = async () => {
    if (innovations.length === 0) return;
    setSendingProgress(null);
    try {
      const draft = await runGenerate(innovations);
      setPhase('idle');
      setPhaseMessage(`Generated Issue #${draft.issueNumber} with ${draft.selectedCount} innovations.`);
      setActiveTab('preview');
      showToast('ok', `Newsletter Issue #${draft.issueNumber} ready for preview.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed.';
      setPhase('error');
      setPhaseMessage(msg);
      showToast('error', msg);
    }
  };

  const handleSendCurrentIssue = async () => {
    if (!newsletter) return;
    setConfirmSendPreviewOpen(false);
    const startedAt = new Date().toISOString();
    try {
      const stats = await runStreamSend(newsletter);
      setPhase('done');
      setPhaseMessage(`Sent ${stats.sentCount}/${stats.total} emails (${stats.failedCount} failed).`);
      setLastReport({
        runId: crypto.randomUUID(),
        campaignId: newsletter.id,
        newsletterSubject: newsletter.subject,
        discoveredCount: innovations.length,
        selectedCount: newsletter.selectedCount,
        eligibleSubscribers: stats.total,
        sentCount: stats.sentCount,
        failedCount: stats.failedCount,
        skippedCount: stats.skippedCount,
        startedAt,
        finishedAt: new Date().toISOString(),
        status: stats.failedCount === 0 ? 'completed' : 'partial',
      });
      setActiveTab('history');
      showToast(
        stats.failedCount > 0 ? 'error' : 'ok',
        `Issue sent: ${stats.sentCount} delivered, ${stats.failedCount} failed.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sending failed.';
      setPhase('error');
      setPhaseMessage(msg);
      showToast('error', msg);
    }
  };

  const handleRetryFailed = async () => {
    if (!newsletter || failedEmailsForCurrentIssue.length === 0) return;
    setConfirmRetryOpen(false);
    try {
      const stats = await runStreamSend(newsletter, failedEmailsForCurrentIssue);
      setPhase('done');
      setPhaseMessage(`Retry finished: ${stats.sentCount} delivered, ${stats.failedCount} still failed.`);
      setActiveTab('history');
      showToast(
        stats.failedCount > 0 ? 'error' : 'ok',
        `Retry finished: ${stats.sentCount} delivered, ${stats.failedCount} failed.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Retry failed.';
      setPhase('error');
      setPhaseMessage(msg);
      showToast('error', msg);
    }
  };

  const handleSendTestEmail = async (recipientEmail: string) => {
    setTestBusy(true);
    try {
      const res = await apiFetch('/api/gmail/test', {
        method: 'POST',
        body: JSON.stringify({
          toEmail: recipientEmail,
          senderDisplayName: settings.senderDisplayName,
          newsletter: newsletter || undefined,
        }),
      });
      const data = (await res.json()) as { record?: DeliveryRecord; error?: string };
      if (data.record) {
        setHistory((prev) => [data.record!, ...prev]);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send test email.');
      }
      setTestModalOpen(false);
      showToast('ok', `Test email accepted by Gmail for ${recipientEmail}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Test email failed.');
    } finally {
      setTestBusy(false);
    }
  };

  const handleClearResearch = () => {
    setConfirmClearOpen(false);
    setInnovations([]);
    setCitations([]);
    setNewsletter(null);
    setPhase('idle');
    setPhaseMessage('');
    setSendingProgress(null);
    showToast('ok', 'Cleared current research results and newsletter draft.');
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-navy-900">
        <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-600">Checking Gmail connection...</p>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <Radar className="w-5 h-5 text-navy-900 shrink-0" aria-hidden="true" />
          <span className="font-display text-base font-bold tracking-tight text-navy-900 whitespace-nowrap">
            Innovation Radar AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-navy-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs">
          <p className="font-medium text-slate-500 mb-0.5">Connected Gmail</p>
          <p className="font-mono text-slate-800 truncate" title={senderEmail || user?.email || ''}>
            {senderEmail || user?.email || 'Connected'}
          </p>
          <p className="text-slate-400 mt-2">
            In-memory list · resets on restart
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Radar className="w-5 h-5 text-navy-900" aria-hidden="true" />
                <span className="font-display text-sm font-bold text-navy-900">
                  Innovation Radar AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-navy-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-navy-900 rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-bold text-navy-900 truncate">
              {currentNavLabel}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setConfirmAutoOpen(true)}
            disabled={isBusy}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {isBusy && phase !== 'idle' ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowRight className="w-4 h-4 hidden sm:block" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Fetch &amp; Send Newsletter</span>
            <span className="sm:hidden">Run &amp; Send</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-6 rounded-md border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
                toast.kind === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              innovations={innovations}
              newsletter={newsletter}
              subscribers={subscribers}
              history={history}
              phase={phase}
              phaseMessage={phaseMessage}
              sendingProgress={sendingProgress}
              lastReport={lastReport}
              isBusy={isBusy}
              onStartFullAutomation={() => setConfirmAutoOpen(true)}
              onFetchOnly={handleFetchOnly}
              onGenerateOnly={handleGenerateOnly}
              onOpenTestEmail={() => setTestModalOpen(true)}
              onRetryFailed={() => setConfirmRetryOpen(true)}
              onClearResearch={() => setConfirmClearOpen(true)}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'explorer' && (
            <InnovationExplorerView
              innovations={innovations}
              citations={citations}
              selectedIds={newsletter?.selectedInnovationIds ?? []}
              isLoading={phase === 'discovering'}
              onFetchOnly={handleFetchOnly}
            />
          )}

          {activeTab === 'subscribers' && (
            <SubscribersView
              subscribers={subscribers}
              senderEmail={senderEmail}
              onAddSubscriber={handleAddSubscriber}
              onBulkImport={handleBulkImport}
              onUpdateSubscriber={handleUpdateSubscriber}
              onDeleteSubscriber={handleDeleteSubscriber}
            />
          )}

          {activeTab === 'preview' && (
            <NewsletterPreviewView
              newsletter={newsletter}
              eligibleCount={eligibleForCurrentNewsletter}
              hasInnovations={innovations.length > 0}
              hasFailedForIssue={failedEmailsForCurrentIssue.length > 0}
              isGenerating={phase === 'generating'}
              isSending={phase === 'sending'}
              onGenerateOnly={handleGenerateOnly}
              onOpenTestEmail={() => setTestModalOpen(true)}
              onRetryFailed={() => setConfirmRetryOpen(true)}
              onSendPreviewIssue={() => setConfirmSendPreviewOpen(true)}
            />
          )}

          {activeTab === 'history' && (
            <EmailHistoryView
              history={history}
              canRetry={!!newsletter && failedEmailsForCurrentIssue.length > 0}
              isSending={phase === 'sending'}
              onRetryFailed={() => setConfirmRetryOpen(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              senderEmail={senderEmail}
              onChangeSettings={setSettings}
              onReconnectGmail={handleLogin}
              onSignOut={handleSignOut}
              isSigningIn={isLoggingIn}
            />
          )}
        </main>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmModal
        open={confirmAutoOpen}
        title="Start automated newsletter run?"
        description={
          activeSubscribers.length > 0
            ? `This will run the entire sequence automatically without requiring a second click: discover recent innovations, draft the newsletter preview, and send it individually via Gmail (${senderEmail}) to eligible active subscribers.`
            : 'No active subscribers are currently in your list. You can still run discovery and generate the newsletter preview now, then add subscribers before sending.'
        }
        details={[
          `Industries monitored: ${settings.preferredIndustries.length} of ${ALL_INDUSTRIES.length}`,
          `Target discoveries: ${settings.targetDiscoveries} (top ${settings.maxNewsletterItems} selected)`,
          `Active subscribers in list: ${activeSubscribers.length}`,
          `Sender account: ${senderEmail || 'Connected Gmail'}`,
        ]}
        confirmLabel={activeSubscribers.length > 0 ? 'Start & Send Automatically' : 'Fetch & Generate Preview'}
        onConfirm={executeFullAutomation}
        onCancel={() => setConfirmAutoOpen(false)}
      />

      <ConfirmModal
        open={confirmSendPreviewOpen}
        title="Send current newsletter issue?"
        description={`Send "${newsletter?.subject || ''}" individually via Gmail (${senderEmail}) to ${eligibleForCurrentNewsletter} matching active subscriber(s).`}
        confirmLabel={`Send to ${eligibleForCurrentNewsletter} Recipient(s)`}
        onConfirm={handleSendCurrentIssue}
        onCancel={() => setConfirmSendPreviewOpen(false)}
      />

      <ConfirmModal
        open={confirmRetryOpen}
        title="Retry failed deliveries?"
        description={`Resend the current newsletter issue individually via Gmail (${senderEmail}) to ${failedEmailsForCurrentIssue.length} failed recipient(s).`}
        details={failedEmailsForCurrentIssue.slice(0, 6)}
        confirmLabel="Retry Failed Emails"
        onConfirm={handleRetryFailed}
        onCancel={() => setConfirmRetryOpen(false)}
      />

      <ConfirmModal
        open={confirmClearOpen}
        title="Clear current research results?"
        description="This removes all currently discovered innovations, grounding citations, and the generated newsletter draft from this browser session. Your subscribers and email history remain intact."
        confirmLabel="Clear Results"
        destructive
        onConfirm={handleClearResearch}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <TestEmailModal
        open={testModalOpen}
        defaultEmail={senderEmail}
        hasNewsletter={!!newsletter}
        busy={testBusy}
        onSend={handleSendTestEmail}
        onClose={() => setTestModalOpen(false)}
      />
    </div>
  );
}
