import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  GeneratedNewsletter,
  GroundingCitation,
  Innovation,
  ResearchDateRange,
} from '../src/types.ts';
import {
  renderNewsletterHtml,
  renderNewsletterPlainText,
  sanitizeUrl,
} from './emailTemplate.ts';

const GEMINI_MODEL = 'gemini-helium';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Check your key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatGeminiError(err: unknown): Error {
  const message =
    err instanceof Error ? err.message : String(err ?? 'Unknown Gemini error');
  const lower = message.toLowerCase();
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new Error(
      'Gemini API quota reached (429). Wait a moment and retry, or check your billing-enabled key in Settings > Secrets.'
    );
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return new Error(
      'Gemini API key could not be validated. Please check Settings > Secrets.'
    );
  }
  return new Error(`Gemini request failed: ${message}`);
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const retryable =
        msg.includes('503') ||
        msg.includes('502') ||
        msg.includes('500') ||
        msg.includes('timeout') ||
        msg.includes('econnreset') ||
        msg.includes('fetch failed');
      if (!retryable || attempt === maxRetries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
  }
  throw formatGeminiError(lastError);
}

function extractCitations(interaction: { steps?: Array<Record<string, unknown>> }): GroundingCitation[] {
  const seen = new Set<string>();
  const citations: GroundingCitation[] = [];
  for (const step of interaction.steps ?? []) {
    if (step && step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block && block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann && ann.type === 'url_citation' && typeof ann.url === 'string') {
              const safe = sanitizeUrl(ann.url);
              if (safe && !seen.has(safe)) {
                seen.add(safe);
                citations.push({
                  url: safe,
                  title: typeof ann.title === 'string' ? ann.title : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return citations;
}

function extractJsonArray(raw: string): unknown[] {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { innovations?: unknown[] }).innovations)) {
      return (parsed as { innovations: unknown[] }).innovations;
    }
  } catch {
    // Fall through to bracket extraction
  }

  const start = candidate.indexOf('[');
  const end = candidate.lastIndexOf(']');
  if (start !== -1 && end > start) {
    const sliced = candidate.slice(start, end + 1);
    const parsed = JSON.parse(sliced);
    if (Array.isArray(parsed)) return parsed;
  }
  throw new Error('Could not parse structured innovation list from Gemini response.');
}

function normalizeUrlKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    parsed.searchParams.delete('utm_source');
    parsed.searchParams.delete('utm_medium');
    parsed.searchParams.delete('utm_campaign');
    return parsed.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dateRangeDescription(range: ResearchDateRange): string {
  switch (range) {
    case '7d':
      return 'past 7 days';
    case '14d':
      return 'past 14 days';
    case '90d':
      return 'past 90 days';
    default:
      return 'past 30 days';
  }
}

function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Unknown source';
  }
}

