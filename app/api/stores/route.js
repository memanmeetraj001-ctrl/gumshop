import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { dbGetAllStores, dbCreateStore, dbDeleteStore } from '@/lib/supabase';
import { clearDbCache, formatDbErrorResponse } from '@/lib/db/client';
import { invalidateHomepageCache } from '@/lib/serverDb';
import { validateAdminRequest, requireAdmin, stripSensitiveStoreFields } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'Expires': '0'
};

const EDGE_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
  'CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
  'Cloudflare-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
  'Vercel-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900'
};

export async function GET(req) {
  try {
    const { searchParams } = new URL(req?.url || 'http://localhost/api/stores');
    const isFresh = searchParams.get('fresh') === 'true';
    const includeArchived = searchParams.get('includeArchived') === 'true';
    const responseHeaders = isFresh ? NO_CACHE_HEADERS : EDGE_CACHE_HEADERS;

    if (isFresh) clearDbCache();
    const isAuth = await validateAdminRequest(req);
    const stores = await dbGetAllStores({ bypassCache: isFresh, includeArchived: isAuth ? includeArchived : false, throwOnError: true });
    const leanStores = (isAuth ? stores : stores.map(stripSensitiveStoreFields)).map(({ products: _p, ...rest }) => rest);
    return NextResponse.json({ success: true, stores: leanStores }, { headers: isAuth ? NO_CACHE_HEADERS : responseHeaders });
  } catch (err) {
    const { status, body } = formatDbErrorResponse(err, { stores: [] });
    return NextResponse.json(body, { status, headers: NO_CACHE_HEADERS });
  }
}

export async function POST(req) {
  try {
    const unauth = await requireAdmin(req);
    if (unauth) return unauth;
    const body = await req.json().catch(() => ({}));
    if (!body || !body.name || !body.slug) {
      return NextResponse.json({ success: false, error: 'Store name and slug are required' }, { status: 400 });
    }
    const store = await dbCreateStore(body);
    return NextResponse.json({ success: true, store });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const unauth = await requireAdmin(req);
    if (unauth) return unauth;
    const { searchParams } = new URL(req.url);
    const storeId = searchParams.get('id') || searchParams.get('slug');
    if (!storeId) {
      return NextResponse.json({ success: false, error: 'Store ID or slug required' }, { status: 400 });
    }
    clearDbCache();
    invalidateHomepageCache();
    const success = await dbDeleteStore(storeId);
    if (!success) {
      return NextResponse.json({ success: false, error: 'Failed to delete store' }, { status: 500, headers: NO_CACHE_HEADERS });
    }
    try { revalidatePath('/'); revalidatePath('/shop'); } catch {}
    return NextResponse.json({ success: true }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
