import { NextResponse } from 'next/server';
import { getCouponsByStore, getCouponByCode, createCoupon, deleteCoupon, incrementCouponUsage } from '@/lib/db/coupons';
import { requireAdmin } from '@/lib/serverAuth';
import { clearDbCache } from '@/lib/db/client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0'
};

export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const storeId = searchParams.get('storeId') || searchParams.get('store') || searchParams.get('slug') || '';
        const code = searchParams.get('code') || '';
        clearDbCache();
        if (code) {
            const coupon = await getCouponByCode(code, storeId);
            return NextResponse.json({ success: Boolean(coupon), coupon: coupon || null }, { headers: NO_CACHE_HEADERS });
        }
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const coupons = await getCouponsByStore(storeId);
        return NextResponse.json({ success: true, coupons }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function POST(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        if (!body || !body.code || !(body.storeId || body.store_id)) {
            return NextResponse.json({ success: false, error: 'code and storeId are required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }
        const coupon = await createCoupon(body);
        return NextResponse.json({ success: true, coupon }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function PATCH(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        if (!body?.code) {
            return NextResponse.json({ success: false, error: 'code is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }
        const ok = await incrementCouponUsage(body.code, body.storeId || body.store_id || '');
        return NextResponse.json({ success: ok }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function DELETE(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const { searchParams } = new URL(req.url);
        const code = searchParams.get('code') || '';
        const storeId = searchParams.get('storeId') || searchParams.get('store') || '';
        if (!code) {
            return NextResponse.json({ success: false, error: 'Coupon code is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }
        const ok = await deleteCoupon(code, storeId);
        if (!ok) {
            return NextResponse.json({ success: false, error: 'Failed to delete coupon' }, { status: 500, headers: NO_CACHE_HEADERS });
        }
        return NextResponse.json({ success: true, deletedCode: code }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}
