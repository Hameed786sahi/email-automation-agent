import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  DeliveryRecord,
  GeneratedNewsletter,
  Innovation,
  ResearchDateRange,
  Subscriber,
} from './src/types.ts';
import { ALL_INDUSTRIES } from './src/types.ts';
import { discoverInnovations, generateNewsletter } from './server/gemini.ts';
import { sendViaGmailApi, verifyGoogleAccessToken } from './server/gmail.ts';
import { escapeHtml } from './server/emailTemplate.ts';

const PORT = Number(process.env.PORT || 3000);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UNSUBSCRIBE_SECRET =
  process.env.UNSUBSCRIBE_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory state (resets on server restart — no database used by design)
let subscribers: Subscriber[] = [];
let deliveryHistory: DeliveryRecord[] = [];
let issueCounter = 1;
const sentCampaignRecipients = new Set<string>();

function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function signUnsubscribeToken(email: string): string {
  return crypto
    .createHmac('sha256', UNSUBSCRIBE_SECRET)
    .update(normalizeEmail(email))
    .digest('hex')
    .slice(0, 32);
}

function verifyUnsubscribeToken(email: string, token: string): boolean {
  const expected = signUnsubscribeToken(email);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(token ?? ''), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolveBaseUrl(req: express.Request): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function buildUnsubscribeUrl(baseUrl: string, email: string): string {
  const token = signUnsubscribeToken(email);
  const params = new URLSearchParams({
    email: normalizeEmail(email),
    token,
  });
  return `${baseUrl}/api/unsubscribe?${params.toString()}`;
}

function parseIndustries(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) {
    return [...ALL_INDUSTRIES];
  }
  const allowed = new Set<string>(ALL_INDUSTRIES);
  const cleaned = input
    .map((item) => String(item ?? '').trim())
    .filter((item) => allowed.has(item));
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : [...ALL_INDUSTRIES];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function filterEligibleSubscribers(
  list: Subscriber[],
  newsletterIndustries: string[]
): Subscriber[] {
  const issueSet = new Set(newsletterIndustries.map((i) => i.toLowerCase()));
  return list.filter((sub) => {
    if (!sub.active) return false;
    if (!sub.industries || sub.industries.length === 0) return true;
    return sub.industries.some((ind) => issueSet.has(ind.toLowerCase()));
  });
}

function getNewsletterIndustries(newsletter: GeneratedNewsletter): string[] {
  const set = new Set<string>();
  if (newsletter.topInnovation?.industry) {
    set.add(newsletter.topInnovation.industry);
  }
  for (const sec of newsletter.sections ?? []) {
    if (sec.industry) set.add(sec.industry);
  }
  return Array.from(set);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Basic security headers compatible with AI Studio iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Require verified Google OAuth bearer token on protected API routes
  async function requireGoogleAuth(
    req: express.Request,
    res: express.Response
  ): Promise<{ accessToken: string; email: string; name?: string } | null> {
    const accessToken = extractBearerToken(req);
    if (!accessToken) {
      res.status(401).json({ error: 'Please sign in with Google to continue.' });
      return null;
    }
    try {
      const account = await verifyGoogleAccessToken(accessToken);
      return { accessToken, email: account.email, name: account.name };
    } catch (err) {
      const status = (err as Error & { status?: number }).status || 401;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Google authentication failed.',
      });
      return null;
    }
  }

  // Public health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'in-memory', subscriberCount: subscribers.length });
  });

  // Real unsubscribe endpoint linked from every sent newsletter
  app.get('/api/unsubscribe', (req, res) => {
    const rawEmail = String(req.query.email ?? '').trim();
    const token = String(req.query.token ?? '').trim();
    const safeEmail = escapeHtml(rawEmail);

    if (!rawEmail || !token || !verifyUnsubscribeToken(rawEmail, token)) {
      res
        .status(400)
        .type('html')
        .send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe — Innovation Radar AI</title></head><body style="margin:0;padding:48px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f8fafc;color:#0f172a;"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:32px;text-align:center;"><h1 style="margin:0 0 12px;font-size:20px;color:#0b1f3a;">Invalid unsubscribe link</h1><p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">This link could not be verified or has expired after a server restart.</p></div></body></html>`);
      return;
    }

    const normalized = normalizeEmail(rawEmail);
    const target = subscribers.find((s) => normalizeEmail(s.email) === normalized);
    if (target) {
      target.active = false;
    }

    res
      .status(200)
      .type('html')
      .send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribed — Innovation Radar AI</title></head><body style="margin:0;padding:48px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f8fafc;color:#0f172a;"><div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:32px;text-align:center;"><p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#1e3f6b;font-weight:700;">Innovation Radar AI</p><h1 style="margin:0 0 12px;font-size:22px;color:#0b1f3a;">You have been unsubscribed</h1><p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">${safeEmail} has been marked inactive and will no longer receive Innovation Radar AI newsletters.</p></div></body></html>`);
  });

  // Verify Gmail session & return sender address
  app.get('/api/gmail/me', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    res.json({ email: auth.email, name: auth.name });
  });

  // Subscriber CRUD (in-memory)
  app.get('/api/subscribers', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    res.json({ subscribers });
  });

  app.post('/api/subscribers', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    const name = String(req.body?.name ?? '').trim();
    const email = normalizeEmail(String(req.body?.email ?? ''));
    const active = req.body?.active !== false;
    const industries = parseIndustries(req.body?.industries);

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (subscribers.some((s) => normalizeEmail(s.email) === email)) {
      res.status(409).json({ error: 'A subscriber with this email address already exists.' });
      return;
    }

    const created: Subscriber = {
      id: crypto.randomUUID(),
      name: name || email.split('@')[0],
      email,
      industries,
      active,
      createdAt: new Date().toISOString(),
    };
    subscribers.unshift(created);
    res.status(201).json({ subscriber: created, subscribers });
  });

  app.post('/api/subscribers/bulk', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const defaultIndustries = parseIndustries(req.body?.defaultIndustries);

    const existing = new Set(subscribers.map((s) => normalizeEmail(s.email)));
    let added = 0;
    let duplicates = 0;
    let invalid = 0;

    for (const entry of items) {
      if (!entry || typeof entry !== 'object') {
        invalid++;
        continue;
      }
      const rawEmail = normalizeEmail(String((entry as { email?: unknown }).email ?? ''));
      if (!isValidEmail(rawEmail)) {
        invalid++;
        continue;
      }
      if (existing.has(rawEmail)) {
        duplicates++;
        continue;
      }
      const rawName = String((entry as { name?: unknown }).name ?? '').trim();
      const rawIndustries = (entry as { industries?: unknown }).industries;
      const industries =
        Array.isArray(rawIndustries) && rawIndustries.length > 0
          ? parseIndustries(rawIndustries)
          : defaultIndustries;
      const active = (entry as { active?: unknown }).active !== false;

      subscribers.push({
        id: crypto.randomUUID(),
        name: rawName || rawEmail.split('@')[0],
        email: rawEmail,
        industries,
        active,
        createdAt: new Date().toISOString(),
      });
      existing.add(rawEmail);
      added++;
    }

    res.json({ added, duplicates, invalid, subscribers });
  });

  app.put('/api/subscribers/:id', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    const target = subscribers.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Subscriber not found.' });
      return;
    }
    const nextEmail =
      req.body?.email !== undefined ? normalizeEmail(String(req.body.email)) : target.email;
    if (!isValidEmail(nextEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (
      nextEmail !== normalizeEmail(target.email) &&
      subscribers.some((s) => normalizeEmail(s.email) === nextEmail)
    ) {
      res.status(409).json({ error: 'Another subscriber already uses this email address.' });
      return;
    }

    if (req.body?.name !== undefined) {
      target.name = String(req.body.name).trim() || nextEmail.split('@')[0];
    }
    target.email = nextEmail;
    if (req.body?.industries !== undefined) {
      target.industries = parseIndustries(req.body.industries);
    }
    if (req.body?.active !== undefined) {
      target.active = Boolean(req.body.active);
    }

    res.json({ subscriber: target, subscribers });
  });

  app.delete('/api/subscribers/:id', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    const before = subscribers.length;
    subscribers = subscribers.filter((s) => s.id !== req.params.id);
    if (subscribers.length === before) {
      res.status(404).json({ error: 'Subscriber not found.' });
      return;
    }
    res.json({ subscribers });
  });

  app.get('/api/history', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    res.json({ history: deliveryHistory });
  });

  // Step 1: Discover recent innovations via Gemini + Google Search grounding
  app.post('/api/innovations/discover', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    try {
      const industries = parseIndustries(req.body?.industries);
      const targetCount = Number(req.body?.targetCount || 14);
      const rawRange = String(req.body?.dateRange || '30d');
      const dateRange: ResearchDateRange =
        rawRange === '7d' || rawRange === '14d' || rawRange === '30d' || rawRange === '90d'
          ? rawRange
          : '30d';

      const result = await discoverInnovations({
        industries,
        targetCount,
        dateRange,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to discover innovations.',
      });
    }
  });

  // Step 2: Generate structured newsletter + HTML/plain-text templates
  app.post('/api/newsletter/generate', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;
    try {
      const innovations = Array.isArray(req.body?.innovations)
        ? (req.body.innovations as Innovation[])
        : [];
      const maxItems = Number(req.body?.maxItems || 7);
      const newsletter = await generateNewsletter({
        innovations,
        maxItems,
        issueNumber: issueCounter,
      });
      issueCounter += 1;
      res.json({ newsletter });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate newsletter.',
      });
    }
  });

  // Send single test email via Gmail API
  app.post('/api/gmail/test', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;

    const toEmail = normalizeEmail(String(req.body?.toEmail || auth.email));
    if (!isValidEmail(toEmail)) {
      res.status(400).json({ error: 'Please provide a valid recipient email for the test.' });
      return;
    }

    const senderDisplayName =
      String(req.body?.senderDisplayName || 'Innovation Radar AI').trim() ||
      'Innovation Radar AI';
    const newsletter = req.body?.newsletter as GeneratedNewsletter | undefined;
    const baseUrl = resolveBaseUrl(req);
    const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, toEmail);

    const subject = newsletter
      ? `[TEST] ${newsletter.subject}`
      : `[TEST] Innovation Radar AI — Gmail Connection Verified`;
    const htmlBody = newsletter
      ? newsletter.htmlTemplate.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, unsubscribeUrl)
      : `<!doctype html><html><body style="font-family:Helvetica,Arial,sans-serif;background:#f8fafc;padding:24px;"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;"><div style="background:#0B1F3A;color:#fff;padding:24px 28px;"><h1 style="margin:0;font-size:22px;">Innovation Radar AI</h1><p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Discover What's Next.</p></div><div style="padding:24px 28px;color:#1e293b;font-size:14px;line-height:1.6;"><p style="margin:0 0 12px;">Your Gmail sender connection (<strong>${escapeHtml(auth.email)}</strong>) is working correctly.</p><p style="margin:0;color:#475569;">Generate an issue to preview and send your full HTML newsletter.</p></div></div></body></html>`;
    const textBody = newsletter
      ? newsletter.plainTextTemplate.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, unsubscribeUrl)
      : `Innovation Radar AI — Discover What's Next.\n\nYour Gmail sender connection (${auth.email}) is working correctly.\nGenerate an issue to preview and send your full newsletter.`;

    try {
      const sent = await sendViaGmailApi({
        accessToken: auth.accessToken,
        fromEmail: auth.email,
        fromName: senderDisplayName,
        toEmail,
        subject,
        textBody,
        htmlBody,
        unsubscribeUrl,
      });

      const record: DeliveryRecord = {
        id: crypto.randomUUID(),
        campaignId: newsletter?.id || 'test-dispatch',
        newsletterSubject: subject,
        recipientEmail: toEmail,
        recipientName: 'Test Recipient',
        status: 'sent',
        messageId: sent.messageId,
        isTest: true,
        timestamp: new Date().toISOString(),
      };
      deliveryHistory.unshift(record);
      res.json({ record });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Test email failed.';
      const record: DeliveryRecord = {
        id: crypto.randomUUID(),
        campaignId: newsletter?.id || 'test-dispatch',
        newsletterSubject: subject,
        recipientEmail: toEmail,
        recipientName: 'Test Recipient',
        status: 'failed',
        error: errorMsg,
        isTest: true,
        timestamp: new Date().toISOString(),
      };
      deliveryHistory.unshift(record);
      const status = (err as Error & { status?: number }).status || 500;
      res.status(status).json({ error: errorMsg, record });
    }
  });

  // Streamed individual Gmail sending (NDJSON progress events)
  app.post('/api/newsletter/send-stream', async (req, res) => {
    const auth = await requireGoogleAuth(req, res);
    if (!auth) return;

    const newsletter = req.body?.newsletter as GeneratedNewsletter | undefined;
    if (!newsletter?.id || !newsletter?.htmlTemplate || !newsletter?.plainTextTemplate) {
      res.status(400).json({ error: 'Valid newsletter draft is required before sending.' });
      return;
    }

    const senderDisplayName =
      String(req.body?.senderDisplayName || 'Innovation Radar AI').trim() ||
      'Innovation Radar AI';
    const targetEmailsRaw = Array.isArray(req.body?.retryEmails)
      ? (req.body.retryEmails as string[]).map(normalizeEmail)
      : null;

    const newsletterIndustries = getNewsletterIndustries(newsletter);
    let recipients: Subscriber[];
    if (targetEmailsRaw && targetEmailsRaw.length > 0) {
      const retrySet = new Set(targetEmailsRaw);
      recipients = subscribers.filter((s) => s.active && retrySet.has(normalizeEmail(s.email)));
    } else {
      recipients = filterEligibleSubscribers(subscribers, newsletterIndustries);
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const writeEvent = (payload: Record<string, unknown>) => {
      res.write(`${JSON.stringify(payload)}\n`);
    };

    writeEvent({
      type: 'start',
      total: recipients.length,
      campaignId: newsletter.id,
      senderEmail: auth.email,
    });

    const baseUrl = resolveBaseUrl(req);
    let sentCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    let authHalted = false;

    for (let index = 0; index < recipients.length; index++) {
      const sub = recipients[index];
      const dedupeKey = `${newsletter.id}::${normalizeEmail(sub.email)}`;

      if (!targetEmailsRaw && sentCampaignRecipients.has(dedupeKey)) {
        skippedCount++;
        const record: DeliveryRecord = {
          id: crypto.randomUUID(),
          campaignId: newsletter.id,
          newsletterSubject: newsletter.subject,
          recipientEmail: sub.email,
          recipientName: sub.name,
          status: 'skipped',
          error: 'Already delivered in this campaign (duplicate prevented).',
          timestamp: new Date().toISOString(),
        };
        deliveryHistory.unshift(record);
        writeEvent({
          type: 'progress',
          index: index + 1,
          total: recipients.length,
          record,
          sentCount,
          failedCount,
          skippedCount,
        });
        continue;
      }

      if (authHalted) {
        failedCount++;
        const record: DeliveryRecord = {
          id: crypto.randomUUID(),
          campaignId: newsletter.id,
          newsletterSubject: newsletter.subject,
          recipientEmail: sub.email,
          recipientName: sub.name,
          status: 'failed',
          error: 'Stopped because Gmail authorization expired or hit a hard limit.',
          timestamp: new Date().toISOString(),
        };
        deliveryHistory.unshift(record);
        writeEvent({
          type: 'progress',
          index: index + 1,
          total: recipients.length,
          record,
          sentCount,
          failedCount,
          skippedCount,
        });
        continue;
      }

      const unsubscribeUrl = buildUnsubscribeUrl(baseUrl, sub.email);
      const htmlBody = newsletter.htmlTemplate.replace(/\{\{UNSUBSCRIBE_URL\}\}/g, unsubscribeUrl);
      const textBody = newsletter.plainTextTemplate.replace(
        /\{\{UNSUBSCRIBE_URL\}\}/g,
        unsubscribeUrl
      );

      try {
        const result = await sendViaGmailApi({
          accessToken: auth.accessToken,
          fromEmail: auth.email,
          fromName: senderDisplayName,
          toEmail: sub.email,
          subject: newsletter.subject,
          textBody,
          htmlBody,
          unsubscribeUrl,
        });
        sentCampaignRecipients.add(dedupeKey);
        sentCount++;
        const record: DeliveryRecord = {
          id: crypto.randomUUID(),
          campaignId: newsletter.id,
          newsletterSubject: newsletter.subject,
          recipientEmail: sub.email,
          recipientName: sub.name,
          status: 'sent',
          messageId: result.messageId,
          timestamp: new Date().toISOString(),
        };
        deliveryHistory.unshift(record);
        writeEvent({
          type: 'progress',
          index: index + 1,
          total: recipients.length,
          record,
          sentCount,
          failedCount,
          skippedCount,
        });
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 401 || status === 403) {
          authHalted = true;
        }
        failedCount++;
        const record: DeliveryRecord = {
          id: crypto.randomUUID(),
          campaignId: newsletter.id,
          newsletterSubject: newsletter.subject,
          recipientEmail: sub.email,
          recipientName: sub.name,
          status: 'failed',
          error: err instanceof Error ? err.message : 'Gmail send failed.',
          timestamp: new Date().toISOString(),
        };
        deliveryHistory.unshift(record);
        writeEvent({
          type: 'progress',
          index: index + 1,
          total: recipients.length,
          record,
          sentCount,
          failedCount,
          skippedCount,
          authError: status === 401,
        });
      }

      if (index < recipients.length - 1 && !authHalted) {
        // Gentle spacing to respect Gmail per-second sending limits
        await sleep(450);
      }
    }

    writeEvent({
      type: 'done',
      total: recipients.length,
      sentCount,
      failedCount,
      skippedCount,
      authHalted,
    });
    res.end();
  });

  // Mount Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Innovation Radar AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
