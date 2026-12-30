import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Info,
  Plus,
  Trash2,
  Edit2,
  Upload,
  Check,
  X,
} from 'lucide-react';
import { ALL_INDUSTRIES, type Subscriber } from '../types.ts';

interface SubscribersViewProps {
  subscribers: Subscriber[];
  senderEmail: string;
  onAddSubscriber: (payload: {
    name: string;
    email: string;
    industries: string[];
    active: boolean;
  }) => Promise<void>;
  onBulkImport: (
    items: Array<{ name?: string; email: string; industries?: string[]; active?: boolean }>,
    defaultIndustries: string[]
  ) => Promise<{ added: number; duplicates: number; invalid: number }>;
  onUpdateSubscriber: (
    id: string,
    payload: Partial<Pick<Subscriber, 'name' | 'email' | 'industries' | 'active'>>
  ) => Promise<void>;
  onDeleteSubscriber: (id: string) => Promise<void>;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function SubscribersView({
  subscribers,
  senderEmail,
  onAddSubscriber,
  onBulkImport,
  onUpdateSubscriber,
  onDeleteSubscriber,
}: SubscribersViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [selectedIndustries, setSelectedIndustries] = useState<string[]>([...ALL_INDUSTRIES]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeCount = subscribers.filter((s) => s.active).length;

  const toggleIndustry = (ind: string) => {
    setSelectedIndustries((prev) =>
      prev.includes(ind) ? prev.filter((item) => item !== ind) : [...prev, ind]
    );
  };

  const resetForm = () => {
    setName('');
    setEmail('');
    setSelectedIndustries([...ALL_INDUSTRIES]);
    setEditingId(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setFeedback({ kind: 'error', text: 'Enter a valid email address.' });
      return;
    }
    if (selectedIndustries.length === 0) {
      setFeedback({ kind: 'error', text: 'Select at least one industry for this subscriber.' });
      return;
    }

    setBusy(true);
    try {
      if (editingId) {
        await onUpdateSubscriber(editingId, {
          name: name.trim() || trimmedEmail.split('@')[0],
          email: trimmedEmail,
          industries: selectedIndustries,
        });
        setFeedback({ kind: 'ok', text: `Updated ${trimmedEmail}.` });
      } else {
        await onAddSubscriber({
          name: name.trim() || trimmedEmail.split('@')[0],
          email: trimmedEmail,
          industries: selectedIndustries,
          active: true,
        });
        setFeedback({ kind: 'ok', text: `Added ${trimmedEmail}.` });
      }
      resetForm();
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not save subscriber.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddSelf = async () => {
    if (!senderEmail) return;
    setFeedback(null);
    setBusy(true);
    try {
      await onAddSubscriber({
        name: senderEmail.split('@')[0],
        email: senderEmail,
        industries: [...ALL_INDUSTRIES],
        active: true,
      });
      setFeedback({ kind: 'ok', text: `Added your Gmail (${senderEmail}) as an active subscriber.` });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not add your Gmail.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasteImport = async () => {
    setFeedback(null);
    const tokens = pasteText
      .split(/[\n,;]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      setFeedback({ kind: 'error', text: 'Paste one or more email addresses first.' });
      return;
    }

    const items = tokens.map((raw) => {
      const match = raw.match(/^(.*?)<([^>]+)>$/);
      if (match) {
        return { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() };
      }
      return { email: raw };
    });

    setBusy(true);
    try {
      const result = await onBulkImport(
        items,
        selectedIndustries.length > 0 ? selectedIndustries : [...ALL_INDUSTRIES]
      );
      setPasteText('');
      setFeedback({
        kind: 'ok',
        text: `Imported ${result.added} subscriber(s). Duplicates skipped: ${result.duplicates}. Invalid: ${result.invalid}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Bulk import failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length === 0) {
        setFeedback({ kind: 'error', text: 'The CSV file is empty.' });
        return;
      }

      const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const hasHeader = header.some((h) => h.includes('email'));
      const startRow = hasHeader ? 1 : 0;
      const emailIdx = hasHeader ? Math.max(0, header.findIndex((h) => h.includes('email'))) : 0;
      const nameIdx = hasHeader ? header.findIndex((h) => h.includes('name')) : 1;
      const industryIdx = hasHeader ? header.findIndex((h) => h.includes('industr')) : -1;
      const activeIdx = hasHeader ? header.findIndex((h) => h.includes('active') || h.includes('status')) : -1;

      const items = lines.slice(startRow).map((line) => {
        const cols = parseCsvLine(line);
        const rawEmail = cols[emailIdx] ?? '';
        const rawName = nameIdx >= 0 ? cols[nameIdx] ?? '' : '';
        const rawInd = industryIdx >= 0 ? cols[industryIdx] ?? '' : '';
        const rawStatus = activeIdx >= 0 ? (cols[activeIdx] ?? '').toLowerCase() : 'active';
        const industries = rawInd
          ? rawInd.split(/[;|]/).map((s) => s.trim()).filter(Boolean)
          : undefined;
        const active = !(rawStatus === 'false' || rawStatus === 'inactive' || rawStatus === '0' || rawStatus === 'no');
        return { name: rawName, email: rawEmail, industries, active };
      });

      setBusy(true);
      const result = await onBulkImport(items, [...ALL_INDUSTRIES]);
      setFeedback({
        kind: 'ok',
        text: `CSV imported: ${result.added} added, ${result.duplicates} duplicate(s), ${result.invalid} invalid.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to read CSV file.',
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleEditClick = (sub: Subscriber) => {
    setEditingId(sub.id);
    setName(sub.name);
    setEmail(sub.email);
    setSelectedIndustries(sub.industries.length > 0 ? sub.industries : [...ALL_INDUSTRIES]);
    setFeedback(null);
  };

  const visibleSubscribers = subscribers.filter((s) => {
    if (statusFilter === 'active' && !s.active) return false;
    if (statusFilter === 'inactive' && s.active) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const selfAlreadyAdded =
    !!senderEmail && subscribers.some((s) => s.email.toLowerCase() === senderEmail.toLowerCase());

  return (
    <div className="space-y-6">
      {/* Honest In-Memory Notice */}
      <div className="rounded-lg border border-slate-200 bg-slate-100/80 px-4 py-3 flex items-start gap-2.5 text-sm text-slate-700">
        <Info className="w-4 h-4 text-navy-900 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          Subscribers are stored in an <strong>in-memory list</strong> (no database is used).
          Any additions, edits, or unsubscribes stay active during this session and{' '}
          <strong>reset automatically when the server restarts</strong>.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-4 py-2.5 text-sm flex items-center justify-between gap-3 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Add / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-navy-900">
              {editingId ? 'Edit Subscriber' : 'Add Subscriber'}
            </h2>
            {!editingId && senderEmail && !selfAlreadyAdded && (
              <button
                type="button"
                onClick={handleAddSelf}
                disabled={busy}
                className="text-xs font-semibold text-navy-800 hover:underline whitespace-nowrap shrink-0"
              >
                + Add my Gmail ({senderEmail})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sub-name" className="block text-xs font-medium text-slate-600 mb-1">
                Name
              </label>
              <input
                id="sub-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:border-navy-700"
              />
            </div>
            <div>
              <label htmlFor="sub-email" className="block text-xs font-medium text-slate-600 mb-1">
                Email address
              </label>
              <input
                id="sub-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:border-navy-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">
                Selected industries ({selectedIndustries.length}/{ALL_INDUSTRIES.length})
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedIndustries([...ALL_INDUSTRIES])}
                  className="text-navy-800 hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndustries([])}
                  className="text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto border border-slate-200 rounded-md p-3 bg-slate-50/60">
              {ALL_INDUSTRIES.map((ind) => (
                <label
                  key={ind}
                  className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-0.5"
                >
                  <input
                    type="checkbox"
                    checked={selectedIndustries.includes(ind)}
                    onChange={() => toggleIndustry(ind)}
                    className="rounded border-slate-300 text-navy-900"
                  />
                  <span className="truncate">{ind}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {editingId ? 'Save Changes' : 'Add Subscriber'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* Bulk Paste & CSV Import */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-navy-900 mb-1">
              Paste Multiple Emails
            </h2>
            <p className="text-xs text-slate-500 mb-2.5">
              Separate with commas, semicolons, or new lines. Format{' '}
              <span className="font-mono">Name &lt;email@domain.com&gt;</span> also works.
            </p>
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'jane@example.com\nSam Patel <sam@example.com>'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:border-navy-700 font-mono"
            />
            <button
              type="button"
              onClick={handlePasteImport}
              disabled={busy || !pasteText.trim()}
              className="mt-2.5 px-4 py-2 text-xs font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Import Pasted Emails
            </button>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="font-display text-sm font-semibold text-navy-900 mb-1">
              Import from CSV
            </h3>
            <p className="text-xs text-slate-500 mb-3">
              Columns supported: <span className="font-mono">name, email, industries, active</span>.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
              id="csv-upload"
            />
            <label
              htmlFor="csv-upload"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Choose CSV File
            </label>
          </div>
        </div>
      </div>

      {/* Subscriber Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-semibold text-navy-900 tabular-nums">
            Subscribers ({subscribers.length} total · {activeCount} active)
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter name or email..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48"
            />
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              {(['all', 'active', 'inactive'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStatusFilter(mode)}
                  className={`px-2.5 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === mode
                      ? 'bg-white text-navy-900 shadow-sm'
                      : 'text-slate-600 hover:text-navy-900'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {visibleSubscribers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {subscribers.length === 0
              ? 'No subscribers yet. Add an email above, click "+ Add my Gmail", or import a CSV file.'
              : 'No subscribers match your filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Subscriber</th>
                  <th className="py-2.5 px-4">Industries</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSubscribers.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{sub.name}</div>
                      <div className="text-xs text-slate-500 font-mono">{sub.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                      {sub.industries.length >= ALL_INDUSTRIES.length
                        ? 'All 12 industries'
                        : `${sub.industries.length} selected (${sub.industries.slice(0, 2).join(', ')}${sub.industries.length > 2 ? ', ...' : ''})`}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onUpdateSubscriber(sub.id, { active: !sub.active })}
                        className={`text-xs font-semibold hover:underline whitespace-nowrap shrink-0 ${
                          sub.active ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {sub.active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditClick(sub)}
                        aria-label={`Edit ${sub.email}`}
                        className="p-1.5 text-slate-500 hover:text-navy-900 transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSubscriber(sub.id)}
                        aria-label={`Remove ${sub.email}`}
                        className="p-1.5 text-slate-500 hover:text-red-700 transition-colors ml-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
