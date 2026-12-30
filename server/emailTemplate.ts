import type { GeneratedNewsletter, NewsletterSection } from '../src/types.ts';

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(String(rawUrl ?? '').trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function renderNewsletterHtml(
  newsletter: Omit<GeneratedNewsletter, 'htmlTemplate' | 'plainTextTemplate'>,
  unsubscribePlaceholder = '{{UNSUBSCRIBE_URL}}'
): string {
  const safeSubject = escapeHtml(newsletter.subject);
  const safePreheader = escapeHtml(newsletter.preheader);
  const safeDate = escapeHtml(newsletter.dateLabel);
  const safeIntro = escapeHtml(newsletter.introduction);
  const safeClosing = escapeHtml(newsletter.closingMessage);
  const safeTopUrl = sanitizeUrl(newsletter.topInnovation.sourceUrl);
  const safeUnsubscribe =
    unsubscribePlaceholder === '{{UNSUBSCRIBE_URL}}'
      ? '{{UNSUBSCRIBE_URL}}'
      : sanitizeUrl(unsubscribePlaceholder) || '#';

  const topBlock = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;margin:24px 0 32px 0;">
      <tr>
        <td style="padding:24px 28px;">
          <p style="margin:0 0 8px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#1E3F6B;">
            Top Innovation of the Issue &middot; ${escapeHtml(newsletter.topInnovation.industry)}
          </p>
          <h2 style="margin:0 0 10px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:#0B1F3A;">
            ${escapeHtml(newsletter.topInnovation.title)}
          </h2>
          <p style="margin:0 0 14px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;color:#475569;">
            ${escapeHtml(newsletter.topInnovation.sourceName)} &middot; ${escapeHtml(newsletter.topInnovation.publishedDate)}
          </p>
          <p style="margin:0 0 14px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;font-weight:600;color:#0F172A;">
            ${escapeHtml(newsletter.topInnovation.headlineTakeaway)}
          </p>
          <p style="margin:0 0 14px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.65;color:#334155;">
            ${escapeHtml(newsletter.topInnovation.explanation)}
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:12px 0 16px 0;border-top:1px solid #CBD5E1;">
            <tr>
              <td style="padding:12px 0 0 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#334155;">
                <strong style="color:#0B1F3A;">Practical applications:</strong> ${escapeHtml(newsletter.topInnovation.practicalApplications)}
              </td>
            </tr>
            <tr>
              <td style="padding:8px 0 0 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#334155;">
                <strong style="color:#0B1F3A;">Why it matters:</strong> ${escapeHtml(newsletter.topInnovation.whyItMatters)}
              </td>
            </tr>
          </table>
          ${
            safeTopUrl
              ? `<a href="${escapeHtml(safeTopUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;background-color:#0B1F3A;color:#FFFFFF;text-decoration:none;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;border-radius:6px;">Read original source</a>`
              : ''
          }
        </td>
      </tr>
    </table>
  `;

  const renderSection = (section: NewsletterSection) => {
    const itemsHtml = section.items
      .map((item) => {
        const safeUrl = sanitizeUrl(item.sourceUrl);
        return `
          <tr>
            <td style="padding:18px 0;border-bottom:1px solid #E2E8F0;">
              <h4 style="margin:0 0 6px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:17px;line-height:1.35;font-weight:700;color:#0F172A;">
                ${escapeHtml(item.title)}
              </h4>
              <p style="margin:0 0 10px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;color:#64748B;">
                ${escapeHtml(item.sourceName)} &middot; ${escapeHtml(item.publishedDate)}
              </p>
              <p style="margin:0 0 10px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#334155;">
                ${escapeHtml(item.summary)}
              </p>
              <p style="margin:0 0 6px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#334155;">
                <strong style="color:#0B1F3A;">Applications:</strong> ${escapeHtml(item.practicalApplications)}
              </p>
              <p style="margin:0 0 10px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#334155;">
                <strong style="color:#0B1F3A;">Why it matters:</strong> ${escapeHtml(item.whyItMatters)}
              </p>
              ${
                safeUrl
                  ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;color:#1D4ED8;text-decoration:underline;">View source &rarr;</a>`
                  : ''
              }
            </td>
          </tr>
        `;
      })
      .join('');

    return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 8px 0;">
        <tr>
          <td style="padding:0 0 8px 0;border-bottom:2px solid #0B1F3A;">
            <h3 style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#0B1F3A;">
              ${escapeHtml(section.industry)}
            </h3>
          </td>
        </tr>
        ${itemsHtml}
      </table>
    `;
  };

  const sectionsHtml = newsletter.sections.map(renderSection).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;">
          <tr>
            <td style="background-color:#0B1F3A;padding:28px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <p style="margin:0 0 4px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#93C5FD;">
                      Issue ${newsletter.issueNumber} &middot; ${safeDate}
                    </p>
                    <h1 style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;line-height:1.2;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em;">
                      Innovation Radar AI
                    </h1>
                    <p style="margin:6px 0 0 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;color:#CBD5E1;">
                      Discover What's Next.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 8px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#1E293B;">
                ${safeIntro}
              </p>
              ${topBlock}
              ${sectionsHtml}
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0 0 0;background-color:#F8FAFC;border-radius:8px;border:1px solid #E2E8F0;">
                <tr>
                  <td style="padding:20px 24px;">
                    <p style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;line-height:1.65;color:#334155;">
                      ${safeClosing}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:20px 32px;text-align:center;">
              <p style="margin:0 0 8px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;color:#64748B;">
                Innovation Radar AI &middot; Discover What's Next.
              </p>
              <p style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:12px;color:#64748B;">
                Don't want future briefings?
                <a href="${safeUnsubscribe}" target="_blank" rel="noopener noreferrer" style="color:#0B1F3A;font-weight:600;text-decoration:underline;">Unsubscribe</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderNewsletterPlainText(
  newsletter: Omit<GeneratedNewsletter, 'htmlTemplate' | 'plainTextTemplate'>,
  unsubscribePlaceholder = '{{UNSUBSCRIBE_URL}}'
): string {
  const lines: string[] = [];
  lines.push('INNOVATION RADAR AI');
  lines.push("Discover What's Next.");
  lines.push(`Issue ${newsletter.issueNumber} | ${newsletter.dateLabel}`);
  lines.push('='.repeat(56));
  lines.push('');
  lines.push(newsletter.introduction);
  lines.push('');
  lines.push(`TOP INNOVATION OF THE ISSUE (${newsletter.topInnovation.industry})`);
  lines.push('-'.repeat(56));
  lines.push(newsletter.topInnovation.title);
  lines.push(
    `Source: ${newsletter.topInnovation.sourceName} (${newsletter.topInnovation.publishedDate})`
  );
  lines.push('');
  lines.push(newsletter.topInnovation.headlineTakeaway);
  lines.push('');
  lines.push(newsletter.topInnovation.explanation);
  lines.push('');
  lines.push(`Practical applications: ${newsletter.topInnovation.practicalApplications}`);
  lines.push(`Why it matters: ${newsletter.topInnovation.whyItMatters}`);
  if (newsletter.topInnovation.sourceUrl) {
    lines.push(`Read more: ${newsletter.topInnovation.sourceUrl}`);
  }
  lines.push('');

  for (const section of newsletter.sections) {
    lines.push('');
    lines.push(section.industry.toUpperCase());
    lines.push('-'.repeat(56));
    for (const item of section.items) {
      lines.push(`* ${item.title}`);
      lines.push(`  ${item.sourceName} | ${item.publishedDate}`);
      lines.push(`  ${item.summary}`);
      lines.push(`  Applications: ${item.practicalApplications}`);
      lines.push(`  Why it matters: ${item.whyItMatters}`);
      if (item.sourceUrl) {
        lines.push(`  Source: ${item.sourceUrl}`);
      }
      lines.push('');
    }
  }

  lines.push('='.repeat(56));
  lines.push(newsletter.closingMessage);
  lines.push('');
  lines.push("Innovation Radar AI — Discover What's Next.");
  lines.push(`Unsubscribe: ${unsubscribePlaceholder}`);

  return lines.join('\n');
}
