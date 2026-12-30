export interface VerifiedGoogleAccount {
  email: string;
  name?: string;
}

export async function verifyGoogleAccessToken(
  accessToken: string
): Promise<VerifiedGoogleAccount> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = new Error('Google sign-in expired or unauthorized. Please sign in again.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  const data = (await res.json()) as { email?: string; name?: string };
  if (!data.email) {
    const err = new Error('Could not verify your Gmail address from Google.');
    (err as Error & { status?: number }).status = 401;
    throw err;
  }
  return { email: data.email, name: data.name };
}

function stripHeaderControls(value: string): string {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeWord(text: string): string {
  const clean = stripHeaderControls(text);
  const b64 = Buffer.from(clean, 'utf8').toString('base64');
  return `=?UTF-8?B?${b64}?=`;
}

function wrapBase64(text: string): string {
  const b64 = Buffer.from(text, 'utf8').toString('base64');
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? b64;
}

export function buildRawMimeMessage(params: {
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  unsubscribeUrl?: string;
}): string {
  const boundary = `ir_boundary_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const safeFromName = stripHeaderControls(params.fromName || 'Innovation Radar AI').replace(/"/g, '');
  const safeFromEmail = stripHeaderControls(params.fromEmail);
  const safeToEmail = stripHeaderControls(params.toEmail);
  const safeUnsubscribe = params.unsubscribeUrl
    ? stripHeaderControls(params.unsubscribeUrl)
    : '';

  const headers = [
    `From: "${safeFromName}" <${safeFromEmail}>`,
    `To: ${safeToEmail}`,
    `Subject: ${encodeMimeWord(params.subject)}`,
    'MIME-Version: 1.0',
    ...(safeUnsubscribe ? [`List-Unsubscribe: <${safeUnsubscribe}>`] : []),
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(params.textBody),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(params.htmlBody),
    '',
    `--${boundary}--`,
  ];

  const mime = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
  return Buffer.from(mime, 'utf8').toString('base64url');
}

export async function sendViaGmailApi(params: {
  accessToken: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  unsubscribeUrl?: string;
}): Promise<{ messageId: string }> {
  const raw = buildRawMimeMessage(params);

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= 2; attempt++) {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

    if (res.ok) {
      const json = (await res.json()) as { id?: string };
      if (!json.id) {
        throw new Error('Gmail accepted the request but did not return a message ID.');
      }
      return { messageId: json.id };
    }

    let detail = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string; status?: string } };
      if (errBody?.error?.message) {
        detail = `${errBody.error.message} (HTTP ${res.status})`;
      }
    } catch {
      // Ignore parse failure
    }

    if (res.status === 401) {
      const authErr = new Error('Gmail authorization expired. Please reconnect your Gmail account.');
      (authErr as Error & { status?: number }).status = 401;
      throw authErr;
    }

    if (res.status === 403) {
      const permErr = new Error(
        `Gmail permission or daily limit error: ${detail}`
      );
      (permErr as Error & { status?: number }).status = 403;
      throw permErr;
    }

    lastError = new Error(detail);
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
      continue;
    }
    break;
  }

  throw lastError ?? new Error('Failed to send email through Gmail API.');
}
