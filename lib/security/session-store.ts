import crypto from 'crypto';
import type { RoleCode } from './rbac-roles.ts';

export interface RuntimeSessionRecord {
  sessionTokenId: string;
  uid: string;
  email: string;
  phone: string | null;
  fullNameFa: string;
  roles: string[];
  allowedWarehouseIds: number[];
  expiresAt: string;
}

export interface StoredCredentialUser {
  uid: string;
  email: string;
  phone: string | null;
  fullNameFa: string;
  passwordHash: string;
  roles: string[];
  allowedWarehouseIds: number[];
  createdAt: string;
}

declare global {
  var _previewSessionsMap: Map<string, RuntimeSessionRecord> | undefined;
  var _previewUsersByKey: Map<string, StoredCredentialUser> | undefined;
  var _claimedAdminPasscodeHash: string | undefined;
}

function getSessionMap(): Map<string, RuntimeSessionRecord> {
  if (!global._previewSessionsMap) {
    global._previewSessionsMap = new Map();
  }
  return global._previewSessionsMap;
}

function getUserMap(): Map<string, StoredCredentialUser> {
  if (!global._previewUsersByKey) {
    global._previewUsersByKey = new Map();
  }
  return global._previewUsersByKey;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function savePreviewUser(user: StoredCredentialUser): void {
  const map = getUserMap();
  map.set(user.email.toLowerCase(), user);
  if (user.phone) {
    map.set(user.phone, user);
  }
}

export function findPreviewUser(identifier: string): StoredCredentialUser | null {
  const map = getUserMap();
  return map.get(identifier.toLowerCase()) || map.get(identifier) || null;
}

export function savePreviewSession(session: RuntimeSessionRecord): void {
  getSessionMap().set(session.sessionTokenId, session);
}

export function getPreviewSession(sessionTokenId: string): RuntimeSessionRecord | null {
  const rec = getSessionMap().get(sessionTokenId);
  if (!rec) return null;
  if (new Date(rec.expiresAt).getTime() <= Date.now()) {
    getSessionMap().delete(sessionTokenId);
    return null;
  }
  return rec;
}

export function revokePreviewSession(sessionTokenId: string): void {
  getSessionMap().delete(sessionTokenId);
}

const ADMIN_ROLE_SET = new Set<string>([
  'SUPER_ADMIN',
  'CONTENT_MANAGER',
  'PRICING_MANAGER',
  'WAREHOUSE_MANAGER',
  'FINANCE_SPECIALIST',
  'B2B_MANAGER',
  'SUPPORT_RMA_SPECIALIST',
  'SEO_MARKETING_SPECIALIST',
]);

export function hasAdminOrStaffRole(roles: string[] | undefined | null): boolean {
  if (!Array.isArray(roles)) return false;
  return roles.some((r) => ADMIN_ROLE_SET.has(r as RoleCode));
}

export function isAdminConfigured(): boolean {
  return Boolean(
    (process.env.ADMIN_ACCESS_PASSCODE &&
      process.env.ADMIN_ACCESS_PASSCODE.trim().length >= 6) ||
      global._claimedAdminPasscodeHash
  );
}

export function claimFirstRunAdminPasscode(passcode: string): boolean {
  if (isAdminConfigured()) {
    return false;
  }
  global._claimedAdminPasscodeHash = hashPasswordScrypt(passcode);
  return true;
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPasscode = process.env.ADMIN_ACCESS_PASSCODE?.trim();
  if (envPasscode && envPasscode.length >= 6) {
    const a = Buffer.from(passcode, 'utf8');
    const b = Buffer.from(envPasscode, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (global._claimedAdminPasscodeHash) {
    return verifyPasswordScrypt(passcode, global._claimedAdminPasscodeHash);
  }
  return false;
}
