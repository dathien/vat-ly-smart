import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LmsRole } from '../src/types/lms';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'physics-lab-smart-2026';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export const BOOTSTRAP_ADMIN_EMAIL = 'dathien2412@gmail.com';

function getOrCreateServerSecret(): string {
  const envSecret = process.env.SESSION_SECRET;
  if (envSecret && envSecret.length >= 24) return envSecret;
  const dir = path.resolve(process.cwd(), '.pls-data');
  const secretPath = path.join(dir, '.session-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(dir, { recursive: true });
    const created = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, created, { mode: 0o600 });
    return created;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SERVER_SECRET = getOrCreateServerSecret();

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(plain, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  uid: string;
  role: LmsRole;
  isAdmin: boolean;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlHours = 24 * 7): string {
  const full: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlHours * 3600,
  };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', SERVER_SECRET).update(body).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Không thể tải chứng chỉ xác thực Google (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  signInProvider: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Mã xác thực Google/Firebase không hợp lệ.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    firebase?: { sign_in_provider?: string };
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Thuật toán ký token không hợp lệ.');
  }
  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Không tìm thấy khóa công khai phù hợp cho token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const ok = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
  if (!ok) {
    throw new Error('Chữ ký xác thực Google/Firebase không hợp lệ.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID) {
    throw new Error('Token không khớp dự án Firebase của ứng dụng.');
  }
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) {
    throw new Error('Nguồn phát hành token không hợp lệ.');
  }
  if (!payload.sub || !payload.exp || payload.exp <= nowSec) {
    throw new Error('Phiên đăng nhập Firebase đã hết hạn.');
  }

  return {
    uid: payload.sub,
    email: (payload.email || '').toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || payload.email || 'Người dùng Firebase',
    signInProvider: payload.firebase?.sign_in_provider || 'firebase',
  };
}
