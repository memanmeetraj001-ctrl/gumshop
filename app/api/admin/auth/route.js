import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
    generateAdminSessionToken,
    verifyAdminSessionToken,
    revokeAdminSessionToken,
    extractAdminTokenFromRequest,
    getTrustedClientIp,
    checkRateLimit,
    isValidAdminPassword
} from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

const COOKIE_NAME = 'gumshop_admin_session';

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0'
};

export async function POST(req) {
    try {
        const clientIp = getTrustedClientIp(req, 'global_auth');
        const rateLimit = checkRateLimit(`auth_${clientIp}`, 8, 60000);
        if (!rateLimit.allowed) {
            return NextResponse.json({
                success: false,
                authenticated: false,
                error: `Too many login attempts. Please wait ${rateLimit.resetInSeconds} seconds before trying again.`
            }, {
                status: 429,
                headers: {
                    ...NO_CACHE_HEADERS,
                    'Retry-After': String(rateLimit.resetInSeconds)
                }
            });
        }

        const body = await req.json().catch(() => ({}));
        const { password, action } = body;

        if (action === 'logout') {
            try {
                const cookieStore = await cookies();
                const cookieTok = cookieStore.get(COOKIE_NAME)?.value;
                if (cookieTok) revokeAdminSessionToken(cookieTok);
                cookieStore.delete(COOKIE_NAME);
                cookieStore.delete('gumshop_admin_authenticated');
            } catch {}
            const headerTok = extractAdminTokenFromRequest(req);
            if (headerTok) revokeAdminSessionToken(headerTok);

            const res = NextResponse.json({ success: true, message: 'Logged out successfully' }, { headers: NO_CACHE_HEADERS });
            res.cookies.delete(COOKIE_NAME);
            res.cookies.delete('gumshop_admin_authenticated');
            return res;
        }

        const submittedRaw = (password || '').toString().trim();
        const isValid = isValidAdminPassword(submittedRaw);

        if (isValid) {
            const sessionToken = generateAdminSessionToken();

            // Never echo raw session token into client JS when httpOnly cookie carries it
            const res = NextResponse.json({
                success: true,
                authenticated: true,
                message: 'Super Admin authenticated successfully'
            }, { headers: NO_CACHE_HEADERS });

            const proto = req?.headers?.get?.('x-forwarded-proto') || '';
            const isHttps = proto === 'https' || req?.url?.startsWith('https://');

            res.cookies.set(COOKIE_NAME, sessionToken, {
                httpOnly: true,
                secure: isHttps,
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 30
            });

            res.cookies.set('gumshop_admin_authenticated', 'true', {
                httpOnly: false,
                secure: isHttps,
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 30
            });

            return res;
        }

        return NextResponse.json({
            success: false,
            authenticated: false,
            error: 'Invalid master admin password. Access denied.'
        }, { status: 401, headers: NO_CACHE_HEADERS });

    } catch (error) {
        console.error('Admin auth error:', error);
        return NextResponse.json({ error: 'Authentication failed' }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function GET(req) {
    try {
        let sessionCookie = null;
        try {
            const cookieStore = await cookies();
            sessionCookie = cookieStore.get(COOKIE_NAME)?.value || null;
        } catch {}

        const tokenToCheck = sessionCookie || extractAdminTokenFromRequest(req);
        const isAuthenticated = verifyAdminSessionToken(tokenToCheck);

        return NextResponse.json({
            authenticated: Boolean(isAuthenticated)
        }, { status: 200, headers: NO_CACHE_HEADERS });
    } catch {
        return NextResponse.json({ authenticated: false }, { status: 200, headers: NO_CACHE_HEADERS });
    }
}
