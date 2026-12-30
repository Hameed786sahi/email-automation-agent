import { useState } from 'react';
import { CheckCircle2, AlertCircle, MinusCircle, RefreshCw } from 'lucide-react';
import type { DeliveryRecord } from '../types.ts';

interface EmailHistoryViewProps {
  history: DeliveryRecord[];
  canRetry: boolean;
  isSending: boolean;
  onRetryFailed: () => void;
}

export function EmailHistoryView({
  history,
  canRetry,
  isSending,
  onRetryFailed,
}: EmailHistoryViewProps) {
  const [filter, setFilter] = useState<'all' | 'sent' | 'failed' | 'skipped'>('all');

  const sentCount = history.filter((r) => r.status === 'sent').length;
  const failedCount = history.filter((r) => r.status === 'failed').length;
  const skippedCount = history.filter((r) => r.status === 'skipped').length;

  const visible = history.filter((r) => (filter === 'all' ? true : r.status === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md w-fit">
          {([
            ['all', `All (${history.length})`],
            ['sent', `Sent (${sentCount})`],
            ['failed', `Failed (${failedCount})`],
            ['skipped', `Skipped (${skippedCount})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                filter === key
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRetryFailed}
          disabled={!canRetry || isSending || failedCount === 0}
          className="px-3.5 py-2 text-xs font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry failed deliveries
        </button>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            {history.length === 0
              ? 'No emails have been sent yet. Only confirmed Gmail API dispatches appear here.'
              : 'No delivery records match this status filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Recipient</th>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      {rec.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Sent{rec.isTest ? ' (test)' : ''}
                        </span>
                      ) : rec.status === 'failed' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Failed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Skipped
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{rec.recipientName}</div>
                      <div className="text-xs font-mono text-slate-500">{rec.recipientEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 max-w-xs truncate">
                      {rec.newsletterSubject}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(rec.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-xs max-w-xs">
                      {rec.status === 'sent' ? (
                        <span className="font-mono text-slate-500">
                          Gmail ID: {rec.messageId}
                        </span>
                      ) : (
                        <span className={rec.status === 'failed' ? 'text-red-700' : 'text-slate-600'}>
                          {rec.error || 'Unknown error'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
