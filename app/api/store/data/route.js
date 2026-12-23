import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { clearDbCache, normalizeStoreSlug, formatDbErrorResponse } from '@/lib/db/index';
import { getFastStoreProducts } from '@/lib/db/products.js';
import { invalidateHomepageCache } from '@/lib/serverDb';
import { 
    serverGetStore, 
    serverGetAllStores, 
    serverSaveStore, 
    serverDeleteStore, 
    serverGetProducts, 
    serverSaveProducts,
    serverDeleteProduct,
    serverWipeAllData,
    isSupabaseConfigured 
} from '@/lib/serverDb';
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
        const { searchParams } = new URL(req.url);
        const slug = searchParams.get('slug') || searchParams.get('username') || searchParams.get('id');
        const isFresh = searchParams.get('fresh') === 'true';
        const isSlim = searchParams.get('slim') === 'true';
        const includeArchived = searchParams.get('includeArchived') === 'true';
        const isAuth = await validateAdminRequest(req);
        const responseHeaders = (isFresh || isAuth) ? NO_CACHE_HEADERS : EDGE_CACHE_HEADERS;

        if (!slug) {
            if (isFresh) clearDbCache();
            const allStores = await serverGetAllStores({ bypassCache: isFresh, includeArchived: isAuth ? includeArchived : false, throwOnError: true });
            const safeStores = isAuth ? allStores : allStores.map(stripSensitiveStoreFields);
            return NextResponse.json({
                success: true,
                isSupabase: isSupabaseConfigured(),
                stores: safeStores
            }, { headers: responseHeaders });
        }

        if (isFresh) clearDbCache();
        const [store, dbProds] = await Promise.all([
            serverGetStore(slug),
            isSlim
                ? getFastStoreProducts(slug, { bypassCache: isFresh })
                : serverGetProducts(slug, { bypassCache: isFresh, throwOnError: true })
        ]);
        let products = dbProds.length > 0
            ? dbProds
            : (Array.isArray(store?.products) ? store.products : []);

        // De-duplicate products: return lean store without duplicate products array inside store object
        const rawLeanStore = store ? { ...store, products: [] } : null;
        const leanStore = (rawLeanStore && !isAuth) ? stripSensitiveStoreFields(rawLeanStore) : rawLeanStore;

        return NextResponse.json({
            success: true,
            isSupabase: isSupabaseConfigured(),
            store: leanStore,
            products
        }, { headers: responseHeaders });
    } catch (e) {
        const { status, body } = formatDbErrorResponse(e, { isSupabase: isSupabaseConfigured(), stores: [] });
        return NextResponse.json(body, { status, headers: NO_CACHE_HEADERS });
    }
}

export async function POST(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        const { store, products } = body;

        if (!store) {
            return NextResponse.json({ success: false, error: 'Store object is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }

        const cleanSlug = (store.username || store.slug || store.id || '').toLowerCase().trim().replace(/^store_/, '');
        const storeId = store.id || `store_${cleanSlug}`;

        const storeProducts = Array.isArray(products) 
            ? products 
            : (Array.isArray(store.products) ? store.products : null);

        await serverSaveStore({ ...store, id: storeId, username: cleanSlug });

        if (storeProducts) {
            await serverSaveProducts(storeId, storeProducts);
        }

        try {
            revalidatePath(`/creator/${cleanSlug}`);
            revalidatePath(`/shop/${cleanSlug}`);
            revalidatePath('/creator/[username]', 'page');
            revalidatePath('/shop/[username]', 'page');
            revalidatePath('/', 'page');
        } catch (revalErr) {
            console.warn('[StoreData] Edge revalidation notice:', revalErr.message);
        }

        return NextResponse.json({
            success: true,
            isSupabase: isSupabaseConfigured(),
            storeId,
            slug: cleanSlug
        }, { headers: NO_CACHE_HEADERS });
    } catch (e) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function DELETE(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const { searchParams } = new URL(req.url);
        const wipeAll = searchParams.get('wipeAll') === 'true' || searchParams.get('all') === 'true';
        if (wipeAll) {
            await serverWipeAllData();
            return NextResponse.json({
                success: true,
                isSupabase: isSupabaseConfigured(),
                wiped: true
            }, { headers: NO_CACHE_HEADERS });
        }

        const productId = searchParams.get('productId');
        if (productId) {
            const deleted = await serverDeleteProduct(productId);
            if (!deleted) {
                return NextResponse.json({ success: false, error: 'Failed to delete product' }, { status: 500, headers: NO_CACHE_HEADERS });
            }
            try {
                revalidatePath('/');
                revalidatePath('/shop');
                revalidatePath(`/product/${productId}`);
            } catch {}
            return NextResponse.json({
                success: true,
                isSupabase: isSupabaseConfigured(),
                deletedProduct: productId
            }, { headers: NO_CACHE_HEADERS });
        }

        const id = searchParams.get('id');
        const slug = searchParams.get('slug') || searchParams.get('username');
        if (!id && !slug) {
            return NextResponse.json({ success: false, error: 'Store id or slug is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }

        const deleted = await serverDeleteStore(id, slug);
        if (!deleted) {
            return NextResponse.json({ success: false, error: 'Store deletion failed or was blocked by database permissions' }, { status: 500, headers: NO_CACHE_HEADERS });
        }

        const cleanSlug = normalizeStoreSlug(slug || id);
        try {
            const cookieStore = await cookies();
            const hpSlug = normalizeStoreSlug(cookieStore.get('gumshop_homepage_store')?.value || '');
            if (hpSlug && hpSlug === cleanSlug) {
                cookieStore.delete('gumshop_homepage_store');
            }
            const rawList = cookieStore.get('gumshop_homepage_stores')?.value;
            if (rawList) {
                const parsed = JSON.parse(rawList);
                if (Array.isArray(parsed)) {
                    const filtered = parsed.filter(s => normalizeStoreSlug(s) !== cleanSlug);
                    cookieStore.set('gumshop_homepage_stores', JSON.stringify(filtered), { path: '/' });
                }
            }
        } catch {}

        try {
            revalidatePath('/');
            revalidatePath('/shop');
            if (cleanSlug) {
                revalidatePath(`/shop/${cleanSlug}`);
                revalidatePath(`/creator/${cleanSlug}`);
                revalidatePath(`/${cleanSlug}`);
            }
        } catch {}

        return NextResponse.json({
            success: true,
            deletedSlug: cleanSlug,
            isSupabase: isSupabaseConfigured()
        }, { headers: NO_CACHE_HEADERS });
    } catch (e) {
        return NextResponse.json({ success: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}
