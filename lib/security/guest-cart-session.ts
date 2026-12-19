import crypto from 'crypto';
import { NextRequest } from 'next/server';
import {
  isHttpsRequest,
  signBffSessionToken,
  verifyBffSessionCookieValue,
} from './rbac-and-storage.ts';

const GUEST_CART_COOKIE = 'fg_guest_cart';
const GUEST_CART_MAX_AGE = 60 * 60 * 24 * 30;

export function resolveGuestCartSession(
  req: NextRequest,
  requestedSessionKey: unknown,
  allowPreviewSelection: boolean
): { sessionKey: string; setCookieHeader?: string } {
  const requested = String(requestedSessionKey || 'GUEST-CART-1404-001');
  if (allowPreviewSelection && process.env.NODE_ENV !== 'production') {
    return { sessionKey: requested };
  }

  const cookieValue = req.cookies.get(GUEST_CART_COOKIE)?.value;
  const verified = verifyBffSessionCookieValue(cookieValue, 'guest_cart');
  if (verified && /^GUEST-CART-[a-f0-9-]{36}$/.test(verified)) {
    return { sessionKey: verified };
  }

  const sessionKey = `GUEST-CART-${crypto.randomUUID()}`;
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  return {
    sessionKey,
    setCookieHeader: `${GUEST_CART_COOKIE}=${signBffSessionToken(sessionKey, 'guest_cart')}; Path=/; Max-Age=${GUEST_CART_MAX_AGE}; HttpOnly; SameSite=Lax${secure}`,
  };
}
