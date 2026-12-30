import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';

interface TestEmailModalProps {
  open: boolean;
  defaultEmail: string;
  hasNewsletter: boolean;
  busy: boolean;
  onSend: (email: string) => void;
  onClose: () => void;
}

export function TestEmailModal({
  open,
  defaultEmail,
  hasNewsletter,
  busy,
  onSend,
  onClose,
}: TestEmailModalProps) {
  const [recipient, setRecipient] = useState(defaultEmail);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRecipient(defaultEmail);
      setError(null);
    }
  }, [open, defaultEmail]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = recipient.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setError('Please enter a valid recipient email address.');
      return;
    }
    setError(null);
    onSend(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="test-email-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
          <h2 id="test-email-title" className="font-display text-lg font-semibold text-navy-900">
            Send Test Email via Gmail
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="text-slate-400 hover:text-slate-700 p-1 -m-1 rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-5 space-y-3">
          <p className="text-sm text-slate-600 leading-relaxed">
            {hasNewsletter
              ? 'Sends a real [TEST] copy of the current newsletter issue from your connected Gmail account.'
              : 'Sends a real verification message from your connected Gmail account to confirm sending works.'}
          </p>
          <div>
            <label htmlFor="test-recipient" className="block text-xs font-medium text-slate-600 mb-1">
              Recipient email
            </label>
            <input
              id="test-recipient"
              type="email"
              required
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:border-navy-700"
            />
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 rounded-b-lg">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {busy ? 'Sending...' : 'Send Test Email'}
          </button>
        </div>
      </form>
    </div>
  );
}
