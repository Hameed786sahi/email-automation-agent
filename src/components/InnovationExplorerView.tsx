import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type { GroundingCitation, Innovation } from '../types.ts';

interface InnovationExplorerViewProps {
  innovations: Innovation[];
  citations: GroundingCitation[];
  selectedIds: string[];
  isLoading: boolean;
  onFetchOnly: () => void;
}

export function InnovationExplorerView({
  innovations,
  citations,
  selectedIds,
  isLoading,
  onFetchOnly,
}: InnovationExplorerViewProps) {
  const [query, setQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const availableIndustries = useMemo(() => {
    const unique = Array.from(new Set(innovations.map((i) => i.industry))).sort();
    return ['All', ...unique];
  }, [innovations]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return innovations.filter((item) => {
      if (industryFilter !== 'All' && item.industry !== industryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.industry.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.whatMakesItInnovative.toLowerCase().includes(q)
      );
    });
  }, [innovations, industryFilter, query]);

  if (isLoading && innovations.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <Loader2 className="w-6 h-6 text-navy-900 animate-spin mx-auto mb-3" />
        <p className="font-display text-base font-semibold text-navy-900">
          Searching live sources for recent innovations
        </p>
        <p className="text-sm text-slate-500 mt-1">
          Collecting, verifying URLs, deduplicating, and ranking 10–20 breakthroughs.
        </p>
      </div>
    );
  }

  if (innovations.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
        <h2 className="font-display text-lg font-semibold text-navy-900 mb-2">
          No innovations discovered yet
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          Run a live research scan to collect recent breakthroughs across your preferred
          industries with Google Search grounding.
        </p>
        <button
          type="button"
          onClick={onFetchOnly}
          className="px-4 py-2 text-sm font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          Fetch Innovations
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, industry, or source..."
            aria-label="Search innovations"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-navy-700"
          />
        </div>

        <select
          value={industryFilter}
          onChange={(e) => setIndustryFilter(e.target.value)}
          aria-label="Filter by industry"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-800 max-w-xs"
        >
          {availableIndustries.map((ind) => (
            <option key={ind} value={ind}>
              {ind === 'All' ? `All industries (${innovations.length})` : ind}
            </option>
          ))}
        </select>

        <span className="text-xs text-slate-500 tabular-nums sm:ml-auto whitespace-nowrap">
          Showing {filtered.length} of {innovations.length}
        </span>
      </div>

      {/* Article Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No discovered innovations match your current search or industry filter.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {filtered.map((item) => {
            const expanded = expandedId === item.id;
            const isSelected = selectedSet.has(item.id);
            return (
              <article key={item.id} className="p-6 hover:bg-slate-50/50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-1.5">
                      <span className="font-mono tabular-nums text-navy-900 font-semibold">
                        #{item.rank}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.industry}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sourceName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{item.publishedDate}</span>
                      {item.verifiedCitation && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Search verified
                          </span>
                        </>
                      )}
                      {isSelected && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-navy-900">In newsletter</span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                      {item.title}
                    </h3>

                    <p className="text-sm leading-relaxed text-slate-600 mt-2 max-w-4xl">
                      {item.description}
                    </p>
                  </div>

                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy-900 border border-slate-300 bg-white hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    Source
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : item.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:text-navy-900 transition-colors"
                  >
                    {expanded ? (
                      <>
                        Hide AI analysis
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        View AI analysis
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {expanded && (
                  <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                    <div>
                      <h4 className="font-semibold text-navy-900 mb-1">
                        What makes it innovative
                      </h4>
                      <p className="text-slate-600 leading-relaxed">
                        {item.whatMakesItInnovative || 'Not specified by source.'}
                      </p>

                      <h4 className="font-semibold text-navy-900 mt-4 mb-1">
                        Potential impact
                      </h4>
                      <p className="text-slate-600 leading-relaxed">
                        {item.potentialImpact || 'Not specified by source.'}
                      </p>
                    </div>

                    <div className="space-y-4">
                      {item.realWorldApplications.length > 0 && (
                        <div>
                          <h4 className="font-semibold text-navy-900 mb-1">
                            Real-world applications
                          </h4>
                          <ul className="space-y-1 text-slate-600">
                            {item.realWorldApplications.map((app, i) => (
                              <li key={i}>· {app}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {item.advantages.length > 0 && (
                          <div>
                            <h4 className="font-semibold text-emerald-800 mb-1">
                              Advantages
                            </h4>
                            <ul className="space-y-1 text-slate-600 text-xs leading-relaxed">
                              {item.advantages.map((adv, i) => (
                                <li key={i}>· {adv}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {item.limitations.length > 0 && (
                          <div>
                            <h4 className="font-semibold text-slate-800 mb-1">
                              Limitations
                            </h4>
                            <ul className="space-y-1 text-slate-600 text-xs leading-relaxed">
                              {item.limitations.map((lim, i) => (
                                <li key={i}>· {lim}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Grounding Citations Footer */}
      {citations.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="font-display text-sm font-semibold text-navy-900 mb-3">
            Google Search Grounding Citations ({citations.length})
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs">
            {citations.slice(0, 20).map((cite) => (
              <li key={cite.url} className="truncate">
                <a
                  href={cite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 hover:underline"
                >
                  {cite.title || cite.url}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
