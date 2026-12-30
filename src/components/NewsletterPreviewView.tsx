import { useState } from 'react';
import { ExternalLink, Loader2, Mail, RefreshCw } from 'lucide-react';
import type { GeneratedNewsletter } from '../types.ts';

interface NewsletterPreviewViewProps {
  newsletter: GeneratedNewsletter | null;
  eligibleCount: number;
  hasInnovations: boolean;
  hasFailedForIssue: boolean;
  isGenerating: boolean;
  isSending: boolean;
  onGenerateOnly: () => void;
  onOpenTestEmail: () => void;
  onRetryFailed: () => void;
  onSendPreviewIssue: () => void;
}

export function NewsletterPreviewView({
  newsletter,
  eligibleCount,
  hasInnovations,
  hasFailedForIssue,
  isGenerating,
  isSending,
  onGenerateOnly,
  onOpenTestEmail,
  onRetryFailed,
  onSendPreviewIssue,
}: NewsletterPreviewViewProps) {
  const [viewMode, setViewMode] = useState<'html' | 'text'>('html');

  if (isGenerating && !newsletter) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <Loader2 className="w-6 h-6 text-navy-900 animate-spin mx-auto mb-3" />
        <p className="font-display text-base font-semibold text-navy-900">
          Drafting Innovation Radar AI edition
        </p>
        <p className="text-sm text-slate-500 mt-1">
          Selecting the strongest discoveries and assembling responsive HTML and plain-text layouts.
        </p>
      </div>
    );
  }

  if (!newsletter) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="font-display text-lg font-semibold text-navy-900 mb-2">
          No newsletter draft generated yet
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          {hasInnovations
            ? 'Your discovered innovations are ready. Generate the newsletter issue to inspect the subject line, HTML layout, and plain-text copy.'
            : 'Discover innovations first, or click Fetch Innovations & Send Newsletter from the Overview tab.'}
        </p>
        <button
          type="button"
          onClick={onGenerateOnly}
          disabled={!hasInnovations || isGenerating}
          className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          Generate Newsletter
        </button>
      </div>
    );
  }

  const previewHtml = newsletter.htmlTemplate.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, '#unsubscribe-preview');
  const previewText = newsletter.plainTextTemplate.replace(
    /\{\{UNSUBSCRIBE_URL\}\}/g,
    'https://your-app-url/api/unsubscribe?email=subscriber@example.com'
  );

  return (
    <div className="space-y-6">
      {/* Header Metadata & Actions */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500 mb-1 tabular-nums">
              Issue #{newsletter.issueNumber} · {newsletter.dateLabel} ·{' '}
              {newsletter.selectedCount} selected innovations · {eligibleCount} eligible active recipient(s)
            </p>
            <h2 className="font-display text-xl font-bold text-navy-900 leading-snug">
              {newsletter.subject}
            </h2>
            <p className="text-sm text-slate-600 mt-1">{newsletter.preheader}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenTestEmail}
              disabled={isSending}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Send test email
            </button>
            {hasFailedForIssue && (
              <button
                type="button"
                onClick={onRetryFailed}
                disabled={isSending}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry failed
              </button>
            )}
            <button
              type="button"
              onClick={onSendPreviewIssue}
              disabled={isSending || eligibleCount === 0}
              className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Send this issue ({eligibleCount})
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('html')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'html'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              HTML Email Preview
            </button>
            <button
              type="button"
              onClick={() => setViewMode('text')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'text'
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              Plain-Text Version
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Rendered in an isolated sandbox identical to email client HTML
          </span>
        </div>
      </section>

      {/* Main Split: Preview Pane + Selected Items Index */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 rounded-lg border border-slate-200 bg-white overflow-hidden">
          {viewMode === 'html' ? (
            <iframe
              title="Newsletter HTML preview"
              srcDoc={previewHtml}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              className="w-full h-[780px] border-0 bg-slate-100"
            />
          ) : (
            <pre className="p-6 text-xs leading-relaxed font-mono text-slate-800 whitespace-pre-wrap overflow-x-auto max-h-[780px]">
              {previewText}
            </pre>
          )}
        </div>

        <aside className="xl:col-span-4 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-navy-900">
            Selected Innovations ({newsletter.selectedCount})
          </h3>

          <div className="space-y-4 divide-y divide-slate-100">
            <div className="pt-1">
              <p className="text-xs font-semibold text-navy-800 mb-0.5">
                Lead Story · {newsletter.topInnovation.industry}
              </p>
              <p className="text-sm font-medium text-slate-900 leading-snug">
                {newsletter.topInnovation.title}
              </p>
              <a
                href={newsletter.topInnovation.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline mt-1"
              >
                {newsletter.topInnovation.sourceName}
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            {newsletter.sections.map((section) =>
              section.items.map((item) => (
                <div key={item.innovationId} className="pt-3">
                  <p className="text-xs text-slate-500 mb-0.5">{section.industry}</p>
                  <p className="text-sm font-medium text-slate-900 leading-snug">
                    {item.title}
                  </p>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline mt-1"
                  >
                    {item.sourceName}
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
