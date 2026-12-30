import { CheckCircle2, LogOut, RefreshCw } from 'lucide-react';
import { ALL_INDUSTRIES, type AppSettings, type ResearchDateRange } from '../types.ts';

interface SettingsViewProps {
  settings: AppSettings;
  senderEmail: string;
  onChangeSettings: (next: AppSettings) => void;
  onReconnectGmail: () => void;
  onSignOut: () => void;
  isSigningIn: boolean;
}

export function SettingsView({
  settings,
  senderEmail,
  onChangeSettings,
  onReconnectGmail,
  onSignOut,
  isSigningIn,
}: SettingsViewProps) {
  const toggleIndustry = (ind: string) => {
    const exists = settings.preferredIndustries.includes(ind);
    const next = exists
      ? settings.preferredIndustries.filter((i) => i !== ind)
      : [...settings.preferredIndustries, ind];
    if (next.length === 0) return;
    onChangeSettings({ ...settings, preferredIndustries: next });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Gmail Account Section */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-navy-900">
          Gmail Sender Connection
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Connected for sending
            </p>
            <p className="font-mono text-sm text-slate-900">{senderEmail}</p>
            <p className="text-xs text-slate-500 mt-1">
              Access is limited to sending email on your behalf and displaying this address.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReconnectGmail}
              disabled={isSigningIn}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Reconnect Gmail
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        <div className="pt-2 max-w-sm">
          <label htmlFor="sender-display-name" className="block text-xs font-medium text-slate-600 mb-1">
            Sender display name
          </label>
          <input
            id="sender-display-name"
            type="text"
            value={settings.senderDisplayName}
            onChange={(e) =>
              onChangeSettings({ ...settings, senderDisplayName: e.target.value })
            }
            placeholder="Innovation Radar AI"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:border-navy-700"
          />
        </div>
      </section>

      {/* Research & Newsletter Parameters */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <h2 className="font-display text-base font-semibold text-navy-900">
          Research &amp; Newsletter Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label htmlFor="target-discoveries" className="block text-xs font-medium text-slate-600 mb-1">
              Discoveries per run (10–20)
            </label>
            <input
              id="target-discoveries"
              type="number"
              min={10}
              max={20}
              value={settings.targetDiscoveries}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  targetDiscoveries: Math.min(20, Math.max(10, Number(e.target.value) || 14)),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="max-newsletter-items" className="block text-xs font-medium text-slate-600 mb-1">
              Innovations in newsletter (5–10)
            </label>
            <input
              id="max-newsletter-items"
              type="number"
              min={5}
              max={10}
              value={settings.maxNewsletterItems}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  maxNewsletterItems: Math.min(10, Math.max(5, Number(e.target.value) || 7)),
                })
              }
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="date-range" className="block text-xs font-medium text-slate-600 mb-1">
              Research date range
            </label>
            <select
              id="date-range"
              value={settings.dateRange}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  dateRange: e.target.value as ResearchDateRange,
                })
              }
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value="7d">Past 7 days</option>
              <option value="14d">Past 14 days</option>
              <option value="30d">Past 30 days</option>
              <option value="90d">Past 90 days</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-600">
              Preferred industries ({settings.preferredIndustries.length}/{ALL_INDUSTRIES.length})
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeSettings({ ...settings, preferredIndustries: [...ALL_INDUSTRIES] })
              }
              className="text-xs text-navy-800 hover:underline"
            >
              Select all 12
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border border-slate-200 rounded-md p-4 bg-slate-50/50">
            {ALL_INDUSTRIES.map((ind) => (
              <label
                key={ind}
                className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer py-0.5"
              >
                <input
                  type="checkbox"
                  checked={settings.preferredIndustries.includes(ind)}
                  onChange={() => toggleIndustry(ind)}
                  className="rounded border-slate-300 text-navy-900"
                />
                <span>{ind}</span>
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
