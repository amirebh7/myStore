import net from 'node:net';
import tls from 'node:tls';

export interface DeliveryResult {
  sent: boolean;
  configured: boolean;
  provider: string;
  reasonFa?: string;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\0]+/g, ' ').trim();
}

function formatMimeHeaderText(value: string): string {
  const clean = sanitizeHeaderValue(value);
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function chunkBase64(text: string): string {
  const raw = Buffer.from(text, 'utf8').toString('base64');
  return raw.match(/.{1,76}/g)?.join('\r\n') || '';
}

function createSmtpSession(
  socket: net.Socket | tls.TLSSocket,
  timeoutMs = 10000
): {
  readResponse: () => Promise<{ code: number; lines: string }>;
  sendCommand: (cmd: string) => Promise<{ code: number; lines: string }>;
  writeRaw: (payload: string) => Promise<void>;
  swapSocket: (nextSocket: tls.TLSSocket) => void;
  close: () => void;
} {
  let activeSocket = socket;
  let buffer = '';
  let closed = false;
  let pendingResolve: ((res: { code: number; lines: string }) => void) | null = null;
  let pendingReject: ((err: Error) => void) | null = null;

  const tryFlushBuffer = () => {
    if (!pendingResolve) return;
    let pos = 0;
    while (true) {
      const nl = buffer.indexOf('\n', pos);
      if (nl < 0) break;
      const line = buffer.slice(pos, nl).replace(/\r$/, '');
      pos = nl + 1;
      if (/^\d{3} /.test(line)) {
        const consumed = buffer.slice(0, pos).replace(/\r?\n$/, '');
        buffer = buffer.slice(pos);
        const code = Number.parseInt(line.slice(0, 3), 10);
        const resolve = pendingResolve;
        pendingResolve = null;
        pendingReject = null;
        resolve({ code, lines: consumed });
        return;
      }
    }
  };

  const attachListeners = (sock: net.Socket | tls.TLSSocket) => {
    sock.setTimeout(timeoutMs);
    sock.on('data', (chunk: Buffer | string) => {
      buffer += chunk.toString('utf8');
      tryFlushBuffer();
    });
    sock.on('timeout', () => {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      sock.destroy(new Error('SMTP_TIMEOUT'));
      reject?.(new Error('SMTP_TIMEOUT'));
    });
    sock.on('error', (err) => {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject?.(err);
    });
    sock.on('close', () => {
      closed = true;
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject?.(new Error('SMTP_CLOSED'));
    });
  };

  attachListeners(activeSocket);

  const readResponse = () =>
    new Promise<{ code: number; lines: string }>((resolve, reject) => {
      if (closed) {
        reject(new Error('SMTP_CLOSED'));
        return;
      }
      pendingResolve = resolve;
      pendingReject = reject;
      tryFlushBuffer();
    });

  const writeRaw = (payload: string) =>
    new Promise<void>((resolve, reject) => {
      activeSocket.write(payload, 'utf8', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

  const sendCommand = async (cmd: string) => {
    await writeRaw(`${cmd}\r\n`);
    return readResponse();
  };

  const swapSocket = (nextSocket: tls.TLSSocket) => {
    activeSocket.removeAllListeners();
    buffer = '';
    activeSocket = nextSocket;
    attachListeners(activeSocket);
  };

  const close = () => {
    if (!closed) {
      closed = true;
      activeSocket.end();
      activeSocket.destroy();
    }
  };

  return { readResponse, sendCommand, writeRaw, swapSocket, close };
}

async function sendViaSmtp(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<DeliveryResult> {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) {
    return {
      sent: false,
      configured: false,
      provider: 'NONE',
    };
  }

  const port = Number.parseInt(process.env.SMTP_PORT?.trim() || '587', 10) || 587;
  const user = process.env.SMTP_USER?.trim() || '';
  const pass = process.env.SMTP_PASS?.trim() || '';
  const from = sanitizeHeaderValue(
    process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || user
  );

  if (!from || !from.includes('@')) {
    return {
      sent: false,
      configured: false,
      provider: 'SMTP',
      reasonFa: 'آدرس فرستنده ایمیل (SMTP_FROM یا EMAIL_FROM) نامعتبر یا تنظیم‌نشده است.',
    };
  }

  const useImplicitTls =
    process.env.SMTP_SECURE?.trim().toLowerCase() === 'true' || port === 465;

  let session: ReturnType<typeof createSmtpSession> | null = null;
  try {
    const initialSocket = await new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
      let sock: net.Socket | tls.TLSSocket;
      if (useImplicitTls) {
        sock = tls.connect({ host, port, servername: host });
        sock.once('secureConnect', () => resolve(sock));
      } else {
        sock = net.connect({ host, port });
        sock.once('connect', () => resolve(sock));
      }
      sock.setTimeout(10000);
      sock.once('error', reject);
      sock.once('timeout', () => {
        sock.destroy();
        reject(new Error('SMTP_CONNECT_TIMEOUT'));
      });
    });

    session = createSmtpSession(initialSocket);
    const greeting = await session.readResponse();
    if (greeting.code >= 400) {
      throw new Error(`SMTP greeting failed (${greeting.code})`);
    }

    const heloHost = sanitizeHeaderValue(host);
    let ehlo = await session.sendCommand(`EHLO ${heloHost}`);
    if (ehlo.code >= 400) {
      ehlo = await session.sendCommand(`HELO ${heloHost}`);
    }
    if (ehlo.code >= 400) {
      throw new Error(`SMTP EHLO failed (${ehlo.code})`);
    }

    if (!useImplicitTls && /STARTTLS/i.test(ehlo.lines)) {
      const startTls = await session.sendCommand('STARTTLS');
      if (startTls.code !== 220) {
        throw new Error(`SMTP STARTTLS failed (${startTls.code})`);
      }
      initialSocket.removeAllListeners();
      const tlsSocket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const upgraded = tls.connect({ socket: initialSocket, servername: host });
        upgraded.once('secureConnect', () => resolve(upgraded));
        upgraded.once('error', reject);
      });
      session.swapSocket(tlsSocket);
      const tlsEhlo = await session.sendCommand(`EHLO ${heloHost}`);
      if (tlsEhlo.code >= 400) {
        throw new Error(`SMTP post-TLS EHLO failed (${tlsEhlo.code})`);
      }
    }

    if (user && pass) {
      const authStart = await session.sendCommand('AUTH LOGIN');
      if (authStart.code !== 334) {
        throw new Error(`SMTP AUTH failed (${authStart.code})`);
      }
      const userRes = await session.sendCommand(Buffer.from(user, 'utf8').toString('base64'));
      if (userRes.code !== 334) {
        throw new Error(`SMTP AUTH user rejected (${userRes.code})`);
      }
      const passRes = await session.sendCommand(Buffer.from(pass, 'utf8').toString('base64'));
      if (passRes.code !== 235) {
        throw new Error(`SMTP AUTH password rejected (${passRes.code})`);
      }
    }

    const cleanTo = sanitizeHeaderValue(params.to);
    const mailFrom = await session.sendCommand(`MAIL FROM:<${from}>`);
    if (mailFrom.code >= 400) {
      throw new Error(`SMTP MAIL FROM failed (${mailFrom.code})`);
    }
    const rcptTo = await session.sendCommand(`RCPT TO:<${cleanTo}>`);
    if (rcptTo.code >= 400) {
      throw new Error(`SMTP RCPT TO failed (${rcptTo.code})`);
    }
    const dataCmd = await session.sendCommand('DATA');
    if (dataCmd.code !== 354) {
      throw new Error(`SMTP DATA failed (${dataCmd.code})`);
    }

    const mimeMessage = [
      `From: ${formatMimeHeaderText('فولاد و قله')} <${from}>`,
      `To: <${cleanTo}>`,
      `Subject: ${formatMimeHeaderText(params.subject)}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      chunkBase64(params.text),
      '.',
      '',
    ].join('\r\n');

    await session.writeRaw(mimeMessage);
    const dataDone = await session.readResponse();
    if (dataDone.code >= 400) {
      throw new Error(`SMTP message rejected (${dataDone.code})`);
    }

    await session.sendCommand('QUIT').catch(() => undefined);
    return { sent: true, configured: true, provider: 'SMTP' };
  } catch (err) {
    console.error(
      '[auth-delivery] SMTP send error:',
      err instanceof Error ? err.message : err
    );
    return {
      sent: false,
      configured: true,
      provider: 'SMTP',
      reasonFa: 'خطا در برقراری ارتباط با سرور ایمیل (SMTP).',
    };
  } finally {
    session?.close();
  }
}

export function isLiveEmailConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim()
  );
}

export function isLiveSmsConfigured(): boolean {
  const kavenegar = process.env.KAVENEGAR_API_KEY?.trim();
  const smsir = process.env.SMSIR_API_KEY?.trim();
  const smsirTemplate = process.env.SMSIR_TEMPLATE_ID?.trim();
  return Boolean(kavenegar || (smsir && smsirTemplate));
}

export async function sendAuthEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<DeliveryResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const from = sanitizeHeaderValue(
      process.env.EMAIL_FROM?.trim() || process.env.SMTP_FROM?.trim() || ''
    );
    if (!from || !from.includes('@')) {
      return {
        sent: false,
        configured: false,
        provider: 'RESEND',
        reasonFa: 'متغیر EMAIL_FROM برای ارسال ایمیل تنظیم نشده است.',
      };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `فولاد و قله <${from}>`,
          to: [sanitizeHeaderValue(params.to)],
          subject: sanitizeHeaderValue(params.subject),
          text: params.text,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        return { sent: true, configured: true, provider: 'RESEND' };
      }
      console.error('[auth-delivery] Resend HTTP status:', res.status);
      return {
        sent: false,
        configured: true,
        provider: 'RESEND',
        reasonFa: 'ارسال ایمیل از طریق درگاه ایمیل ناموفق بود.',
      };
    } catch (err) {
      console.error(
        '[auth-delivery] Resend fetch error:',
        err instanceof Error ? err.message : err
      );
      return {
        sent: false,
        configured: true,
        provider: 'RESEND',
        reasonFa: 'خطا در اتصال به سرویس ارسال ایمیل.',
      };
    }
  }

  if (process.env.SMTP_HOST?.trim()) {
    return sendViaSmtp(params);
  }

  return {
    sent: false,
    configured: false,
    provider: 'NONE',
    reasonFa:
      'سرویس ارسال ایمیل (RESEND_API_KEY + EMAIL_FROM یا SMTP_HOST / SMTP_USER / SMTP_PASS / SMTP_FROM) در تنظیمات سرور فعال نشده است.',
  };
}

export async function sendAuthSmsOtp(
  phone: string,
  code: string
): Promise<DeliveryResult> {
  const kavenegarKey = process.env.KAVENEGAR_API_KEY?.trim();
  if (kavenegarKey) {
    try {
      const template = process.env.KAVENEGAR_OTP_TEMPLATE?.trim();
      const endpoint = template ? 'verify/lookup.json' : 'sms/send.json';
      const url = `https://api.kavenegar.com/v1/${encodeURIComponent(kavenegarKey)}/${endpoint}`;
      const form = new URLSearchParams(
        template
          ? { receptor: phone, token: code, template }
          : {
              receptor: phone,
              message: `کد تایید ورود به فروشگاه فولاد و قله: ${code}`,
            }
      );

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        return { sent: true, configured: true, provider: 'KAVENEGAR' };
      }
      console.error('[auth-delivery] Kavenegar HTTP status:', res.status);
      return {
        sent: false,
        configured: true,
        provider: 'KAVENEGAR',
        reasonFa: 'ارسال پیامک از طریق درگاه کاوه‌نگار با خطا مواجه شد.',
      };
    } catch (err) {
      console.error(
        '[auth-delivery] Kavenegar request error:',
        err instanceof Error ? err.message : err
      );
      return {
        sent: false,
        configured: true,
        provider: 'KAVENEGAR',
        reasonFa: 'خطا در اتصال به درگاه پیامک.',
      };
    }
  }

  const smsirKey = process.env.SMSIR_API_KEY?.trim();
  const smsirTemplate = Number.parseInt(
    process.env.SMSIR_TEMPLATE_ID?.trim() || '',
    10
  );
  if (smsirKey && Number.isFinite(smsirTemplate) && smsirTemplate > 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch('https://api.sms.ir/v1/send/verify', {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': smsirKey,
        },
        body: JSON.stringify({
          mobile: phone,
          templateId: smsirTemplate,
          parameters: [{ name: 'CODE', value: code }],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        return { sent: true, configured: true, provider: 'SMSIR' };
      }
      console.error('[auth-delivery] SMS.ir HTTP status:', res.status);
      return {
        sent: false,
        configured: true,
        provider: 'SMSIR',
        reasonFa: 'ارسال پیامک از طریق درگاه SMS.ir ناموفق بود.',
      };
    } catch (err) {
      console.error(
        '[auth-delivery] SMS.ir request error:',
        err instanceof Error ? err.message : err
      );
      return {
        sent: false,
        configured: true,
        provider: 'SMSIR',
        reasonFa: 'خطا در اتصال به درگاه SMS.ir.',
      };
    }
  }

  return {
    sent: false,
    configured: false,
    provider: 'NONE',
    reasonFa:
      'درگاه پیامک (KAVENEGAR_API_KEY یا SMSIR_API_KEY + SMSIR_TEMPLATE_ID) در تنظیمات سرور پیکربندی نشده است.',
  };
}