export async function discoverInnovations(params: {
  industries: string[];
  targetCount: number;
  dateRange: ResearchDateRange;
}): Promise<{
  innovations: Innovation[];
  citations: GroundingCitation[];
  fetchedAt: string;
}> {
  const ai = getClient();
  const safeCount = Math.min(20, Math.max(10, Math.round(params.targetCount || 14)));
  const rangeText = dateRangeDescription(params.dateRange);
  const industryList = params.industries.join(', ');
  const today = new Date().toISOString().slice(0, 10);

  const prompt = `Today's date is ${today}. Use Google Search to discover ${safeCount} real, recent, verified technological and scientific innovations published primarily within the ${rangeText} across these industries: ${industryList}.

Requirements:
- Every entry MUST be based on real web search results you retrieved right now. Do NOT fabricate titles, URLs, dates, or organizations.
- Prefer original research labs, universities, journals (Nature, Science, IEEE Spectrum, MIT Technology Review, arXiv), official engineering/company announcements, and credible industry publications.
- Ensure broad coverage across the selected industries with zero duplicate stories.
- Rank discoveries from most compelling to least compelling by relevance, novelty, and real-world potential impact.
- Return ONLY a valid JSON array of objects (no extra prose outside JSON) with these exact keys:
  - "title": string (concise, accurate headline)
  - "industry": string (must match one of the selected industries exactly)
  - "sourceName": string (publication or institution name)
  - "sourceUrl": string (direct https:// URL from search results)
  - "publishedDate": string (ISO YYYY-MM-DD or exact date shown by source)
  - "description": string (2-3 clear sentences explaining what was built or discovered)
  - "whatMakesItInnovative": string (1-2 sentences on the breakthrough vs prior state)
  - "realWorldApplications": string[] (2-4 concrete practical uses)
  - "potentialImpact": string (1-2 sentences on industry/societal impact)
  - "advantages": string[] (2-3 key strengths)
  - "limitations": string[] (2-3 realistic constraints, risks, or current bottlenecks)`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      system_instruction:
        'You are a rigorous technology research analyst for Innovation Radar AI. You strictly report grounded, verifiable innovations from live Google Search results and output clean JSON arrays with zero fabricated URLs.',
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'medium' },
      store: false,
    })
  );

  const citations = extractCitations(
    interaction as unknown as { steps?: Array<Record<string, unknown>> }
  );
  const citationUrlSet = new Set(citations.map((c) => normalizeUrlKey(c.url)));

  const rawText = interaction.output_text ?? '';
  if (!rawText.trim()) {
    throw new Error('Gemini returned an empty research response. Please try again.');
  }

  const rawItems = extractJsonArray(rawText);
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const innovations: Innovation[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title ?? '').trim();
    const rawUrl = sanitizeUrl(String(obj.sourceUrl ?? ''));
    if (!title || !rawUrl) continue;

    const urlKey = normalizeUrlKey(rawUrl);
    const titleKey = normalizeTitleKey(title);
    if (seenUrls.has(urlKey) || seenTitles.has(titleKey)) continue;
    seenUrls.add(urlKey);
    seenTitles.add(titleKey);

    const industryRaw = String(obj.industry ?? '').trim();
    const matchedIndustry =
      params.industries.find((i) => i.toLowerCase() === industryRaw.toLowerCase()) ||
      industryRaw ||
      'Other emerging industries';

    const toStringArray = (val: unknown): string[] =>
      Array.isArray(val)
        ? val.map((entry) => String(entry ?? '').trim()).filter(Boolean).slice(0, 5)
        : [];

    const verifiedCitation =
      citationUrlSet.has(urlKey) ||
      citations.some((c) => {
        try {
          return new URL(c.url).hostname === new URL(rawUrl).hostname;
        } catch {
          return false;
        }
      });

    innovations.push({
      id: crypto.randomUUID(),
      rank: innovations.length + 1,
      title,
      industry: matchedIndustry,
      sourceName: String(obj.sourceName ?? '').trim() || hostnameFromUrl(rawUrl),
      sourceUrl: rawUrl,
      verifiedCitation,
      publishedDate: String(obj.publishedDate ?? today).trim() || today,
      description: String(obj.description ?? '').trim(),
      whatMakesItInnovative: String(obj.whatMakesItInnovative ?? '').trim(),
      realWorldApplications: toStringArray(obj.realWorldApplications),
      potentialImpact: String(obj.potentialImpact ?? '').trim(),
      advantages: toStringArray(obj.advantages),
      limitations: toStringArray(obj.limitations),
    });
  }

  if (innovations.length === 0) {
    throw new Error(
      'No verified innovations with valid source URLs were returned. Try broadening the date range or industries.'
    );
  }

  return {
    innovations: innovations.slice(0, 20),
    citations,
    fetchedAt: new Date().toISOString(),
  };
}

