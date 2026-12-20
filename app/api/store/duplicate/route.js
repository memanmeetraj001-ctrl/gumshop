import { NextResponse } from 'next/server';
import { getStoreByUsername, getProductsByStore, createStore, createProduct, createProductsBatch } from '@/lib/firebaseDb';
import { resolvePresetStore } from '@/lib/storePresets';
import { applyPriceSlash } from '@/lib/importer/priceNormalizer.js';
import { requireAdmin, stripSensitiveStoreFields } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0'
};

/**
 * POST /api/store/duplicate
 * Duplicates an existing store and creates an independent store clone with optional asset copying and price slashing.
 */
export async function POST(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        const sourceStoreSlug = body.sourceStoreSlug || body.sourceStoreId || body.sourceSlug;
        const newStoreName = body.newStoreName || body.name;
        const newStoreSlug = body.newStoreSlug || body.newUsername || body.newSlug;
        const slashPercent = body.slashPercent || 0;
        const copyBranding = body.copyBranding !== false;
        const copyProducts = body.copyProducts !== false;
        const copyBanners = body.copyBanners !== false;
        const copyTheme = body.copyTheme !== false;
        const copyGumroad = body.copyGumroad !== false;

        if (!sourceStoreSlug || !newStoreName) {
            return NextResponse.json({
                success: false,
                error: 'Source store slug and new store name are required.'
            }, { status: 400 });
        }

        const cleanNewSlug = (newStoreSlug || newStoreName).toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-') || `clone-${Date.now()}`;
        const newStoreId = `store_${cleanNewSlug}`;

        // 1. Fetch source store
        let sourceStore = null;
        try {
            sourceStore = await getStoreByUsername(sourceStoreSlug);
        } catch {}

        if (!sourceStore && typeof body.sourceStoreData === 'object') {
            sourceStore = body.sourceStoreData;
        }

        if (!sourceStore) {
            sourceStore = resolvePresetStore(sourceStoreSlug);
        }

        if (!sourceStore) {
            return NextResponse.json({
                success: false,
                error: `Could not find source store "${sourceStoreSlug}".`
            }, { status: 404 });
        }

        // 2. Fetch source products
        let sourceProducts = [];
        if (copyProducts) {
            try {
                sourceProducts = await getProductsByStore(sourceStore.id);
            } catch {}
            if ((!sourceProducts || sourceProducts.length === 0) && Array.isArray(sourceStore.products)) {
                sourceProducts = sourceStore.products;
            }
        }

        // 3. Construct new independent store record
        const duplicatedStore = {
            id: newStoreId,
            userId: newStoreId,
            name: newStoreName.trim(),
            username: cleanNewSlug,
            description: sourceStore.description || `Official store for ${newStoreName.trim()}.`,
            logo: copyBranding ? (sourceStore.logo || '') : '',
            favicon: copyBranding ? (sourceStore.favicon || '') : '',
            banner: copyBanners ? (sourceStore.banner || '') : '',
            banners: copyBanners ? (Array.isArray(sourceStore.banners) ? [...sourceStore.banners] : []) : [],
            theme: copyTheme ? (sourceStore.theme || 'viral_lander') : 'viral_lander',
            themeColor: copyTheme ? (sourceStore.themeColor || '#CE3A87') : '#CE3A87',
            gumroadProductUrl: copyGumroad ? (sourceStore.gumroadProductUrl || '') : '',
            gumroadToken: copyGumroad ? (sourceStore.gumroadToken || '') : '',
            socials: copyBranding ? { ...(sourceStore.socials || {}) } : {},
            status: 'active',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        // 4. Duplicate products with new IDs scoped strictly to newStoreId
        const duplicatedProducts = [];
        const numSlash = parseFloat(slashPercent) || 0;
        if (copyProducts && Array.isArray(sourceProducts)) {
            for (let i = 0; i < sourceProducts.length; i++) {
                const sp = sourceProducts[i];
                if (!sp || !sp.name) continue;

                let finalPrice = typeof sp.price === 'number' ? sp.price : parseFloat(sp.price) || 0;
                let finalCompareAt = typeof sp.compareAtPrice === 'number' ? sp.compareAtPrice : parseFloat(sp.compareAtPrice) || 0;

                if (numSlash > 0) {
                    const slashed = applyPriceSlash(finalPrice, numSlash, finalCompareAt);
                    finalPrice = slashed.price;
                    finalCompareAt = slashed.compareAtPrice;
                }

                const cleanProdSlug = (sp.slug || sp.name || `item-${i}`).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
                const newProdId = `prod_${cleanNewSlug}_${cleanProdSlug || i}`;
                duplicatedProducts.push({
                    ...sp,
                    id: newProdId,
                    storeId: newStoreId,
                    price: finalPrice,
                    compareAtPrice: finalCompareAt,
                    images: Array.isArray(sp.images) ? [...sp.images] : (sp.image ? [sp.image] : []),
                    gumroadProductId: copyGumroad ? (sp.gumroadProductId || '') : '',
                    createdAt: new Date().toISOString()
                });
            }
        }

        duplicatedStore.products = duplicatedProducts;
        duplicatedStore.productsCount = duplicatedProducts.length;

        // 5. Persist to Firestore and serverDb memory cache / Supabase
        try {
            await createStore(duplicatedStore);
            if (duplicatedProducts.length > 0) {
                await createProductsBatch(duplicatedProducts).catch(err => console.warn('createProductsBatch warning:', err?.message));
            }
        } catch (dbErr) {
            console.warn('Firebase duplication error:', dbErr.message);
        }

        try {
            const { serverSaveStore, serverSaveProducts } = await import('@/lib/serverDb');
            await serverSaveStore(duplicatedStore);
            if (duplicatedProducts.length > 0) {
                await serverSaveProducts(newStoreId, duplicatedProducts);
            }
        } catch (cacheErr) {
            console.warn('ServerDb duplication sync error:', cacheErr.message);
        }

        return NextResponse.json({
            success: true,
            newStoreId,
            newStoreSlug: cleanNewSlug,
            store: stripSensitiveStoreFields(duplicatedStore),
            redirectUrl: `/shop/${cleanNewSlug}`
        }, { headers: NO_CACHE_HEADERS });

    } catch (err) {
        console.error('API /api/store/duplicate error:', err);
        return NextResponse.json({
            success: false,
            error: 'Failed to duplicate store.'
        }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}
