import { NextResponse } from 'next/server';
import { z } from 'zod';

const MAX_JSON_BODY_BYTES = 256 * 1024;

type JsonRequestResult<T> =
  | { success: true; data: T }
  | { success: false; response: NextResponse };

/** Read, size-limit, decode, and validate a JSON request in one consistent place. */
export async function readJsonRequest<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema
): Promise<JsonRequestResult<z.output<TSchema>>> {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return {
      success: false,
      response: NextResponse.json(
        { ok: false, error: 'حجم اطلاعات ارسالی بیش از حد مجاز است.' },
        { status: 413 }
      ),
    };
  }

  let rawBody: string;
  try {
    const reader = request.body?.getReader();
    if (!reader) {
      rawBody = '';
    } else {
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > MAX_JSON_BODY_BYTES) {
          await reader.cancel();
          return {
            success: false,
            response: NextResponse.json(
              { ok: false, error: 'حجم اطلاعات ارسالی بیش از حد مجاز است.' },
              { status: 413 }
            ),
          };
        }
        chunks.push(value);
      }
      const bodyBytes = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bodyBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      rawBody = new TextDecoder('utf-8', { fatal: true }).decode(bodyBytes);
    }
  } catch {
    return {
      success: false,
      response: NextResponse.json(
        { ok: false, error: 'خواندن اطلاعات درخواست ممکن نشد یا کدگذاری JSON نامعتبر است.' },
        { status: 400 }
      ),
    };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return {
      success: false,
      response: NextResponse.json(
        { ok: false, error: 'ساختار JSON درخواست نامعتبر است.' },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return {
      success: false,
      response: NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || 'اطلاعات ارسالی معتبر نیست.',
          issues: parsed.error.issues.map(({ path, code, message }) => ({ path, code, message })),
        },
        { status: 400 }
      ),
    };
  }

  return { success: true, data: parsed.data };
}

const numericInput = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
  z.number().finite()
);

export const positiveIntegerInput = numericInput.pipe(z.number().int().positive().safe());
export const nonNegativeIntegerInput = numericInput.pipe(z.number().int().nonnegative().safe());
export const nonNegativeAmountInput = numericInput.pipe(z.number().nonnegative().safe());