export async function generateNewsletter(params: {
  innovations: Innovation[];
  maxItems: number;
  issueNumber: number;
}): Promise<GeneratedNewsletter> {
  const ai = getClient();
  const safeMax = Math.min(10, Math.max(5, Math.round(params.maxItems || 7)));
  const pool = params.innovations.slice(0, 20);
  if (pool.length === 0) {
    throw new Error('Cannot generate a newsletter without discovered innovations.');
  }

  const targetCount = Math.min(safeMax, pool.length);
  const byId = new Map(pool.map((item) => [item.id, item]));

  const compactPool = pool.map((item) => ({
    id: item.id,
    rank: item.rank,
    title: item.title,
    industry: item.industry,
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    publishedDate: item.publishedDate,
    description: item.description,
    whatMakesItInnovative: item.whatMakesItInnovative,
    realWorldApplications: item.realWorldApplications,
    potentialImpact: item.potentialImpact,
  }));

  const dateLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const prompt = `Create Issue #${params.issueNumber} (${dateLabel}) of the executive technology newsletter "Innovation Radar AI" (tagline: "Discover What's Next.").

Select the best ${targetCount} distinct innovations from the verified discoveries below (use ONLY the provided ids—do NOT invent any facts, statistics, or URLs).
Pick the single strongest breakthrough as "topInnovation", and organize the remaining selected innovations into clean industry-wise "sections".

Tone: Crisp, authoritative, easy-to-understand executive briefing. Clear prose, practical focus, zero hype.

Discovered innovations JSON:
${JSON.stringify(compactPool, null, 2)}`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      input: prompt,
      system_instruction:
        'You are the editor-in-chief of Innovation Radar AI. Write clear, insightful, jargon-free newsletter copy strictly grounded in the provided innovation records.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subject: { type: 'string', description: 'Compelling, concise email subject line.' },
            preheader: { type: 'string', description: 'One-sentence inbox preview snippet.' },
            introduction: { type: 'string', description: '2-3 sentence welcome and issue theme.' },
            topInnovation: {
              type: 'object',
              properties: {
                innovationId: { type: 'string' },
                headlineTakeaway: { type: 'string' },
                explanation: { type: 'string' },
                practicalApplications: { type: 'string' },
                whyItMatters: { type: 'string' },
              },
              required: [
                'innovationId',
                'headlineTakeaway',
                'explanation',
                'practicalApplications',
                'whyItMatters',
              ],
            },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  industry: { type: 'string' },
                  items: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        innovationId: { type: 'string' },
                        summary: { type: 'string' },
                        practicalApplications: { type: 'string' },
                        whyItMatters: { type: 'string' },
                      },
                      required: [
                        'innovationId',
                        'summary',
                        'practicalApplications',
                        'whyItMatters',
                      ],
                    },
                  },
                },
                required: ['industry', 'items'],
              },
            },
            closingMessage: { type: 'string', description: 'Warm 2-sentence editorial sign-off.' },
          },
          required: [
            'subject',
            'preheader',
            'introduction',
            'topInnovation',
            'sections',
            'closingMessage',
          ],
        },
      },
    })
  );

  const jsonStr = interaction.output_text?.trim();
  if (!jsonStr) {
    throw new Error('Gemini returned an empty newsletter draft.');
  }

  const draft = JSON.parse(jsonStr) as {
    subject: string;
    preheader: string;
    introduction: string;
    topInnovation: {
      innovationId: string;
      headlineTakeaway: string;
      explanation: string;
      practicalApplications: string;
      whyItMatters: string;
    };
    sections: Array<{
      industry: string;
      items: Array<{
        innovationId: string;
        summary: string;
        practicalApplications: string;
        whyItMatters: string;
      }>;
    }>;
    closingMessage: string;
  };

  const topSource = byId.get(draft.topInnovation.innovationId) ?? pool[0];
  const selectedIds = new Set<string>([topSource.id]);

  const sections = draft.sections
    .map((sec) => {
      const items = sec.items
        .map((entry) => {
          const source = byId.get(entry.innovationId);
          if (!source || selectedIds.has(source.id)) return null;
          selectedIds.add(source.id);
          return {
            innovationId: source.id,
            title: source.title,
            sourceName: source.sourceName,
            sourceUrl: source.sourceUrl,
            publishedDate: source.publishedDate,
            summary: entry.summary,
            practicalApplications: entry.practicalApplications,
            whyItMatters: entry.whyItMatters,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      if (items.length === 0) return null;
      return {
        industry: sec.industry || items[0].title,
        items,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const baseNewsletter: Omit<GeneratedNewsletter, 'htmlTemplate' | 'plainTextTemplate'> = {
    id: crypto.randomUUID(),
    issueNumber: params.issueNumber,
    subject: draft.subject.trim() || `Innovation Radar AI — Issue #${params.issueNumber}`,
    preheader: draft.preheader.trim() || "Discover What's Next.",
    dateLabel,
    introduction: draft.introduction.trim(),
    topInnovation: {
      innovationId: topSource.id,
      title: topSource.title,
      industry: topSource.industry,
      sourceName: topSource.sourceName,
      sourceUrl: topSource.sourceUrl,
      publishedDate: topSource.publishedDate,
      headlineTakeaway: draft.topInnovation.headlineTakeaway.trim(),
      explanation: draft.topInnovation.explanation.trim(),
      practicalApplications: draft.topInnovation.practicalApplications.trim(),
      whyItMatters: draft.topInnovation.whyItMatters.trim(),
    },
    sections,
    closingMessage: draft.closingMessage.trim(),
    selectedInnovationIds: Array.from(selectedIds),
    selectedCount: selectedIds.size,
    createdAt: new Date().toISOString(),
  };

  return {
    ...baseNewsletter,
    htmlTemplate: renderNewsletterHtml(baseNewsletter, '{{UNSUBSCRIBE_URL}}'),
    plainTextTemplate: renderNewsletterPlainText(baseNewsletter, '{{UNSUBSCRIBE_URL}}'),
  };
}
