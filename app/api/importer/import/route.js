import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/serverAuth';
import { createStore, createProduct, createProductsBatch, recordImportHistory, getStore, getStoreByUsername } from '@/lib/firebaseDb';
import { serverSaveStore, serverSaveProducts } from '@/lib/serverDb';
import { normalizeProductPrice, applyPriceSlash, upgradeShopifyImageUrl } from '@/lib/importer/priceNormalizer.js';
import { generateContextualBundles } from '@/lib/importer/productEnhancer.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';
import { submitToIndexNow } from '@/app/api/indexnow/route.js';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0'
};

/**
 * POST /api/importer/import
 * Executes import of selected products, banners, and categories into a target store.
 * Supports:
 * - Direct creation of a new independent store OR merging into existing store
 * - Hardened price normalization (preventing cents or locale formatting bugs)
 * - 1-Click root homepage designation
 * - Price slashing by any percentage with preserved strike-through compare prices
 */
export async function POST(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        const { 
            destinationStore, 
            destinationMode = 'new', // 'new' | 'append'
            setAsHomepage = false,
            isCents = false,
            slashPercent = 0,
            autoConvertCurrency = true,
            selectedProducts = [], 
            selectedBanners = [], 
            selectedCategories = [] 
        } = body;

        if (!destinationStore || (!destinationStore.name && !destinationStore.id && !destinationStore.slug)) {
            return NextResponse.json({ 
                success: false, 
                error: 'Destination store configuration is required.' 
            }, { status: 400 });
        }

        const rawSlug = destinationStore.slug || destinationStore.username || destinationStore.name || 'store';
        const cleanSlug = rawSlug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-') || `store-${Date.now()}`;
        const storeId = destinationStore.id || `store_${cleanSlug}`;

        // 1. Prepare sanitized store record
        const rawHero = destinationStore.heroBanner || (selectedBanners && selectedBanners[0]) || '';
        const cleanHeroBanner = upgradeShopifyImageUrl(typeof rawHero === 'string' ? rawHero : (rawHero?.image || rawHero?.url || ''));
        const cleanBanners = (selectedBanners || []).map(b => 
            upgradeShopifyImageUrl(typeof b === 'string' ? b : (b?.image || b?.url || ''))
        ).filter(Boolean);
        const cleanCategories = (selectedCategories || []).map(c => 
            typeof c === 'string' ? c : (c?.name || c?.title || c?.slug || c?.category || '')
        ).filter(Boolean);
        const cleanStoreName = (destinationStore.name || cleanSlug).trim();
        const rawStoreDesc = (destinationStore.description || '').trim();
        const cleanStoreDesc = rawStoreDesc.length > cleanStoreName.length + 6
            ? rawStoreDesc
            : `Official ${cleanStoreName} storefront — curated viral gear, fast tracked worldwide delivery, and 30-day buyer guarantee.`;
        const cleanLogoUrl = upgradeShopifyImageUrl(destinationStore.logo || selectedProducts[0]?.image || '');
        const cleanGumroadUrl = (destinationStore.gumroadProductUrl || destinationStore.gumroadUrl || '').trim();

        let existingStore = null;
        if (destinationMode === 'append') {
            try {
                existingStore = (await getStore(storeId)) || (await getStoreByUsername(cleanSlug));
            } catch {}
        }

        const storeRecord = existingStore ? {
            ...existingStore,
            singleProductStore: destinationStore.singleProductStore !== undefined 
                ? Boolean(destinationStore.singleProductStore) 
                : Boolean(existingStore.singleProductStore || selectedProducts.length === 1),
            categories: Array.from(new Set([...(existingStore.categories || []), ...cleanCategories])),
            banners: Array.from(new Set([...(existingStore.banners || []), ...cleanBanners])),
            gumroadProductUrl: existingStore.gumroadProductUrl || cleanGumroadUrl || '',
            productsCount: (existingStore.productsCount ?? (Array.isArray(existingStore.products) ? existingStore.products.length : 0)) + selectedProducts.length,
            updatedAt: new Date().toISOString()
        } : {
            id: storeId,
            userId: storeId,
            name: cleanStoreName,
            username: cleanSlug,
            description: cleanStoreDesc,
            logo: cleanLogoUrl,
            avatar: cleanLogoUrl,
            bioProfile: {
                displayName: cleanStoreName,
                handle: cleanSlug,
                avatar: cleanLogoUrl,
                tagline: cleanStoreDesc,
                themeColor: destinationStore.themeColor || '#CE3A87',
                verified: true
            },
            singleProductStore: Boolean(destinationStore.singleProductStore || selectedProducts.length === 1),
            favicon: destinationStore.favicon || '',
            banner: cleanHeroBanner,
            banners: cleanBanners,
            categories: cleanCategories,
            theme: destinationStore.theme || 'viral_lander',
            themeColor: destinationStore.themeColor || '#CE3A87',
            status: 'active',
            gumroadProductUrl: cleanGumroadUrl,
            sourceUrl: destinationStore.sourceUrl || '',
            productsCount: selectedProducts.length,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        // 2. Prepare and sanitize products scoped strictly to this storeId
        const savedProducts = selectedProducts.map((p, idx) => {
            const cleanProdSlug = (p.slug || p.name || `item-${idx}`).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
            const prodId = p.id && p.id.startsWith(`prod_${cleanSlug}_`) 
                ? p.id 
                : `prod_${cleanSlug}_${cleanProdSlug || idx}`;
            const normOpts = {
                isCents,
                autoConvert: autoConvertCurrency,
                currency: p.currency || 'USD',
                alreadyNormalized: p.currency === 'USD'
            };
            const rawPrice = normalizeProductPrice(p.price, normOpts);
            const rawCompareAt = p.compareAtPrice 
                ? normalizeProductPrice(p.compareAtPrice, normOpts) 
                : (rawPrice > 0 ? Math.round(rawPrice * 1.35 * 100) / 100 : 0);

            const numSlash = (p._preCalculated || p.isPricePreCalculated) ? 0 : (parseFloat(slashPercent) || 0);
            const { price, compareAtPrice: finalCompareAt } = numSlash > 0
                ? applyPriceSlash(rawPrice, numSlash, rawCompareAt)
                : { price: rawPrice, compareAtPrice: rawCompareAt };

            // Ensure volume bundle tiers always match the final calculated retail price
            const existingBundles = Array.isArray(p.customBundles) ? p.customBundles : [];
            const hasMismatchedPrice = existingBundles.length > 0 &&
                Math.abs((parseFloat(existingBundles[0]?.totalPrice) || 0) - price) > 0.05;

            const customBundles = (existingBundles.length === 0 || hasMismatchedPrice || existingBundles[0]?.subtitle?.includes('rider'))
                ? generateContextualBundles(p.name || 'Featured Product', price, 'exact')
                : existingBundles;

            // Keep authentic reviews only; normalize polymorphic review shapes
            const rawRevList = Array.isArray(p.reviews) && p.reviews.length > 0
                ? p.reviews
                : (Array.isArray(p.rating) && p.rating.length > 0 ? p.rating : []);

            const normalizedReviews = rawRevList.map(r => {
                if (typeof r === 'string') {
                    return { comment: r, review: r, text: r, author: 'Verified Buyer', name: 'Verified Buyer', rating: 5, date: 'Recent', badge: 'Verified Purchase' };
                }
                const body = r.comment || r.review || r.text || r.content || '';
                const author = r.author || r.name || r.userName || r.user?.name || 'Verified Buyer';
                return {
                    ...r,
                    author,
                    name: author,
                    user: r.user || { name: author },
                    comment: body,
                    review: body,
                    text: body,
                    rating: Number(r.rating || r.stars || 5),
                    date: r.date || (r.createdAt ? new Date(r.createdAt).toLocaleDateString() : 'Recent'),
                    badge: r.badge || 'Verified Purchase'
                };
            });

            // Ensure variant prices scale relative to cheapest base variant and keep compareAtPrice proportional
            const rawVariants = Array.isArray(p.variants) ? p.variants : [];
            const positiveVarPrices = rawVariants.map(v => parseFloat(v.price) || 0).filter(v => v > 0);
            const allVariantsShareSamePrice = rawVariants.length > 0 &&
                rawVariants.every(v => Math.abs((parseFloat(v.price) || 0) - (parseFloat(rawVariants[0].price) || 0)) < 0.01);

            const minVarPrice = positiveVarPrices.length > 0 ? Math.min(...positiveVarPrices) : 0;
            const anchorVarPrice = minVarPrice > 0 ? minVarPrice : rawPrice;
            const effectiveRatio = (anchorVarPrice > 0 && price > 0) ? (price / anchorVarPrice) : 1;

            const unsortedVariants = rawVariants.map(v => {
                const matchedImage = v.image ? upgradeShopifyImageUrl(v.image) : '';
                if (allVariantsShareSamePrice) {
                    return {
                        ...v,
                        price: price,
                        priceDelta: 0,
                        compareAtPrice: finalCompareAt,
                        effectivePrice: price,
                        image: matchedImage
                    };
                }
                const vRawPrice = parseFloat(v.price || 0);
                const vEffPrice = (effectiveRatio !== 1 && vRawPrice > 0)
                    ? Math.round(vRawPrice * effectiveRatio * 100) / 100
                    : vRawPrice;
                const vDelta = Math.max(0, Math.round((vEffPrice - price) * 100) / 100);
                const vRawCompare = parseFloat(v.compareAtPrice || 0);
                const vScaledCompare = vRawCompare > 0
                    ? Math.round(vRawCompare * effectiveRatio * 100) / 100
                    : Math.round(vEffPrice * 1.35 * 100) / 100;
                return {
                    ...v,
                    price: vEffPrice || price,
                    priceDelta: vDelta,
                    compareAtPrice: vScaledCompare,
                    effectivePrice: vEffPrice || price,
                    image: matchedImage
                };
            });
            const processedVariants = [
                ...unsortedVariants.filter(v => (v.priceDelta || 0) === 0),
                ...unsortedVariants.filter(v => (v.priceDelta || 0) > 0)
            ];

            const processedSizes = (Array.isArray(p.sizes) && p.sizes.length > 0)
                ? p.sizes.map(s => {
                    const matchedVar = processedVariants.find(pv => pv.name === s.name || pv.name.includes(s.name));
                    return {
                        ...s,
                        priceDelta: matchedVar ? matchedVar.priceDelta : (allVariantsShareSamePrice ? 0 : (parseFloat(s.priceDelta) || 0)),
                        effectivePrice: matchedVar ? matchedVar.price : (allVariantsShareSamePrice ? price : (price + (parseFloat(s.priceDelta) || 0))),
                        image: s.image || matchedVar?.image || ''
                    };
                })
                : (processedVariants.length > 0
                    ? processedVariants.map(v => ({
                        id: v.id,
                        name: v.name,
                        sku: v.sku,
                        priceDelta: v.priceDelta,
                        effectivePrice: v.price,
                        image: v.image || ''
                    }))
                    : []);

            const seoCopy = getSeoCopyForProduct({
                ...p,
                id: prodId,
                storeId,
                storeSlug: cleanSlug,
                storeName: storeRecord.name,
                price,
                compareAtPrice: finalCompareAt,
                sizes: processedSizes,
                variants: processedVariants
            });
            const existingBullets = Array.isArray(p.bulletPoints) && p.bulletPoints.length > 0
                ? p.bulletPoints
                : (Array.isArray(p.bullets) && p.bullets.length > 0 ? p.bullets : seoCopy.bulletPoints);

            return {
                id: prodId,
                storeId,
                name: p.name || 'Featured Product',
                slug: (p.slug || p.name || 'product').toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
                description: (p.description && p.description.trim().length >= 40) ? p.description : seoCopy.description,
                bodyHtml: p.bodyHtml || '',
                bullets: existingBullets,
                bulletPoints: existingBullets,
                kicker: p.kicker || '',
                subtitle: p.subtitle || '',
                customBundles,
                sizes: processedSizes,
                variants: processedVariants,
                options: Array.isArray(p.options) ? p.options : [],
                optionImages: p.optionImages || Object.fromEntries(processedVariants.filter(v => v.image).map(v => [v.name, v.image])),
                faqs: Array.isArray(p.faqs) ? p.faqs : [],
                badges: Array.isArray(p.badges) ? p.badges : [],
                reviews: normalizedReviews,
                rating: normalizedReviews,
                specs: Array.isArray(p.specs) ? p.specs : [],
                isEnhanced: Boolean(p.isEnhanced),
                price,
                compareAtPrice: finalCompareAt,
                currency: autoConvertCurrency ? 'USD' : (p.currency || 'USD'),
                category: p.category || 'Featured',
                image: p.image || processedVariants[0]?.image || '',
                images: Array.from(new Set([
                    ...(Array.isArray(p.images) ? p.images : []),
                    p.image,
                    ...processedVariants.map(v => v.image)
                ].filter(Boolean).map(u => upgradeShopifyImageUrl(u)))).slice(0, 50),
                tags: Array.isArray(p.tags) ? p.tags : [],
                sku: p.sku || '',
                inStock: p.inStock !== false,
                status: 'active',
                isInstantBuyGumroad: true,
                gumroadProductId: p.gumroadProductId || '',
                createdAt: new Date().toISOString()
            };
        });

        storeRecord.products = savedProducts;

        // 3. Atomically persist to Supabase & memory cache
        try {
            await serverSaveStore(storeRecord);
            if (savedProducts.length > 0) {
                await serverSaveProducts(storeId, savedProducts);
            }
            await createStore(storeRecord);
            if (savedProducts.length > 0) {
                await createProductsBatch(savedProducts).catch(err => console.warn('createProductsBatch warning:', err?.message));
            }
            await recordImportHistory({
                sourceUrl: destinationStore.sourceUrl || '',
                destinationStoreName: destinationStore.name ? destinationStore.name.trim() : cleanSlug,
                destinationStoreSlug: cleanSlug,
                productsDetected: selectedProducts.length,
                productsImported: savedProducts.length,
                bannersImported: selectedBanners.length,
                status: 'COMPLETED'
            }).catch(() => {});
        } catch (dbErr) {
            console.warn('Persist warning:', dbErr.message);
        }

        // Auto-push newly imported storefront and products to Bing / ChatGPT Search via IndexNow
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const indexNowUrls = [
            `${baseUrl}/shop`,
            `${baseUrl}/shop/${encodeURIComponent(cleanSlug)}`,
            `${baseUrl}/creator/${encodeURIComponent(cleanSlug)}`,
            ...savedProducts.slice(0, 500).map(sp => `${baseUrl}/product/${encodeURIComponent(sp.id)}`)
        ];
        submitToIndexNow(indexNowUrls).catch(() => {});

        const res = NextResponse.json({
            success: true,
            storeId,
            slug: cleanSlug,
            store: storeRecord,
            productsCount: savedProducts.length,
            redirectUrl: `/shop/${cleanSlug}`
        }, { headers: NO_CACHE_HEADERS });

        // Set Homepage cookie if requested
        if (setAsHomepage) {
            res.cookies.set('gumshop_homepage_store', cleanSlug, {
                path: '/',
                maxAge: 31536000,
                sameSite: 'lax'
            });
        }

        return res;

    } catch (err) {
        console.error('API /api/importer/import error:', err);
        return NextResponse.json({ 
            success: false, 
            error: err?.message || 'Failed to create store from imported data.' 
        }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}
