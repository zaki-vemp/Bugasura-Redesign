import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import type { AuthScheme } from './types';

export const SESSION_COOKIE_NAME = 'bb_session';

export interface ServerSession {
  scheme: AuthScheme;
  token: string;
}

const globalForKey = globalThis as unknown as { __bbSessionKey?: Buffer };

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  if (!globalForKey.__bbSessionKey) {
    globalForKey.__bbSessionKey = crypto.randomBytes(32);
  }
  return globalForKey.__bbSessionKey;
}

export function encryptSessionPayload(scheme: AuthScheme, token: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify({ scheme, token });
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv.toString('base64url'), authTag.toString('base64url'), encrypted.toString('base64url')].join('.');
}

export function decryptSessionPayload(raw: string): { scheme: AuthScheme; token: string } | null {
  try {
    const parts = raw.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted) as { scheme?: unknown; token?: unknown };
    if (
      (parsed.scheme === 'Basic' || parsed.scheme === 'Bearer') &&
      typeof parsed.token === 'string' &&
      parsed.token.trim().length > 0
    ) {
      return { scheme: parsed.scheme, token: parsed.token.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function getServerSession(req: NextRequest): ServerSession | null {
  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieVal) return null;
  return decryptSessionPayload(cookieVal);
}

export function isHttpsRequest(req: NextRequest): boolean {
  const proto = req.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return req.url.startsWith('https://');
}

export function setSessionCookie(
  req: NextRequest,
  res: NextResponse,
  scheme: AuthScheme,
  token: string
): void {
  const value = encryptSessionPayload(scheme, token);
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.headers.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: NextRequest, res: NextResponse): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.headers.append('Set-Cookie', parts.join('; '));
}

/**
 * Basic CSRF defense for cookie-authenticated mutations.
 * Requires either matching Origin host or custom X-Requested-With header.
 */
export function verifyMutationOrigin(req: NextRequest): boolean {
  if (req.headers.get('x-requested-with') === 'bugasura-board') {
    return true;
  }
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!origin || !host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

/**
 * Safely parses a single named cookie from an HTTP Cookie header string.
 */
export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

/**
 * Verifies WebSocket upgrade Origin against Host / X-Forwarded-Host to block CSWSH.
 */
export function verifyWsOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
