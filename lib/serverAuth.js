import crypto from 'crypto';
import { NextResponse } from 'next/server';

/**
 * Server Authentication & Security Guard for GumShop.online
 * Enforces:
 * - Constant-time exact password validation against process.env.ADMIN_PASSWORD
 * - Cryptographically signed HMAC-SHA256 session tokens with revocation & TTL
 * - Bounded sliding-window rate limiting
 */

const RATE_LIMIT_CACHE = new Map();
const SESSION_CACHE = new Set();
const REVOKED_TOKENS = new Set();
const MAX_CACHE_ENTRIES = 2000;
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// Ephemeral fallback avoids predictable hardcoded signing secrets if env var is missing
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret() {
    const envSecret = (process.env.ADMIN_SESSION_SECRET || '').trim();
    return envSecret || EPHEMERAL_SECRET;
}

function getConfiguredAdminPassword() {
    return (process.env.ADMIN_PASSWORD || '').trim();
}

export function isValidAdminPassword(submitted) {
    if (!submitted || typeof submitted !== 'string') return false;
    const expected = getConfiguredAdminPassword();
    if (!expected) return false;
    return timingSafeCompare(submitted.trim(), expected);
}

export function timingSafeCompare(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) {
        crypto.timingSafeEqual(bufA, bufA);
        return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
}

function boundSet(set, value) {
    if (set.size >= MAX_CACHE_ENTRIES) {
        const first = set.values().next().value;
        if (first !== undefined) set.delete(first);
    }
    set.add(value);
}

export function generateAdminSessionToken() {
    const timestamp = Date.now().toString();
    const randomBytes = crypto.randomBytes(16).toString('hex');
    const signature = crypto.createHmac('sha256', getSessionSecret())
        .update(`${timestamp}:${randomBytes}`)
        .digest('hex');

    const token = `gst_${timestamp}_${randomBytes}_${signature}`;
    boundSet(SESSION_CACHE, token);
    return token;
}

export function revokeAdminSessionToken(token) {
    if (!token || typeof token !== 'string') return;
    const str = token.trim();
    SESSION_CACHE.delete(str);
    boundSet(REVOKED_TOKENS, str);
}

export function verifyAdminSessionToken(token) {
    if (!token || typeof token !== 'string') return false;
    const str = token.trim();
    if (!str.startsWith('gst_') || REVOKED_TOKENS.has(str)) return false;

    const parts = str.split('_');
    if (parts.length !== 4) return false;

    const [, timestamp, randomBytes, signature] = parts;
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || !/^\d+$/.test(timestamp)) return false;

    const age = Date.now() - ts;
    if (age < 0 || age >= SESSION_MAX_AGE_MS) {
        SESSION_CACHE.delete(str);
        return false;
    }

    if (SESSION_CACHE.has(str)) return true;

    const expectedSig = crypto.createHmac('sha256', getSessionSecret())
        .update(`${timestamp}:${randomBytes}`)
        .digest('hex');

    if (timingSafeCompare(signature, expectedSig)) {
        boundSet(SESSION_CACHE, str);
        return true;
    }

    return false;
}

export function extractAdminTokenFromRequest(req) {
    const rawCookieHeader = req?.headers?.get?.('cookie') || '';
    const match = rawCookieHeader.match(/gumshop_admin_session=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);

    const authHeader = req?.headers?.get?.('authorization') || '';
    if (authHeader.toLowerCase().startsWith('bearer ')) {
        return authHeader.substring(7).trim();
    }
    return null;
}

export async function validateAdminRequest(req) {
    try {
        let token = null;
        try {
            const nextHeaders = await import('next/headers');
            const cookieStore = await nextHeaders.cookies();
            token = cookieStore.get('gumshop_admin_session')?.value || null;
        } catch {}

        if (!token && req) {
            token = extractAdminTokenFromRequest(req);
        }

        return verifyAdminSessionToken(token);
    } catch {
        return false;
    }
}

export function getTrustedClientIp(req, fallback = 'global') {
    return (
        req?.headers?.get?.('cf-connecting-ip') ||
        req?.headers?.get?.('x-real-ip') ||
        req?.headers?.get?.('x-forwarded-for')?.split(',')?.[0] ||
        fallback
    ).trim();
}

export function checkRateLimit(ip = 'global', maxRequests = 10, windowMs = 60000) {
    const now = Date.now();
    const cleanIp = (ip || 'global').trim();

    if (RATE_LIMIT_CACHE.size >= MAX_CACHE_ENTRIES) {
        for (const [k, v] of RATE_LIMIT_CACHE.entries()) {
            if (now > v.resetAt) RATE_LIMIT_CACHE.delete(k);
        }
        if (RATE_LIMIT_CACHE.size >= MAX_CACHE_ENTRIES) {
            const firstKey = RATE_LIMIT_CACHE.keys().next().value;
            if (firstKey !== undefined) RATE_LIMIT_CACHE.delete(firstKey);
        }
    }

    const record = RATE_LIMIT_CACHE.get(cleanIp);
    if (!record || now > record.resetAt) {
        RATE_LIMIT_CACHE.set(cleanIp, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: maxRequests - 1, resetInSeconds: Math.ceil(windowMs / 1000) };
    }

    if (record.count >= maxRequests) {
        return {
            allowed: false,
            remaining: 0,
            resetInSeconds: Math.ceil((record.resetAt - now) / 1000)
        };
    }

    record.count++;
    return {
        allowed: true,
        remaining: maxRequests - record.count,
        resetInSeconds: Math.ceil((record.resetAt - now) / 1000)
    };
}

/**
 * Route guard for admin API endpoints.
 * Returns null if authenticated, or a 401 NextResponse to return immediately.
 */
export async function requireAdmin(req) {
    const ok = await validateAdminRequest(req);
    if (ok) return null;
    return NextResponse.json(
        { success: false, error: 'Unauthorized. Admin authentication required.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
}

/**
 * Strip merchant secrets and customer PII from store objects returned to unauthenticated callers.
 */
export function stripSensitiveStoreFields(store) {
    if (!store || typeof store !== 'object') return store;
    const {
        gumroadToken,
        gumroad_token,
        orders,
        leads,
        ...rest
    } = store;
    const hasToken = Boolean(gumroadToken || gumroad_token || store.data?.gumroadToken || store.data?.gumroad_token);
    const cleaned = {
        ...rest,
        gumroadConnected: Boolean(store.gumroadConnected || hasToken),
    };
    if (cleaned.data && typeof cleaned.data === 'object') {
        const {
            gumroadToken: _dt,
            gumroad_token: _dt2,
            orders: _do,
            leads: _dl,
            ...restData
        } = cleaned.data;
        cleaned.data = restData;
    }
    return cleaned;
}
