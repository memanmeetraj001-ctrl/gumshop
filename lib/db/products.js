/**
 * lib/db/products.js
 * 
 * Authoritative Supabase Product Data Layer.
 * Direct PostgreSQL persistence with ZERO browser localStorage caching.
 * Authoritative price source of truth.
 */

import { postgrest } from './client.js';
import { getD1Binding } from './d1.js';
import { normalizeStoreSlug, formatStoreId } from './stores.js';
import { normalizeProductOptions } from '../productOptions.js';

// Category hierarchy from theluckylk.com
export const CATEGORY_ORDER = [
    'Rifle Gel Blasters',
    'SMG & PDW Gel Blasters',
    'Pistol Gel Blasters',
    'Sniper Gel Blasters',
    'Dart Blasters',
    'Water Guns',
    'Toy Gun Accessories',
    'Sights, Lasers & Lights',
    'Tracers & Muzzle Accessories',
    'Magazines, Batteries & Parts',
    'Gel Balls & Loading Gear',
    'Targets & Protective Gear',
    '3D-Printed Gear'
];

function sanitizeProductImages(rawImages, primaryImage = '') {
    const list = Array.isArray(rawImages)
        ? rawImages.flat(Infinity)
        : (typeof rawImages === 'string' ? [rawImages] : []);
    const urls = [];
    for (const candidate of [primaryImage, ...list]) {
        if (typeof candidate === 'string' && candidate.trim() && !urls.includes(candidate.trim())) {
            urls.push(candidate.trim());
        }
    }
    return urls;
}

export function normalizeProduct(row) {
    if (!row) return null;
    const d = row.data || {};

    const price = parseFloat(row.price !== undefined && row.price !== null ? row.price : (d.price || 52.99));
    const compareAtPrice = parseFloat(d.compareAtPrice || (price > 0 ? Math.round(price * 1.35 * 100) / 100 : 0));
    const images = sanitizeProductImages(d.images, d.image);
    const image = images[0] || '';

    // Standardized volume bundles (1-pack, 2-pack, 3-pack)
    const customBundles = (Array.isArray(d.customBundles) && d.customBundles.length > 0) ? d.customBundles : [
        { qty: 1, totalPrice: price, pricePerUnit: price, label: `1 ${row.name || d.name || 'Item'}`, badge: null },
        { qty: 2, totalPrice: Math.round(price * 1.4082075 * 100) / 100, pricePerUnit: Math.round((price * 1.4082075 / 2) * 100) / 100, label: `2 ${row.name || d.name || 'Item'}s`, badge: "Two-Pack ⭐" },
        { qty: 3, totalPrice: Math.round(price * 1.81623 * 100) / 100, pricePerUnit: Math.round((price * 1.81623 / 3) * 100) / 100, label: `3 ${row.name || d.name || 'Item'}s`, badge: "Best Value 🔥" }
    ];

    const rawReviews = Array.isArray(d.reviews) && d.reviews.length > 0
        ? d.reviews
        : (Array.isArray(d.rating) && d.rating.length > 0 ? d.rating : []);

    const normalizedReviews = rawReviews.map((rev, idx) => {
        if (typeof rev === 'string') {
            return {
                id: `rev_${idx}`,
                comment: rev,
                review: rev,
                text: rev,
                author: 'Verified Buyer',
                name: 'Verified Buyer',
                rating: 5,
                badge: 'Verified Buyer',
                date: 'Recent'
            };
        }
        if (typeof rev === 'object' && rev !== null) {
            return {
                id: rev.id || `rev_${idx}`,
                comment: rev.comment || rev.review || rev.text || '',
                review: rev.review || rev.comment || rev.text || '',
                text: rev.text || rev.comment || rev.review || '',
                author: rev.author || rev.name || 'Verified Buyer',
                name: rev.name || rev.author || 'Verified Buyer',
                rating: typeof rev.rating === 'number' ? rev.rating : 5,
                badge: rev.badge || 'Verified Buyer',
                date: rev.date || 'Recent'
            };
        }
        return rev;
    }).filter(Boolean);

    const storeSlug = normalizeStoreSlug(row.store_id || d.storeId || d.store_id);

    return {
        ...d,
        id: row.id,
        store_id: formatStoreId(storeSlug),
        storeId: formatStoreId(storeSlug),
        storeSlug,
        title: row.name || d.title || d.name || 'Product',
        name: row.name || d.name || d.title || 'Product',
        slug: d.slug || (row.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: d.description || '',
        price,
        compareAtPrice,
        customBundles,
        image,
        images,
        reviews: normalizedReviews,
        rating: normalizedReviews,
        cost_of_goods: parseFloat(d.cost_of_goods || 0),
        inventory_quantity: d.inventory_quantity !== undefined ? parseInt(d.inventory_quantity) : 100,
        is_active: d.is_active !== false,
        category: d.category || 'General',
        gumroad_url: d.gumroad_url || '',
        createdAt: row.created_at
    };
}

// In-memory cache for recent products by store (TTL 5m) to eliminate redundant Supabase fetches & CPU serialization overhead
const _recentProductsCache = new Map();
const PRODUCTS_CACHE_TTL = 5 * 60 * 1000;
let _allProductsCache = null;
let _fastCardCache = null;
const _fastStoreCache = new Map();
let _fastDiscoveryCache = null;

export function invalidateProductsCache(storeSlug) {
    _allProductsCache = null;
    _fastCardCache = null;
    _fastDiscoveryCache = null;
    if (!storeSlug) {
        _recentProductsCache.clear();
        _fastStoreCache.clear();
        return;
    }
    const clean = normalizeStoreSlug(storeSlug);
    _recentProductsCache.delete(clean);
    _recentProductsCache.delete(formatStoreId(clean));
    _fastStoreCache.delete(clean);
    _fastStoreCache.delete(formatStoreId(clean));
}

export async function getProductsByStore(storeIdOrSlug, options = {}) {
    if (!storeIdOrSlug) return [];
    const { bypassCache = false, throwOnError = false } = options || {};
    const cleanSlug = normalizeStoreSlug(storeIdOrSlug);
    const withPrefix = formatStoreId(cleanSlug);

    const now = Date.now();
    if (!bypassCache) {
        const cached = _recentProductsCache.get(cleanSlug) || _recentProductsCache.get(withPrefix);
        if (cached && (now - cached.timestamp < PRODUCTS_CACHE_TTL) && Array.isArray(cached.data) && cached.data.length > 0) {
            return cached.data;
        }
    }

    const fetchOpts = bypassCache ? { bypassCache: true, cache: 'no-store' } : {};
    const res = await postgrest(`products?or=(store_id.eq.${encodeURIComponent(cleanSlug)},store_id.eq.${encodeURIComponent(withPrefix)})&select=*&order=created_at.desc`, fetchOpts);
    if (throwOnError && res.error) {
        const err = new Error(res.error);
        err.status = res.status || 503;
        throw err;
    }

    const seen = new Set();
    const result = [];
    if (res.data && Array.isArray(res.data)) {
        for (const row of res.data) {
            const prod = normalizeProduct(row);
            if (!prod) continue;
            const idKey = prod.id || (prod.name ? prod.name.trim().toLowerCase() : Math.random().toString());
            if (!seen.has(idKey)) {
                seen.add(idKey);
                result.push(prod);
            }
        }
    }

    // Safety net: Resolve renamed store by slug -> canonical id, or reconcile embedded store products
    if (result.length === 0) {
        try {
            const { getStoreBySlug } = await import('./stores.js');
            const storeRow = await getStoreBySlug(cleanSlug);
            if (storeRow) {
                if (storeRow.id && storeRow.id !== withPrefix && storeRow.id !== cleanSlug) {
                    const byIdRes = await postgrest(`products?store_id=eq.${encodeURIComponent(storeRow.id)}&select=*&order=created_at.desc`, fetchOpts);
                    if (Array.isArray(byIdRes.data)) {
                        for (const row of byIdRes.data) {
                            const prod = normalizeProduct(row);
                            if (!prod) continue;
                            const idKey = prod.id || (prod.name ? prod.name.trim().toLowerCase() : Math.random().toString());
                            if (!seen.has(idKey)) {
                                seen.add(idKey);
                                result.push({ ...prod, storeSlug: storeRow.username || cleanSlug });
                            }
                        }
                    }
                }
                const storeProds = result.length === 0 && Array.isArray(storeRow.products) ? storeRow.products : [];
                for (const sp of storeProds) {
                    const nameKey = (sp.name || sp.title || sp.slug || '').trim().toLowerCase();
                    if (!seen.has(nameKey)) {
                        seen.add(nameKey);
                        const price = parseFloat(sp.price || 52.99);
                        result.push({
                            ...sp,
                            id: sp.id || `prod_${cleanSlug}_${nameKey}`,
                            store_id: withPrefix,
                            storeId: withPrefix,
                            storeSlug: cleanSlug,
                            title: sp.name || sp.title || 'Product',
                            name: sp.name || sp.title || 'Product',
                            price
                        });
                    }
                }
            }
        } catch {}
    }

    // Rearrange products by authentic category hierarchy with top flagship blasters at the top
    result.sort((a, b) => {
        const aTop = Boolean(a.is_featured && (parseFloat(a.price) || 0) >= 80);
        const bTop = Boolean(b.is_featured && (parseFloat(b.price) || 0) >= 80);
        if (aTop && !bTop) return -1;
        if (!aTop && bTop) return 1;

        const aCatIdx = CATEGORY_ORDER.indexOf(a.category);
        const bCatIdx = CATEGORY_ORDER.indexOf(b.category);
        const aRank = aCatIdx !== -1 ? aCatIdx : 999;
        const bRank = bCatIdx !== -1 ? bCatIdx : 999;
        if (aRank !== bRank) return aRank - bRank;

        return (parseFloat(b.price) || 0) - (parseFloat(a.price) || 0);
    });

    if (result.length > 0) {
        _recentProductsCache.set(cleanSlug, { timestamp: now, data: result });
        _recentProductsCache.set(withPrefix, { timestamp: now, data: result });
    }

    return result;
}

export async function getAllProductsWithStores(options = {}) {
    const { throwOnError = false, bypassCache = false } = options || {};
    const now = Date.now();
    if (!bypassCache && _allProductsCache && (now - _allProductsCache.timestamp < PRODUCTS_CACHE_TTL)) {
        return _allProductsCache.data;
    }
    const fetchOpts = bypassCache ? { bypassCache: true, cache: 'no-store' } : {};
    const [prodRes, storeRes] = await Promise.all([
        postgrest('products?select=*&order=created_at.desc&limit=2000', fetchOpts),
        postgrest('stores?id=not.like.system*&select=id,name,username,created_at,data&order=created_at.desc&limit=200', fetchOpts)
    ]);
    if (throwOnError && (prodRes.error || storeRes.error)) {
        const dbErr = prodRes.error ? prodRes : storeRes;
        const err = new Error(dbErr.error);
        err.status = dbErr.status || 503;
        throw err;
    }

    const storeMap = {};
    if (storeRes.data && Array.isArray(storeRes.data)) {
        for (const s of storeRes.data) {
            const sData = s.data || {};
            if ((sData.status || 'active').toLowerCase() === 'archived') continue;
            const slug = normalizeStoreSlug(s.username || s.id);
            const name = s.name || sData.name || slug;
            const avatar = sData.bioProfile?.avatar || sData.logo || sData.logo_url || sData.avatar || '';
            const description = sData.description || sData.bio || sData.bioProfile?.bio || '';
            const themeColor = sData.theme?.primary || sData.themeColor || '#CE3A87';
            storeMap[slug] = { name, slug, avatar, description, themeColor };
            storeMap[`store_${slug}`] = storeMap[slug];
            if (s.id) {
                storeMap[s.id] = storeMap[slug];
                storeMap[normalizeStoreSlug(s.id)] = storeMap[slug];
            }
        }
    }

    const seen = new Set();
    const result = [];

    if (prodRes.data && Array.isArray(prodRes.data)) {
        for (const row of prodRes.data) {
            const prod = normalizeProduct(row);
            if (!prod) continue;
            // Exclude test products & test stores from public marketplace view
            const isTest = prod.id?.includes('test') || prod.id?.startsWith('prod_a_') || prod.id?.startsWith('prod_b_') || 
                           prod.id?.startsWith('prod_live_') || prod.id?.startsWith('prod_ch1_') ||
                           prod.storeSlug?.includes('test') || prod.storeId?.includes('test');
            if (isTest) continue;

            // Orphan check: Never render products if their parent store does not exist in active stores
            const sInfo = storeMap[prod.storeSlug] || storeMap[prod.storeId];
            if (!sInfo) continue;

            // Deduplicate per store so duplicate database rows never display duplicate cards
            const storeKey = prod.storeSlug || prod.storeId || 'default';
            const nameKey = (prod.name || prod.title || prod.slug || '').trim().toLowerCase();
            const compositeKey = `${storeKey}:::${nameKey}`;
            if (seen.has(compositeKey)) continue;
            seen.add(compositeKey);

            result.push({
                ...prod,
                storeSlug: sInfo.slug || prod.storeSlug,
                storeName: sInfo.name || prod.storeSlug,
                storeAvatar: sInfo.avatar || '',
                storeDescription: sInfo.description || '',
                storeTheme: sInfo.themeColor || '#CE3A87'
            });
        }
    }

    // Safety net: Reconcile any products present in active store records that were missing in products table
    if (storeRes.data && Array.isArray(storeRes.data)) {
        for (const s of storeRes.data) {
            const sData = s.data || {};
            if ((sData.status || 'active').toLowerCase() === 'archived') continue;
            const slug = normalizeStoreSlug(s.username || s.id);
            if (slug.includes('test')) continue;
            const prods = Array.isArray(sData.products) ? sData.products : [];
            for (const p of prods) {
                const storeKey = slug;
                const nameKey = (p.name || p.title || p.slug || '').trim().toLowerCase();
                const compositeKey = `${storeKey}:::${nameKey}`;
                if (seen.has(compositeKey)) continue;
                seen.add(compositeKey);
                const sInfo = storeMap[slug] || {};
                const price = parseFloat(p.price || 52.99);
                result.push({
                    ...p,
                    id: p.id || `prod_${slug}_${nameKey}`,
                    store_id: formatStoreId(slug),
                    storeId: formatStoreId(slug),
                    storeSlug: slug,
                    title: p.name || p.title || 'Product',
                    name: p.name || p.title || 'Product',
                    price,
                    storeName: sInfo.name || slug,
                    storeAvatar: sInfo.avatar || '',
                    storeDescription: sInfo.description || '',
                    storeTheme: sInfo.themeColor || '#CE3A87'
                });
            }
        }
    }

    result.sort((a, b) => {
        const aTop = Boolean(a.is_featured && (parseFloat(a.price) || 0) >= 80);
        const bTop = Boolean(b.is_featured && (parseFloat(b.price) || 0) >= 80);
        if (aTop && !bTop) return -1;
        if (!aTop && bTop) return 1;

        const aCatIdx = CATEGORY_ORDER.indexOf(a.category);
        const bCatIdx = CATEGORY_ORDER.indexOf(b.category);
        const aRank = aCatIdx !== -1 ? aCatIdx : 999;
        const bRank = bCatIdx !== -1 ? bCatIdx : 999;
        if (aRank !== bRank) return aRank - bRank;

        return (parseFloat(b.price) || 0) - (parseFloat(a.price) || 0);
    });

    // Cache populated catalog in isolate memory (cleared on mutations)
    if (result.length > 0) {
        _allProductsCache = { timestamp: Date.now(), data: result };
    }

    return result;
}

/** Minimal column projection for /sitemap.xml (avoids fetching full product JSON blobs). */
export async function getSitemapProductEntries() {
    const res = await postgrest('products?select=id,store_id,created_at&order=created_at.desc&limit=2000');
    if (!res.data || !Array.isArray(res.data)) return [];
    return res.data
        .filter(r => {
            const id = String(r.id || '');
            return id && !id.startsWith('_') && !id.includes('test');
        })
        .map(r => ({ id: r.id, createdAt: r.created_at }));
}

export async function getProductById(productId, options = {}) {
    if (!productId) return null;
    const { bypassCache = false } = options || {};
    const fetchOpts = bypassCache ? { bypassCache: true, cache: 'no-store' } : {};

    let row = null;
    try {
        const res = await postgrest(`products?id=eq.${encodeURIComponent(productId)}&select=*&limit=1`, fetchOpts);
        if (res.data && res.data.length > 0) {
            row = res.data[0];
        }
    } catch (e) {
        console.warn('getProductById lookup notice:', e?.message || e);
    }

    const isHollow = !row || !row.name || row.name === 'Product' || (!row.data?.image && (!row.data?.images || row.data?.images.length === 0));

    if (!isHollow) {
        const prod = normalizeProduct(row);
        // Ensure store details (name, slug, avatar, theme) are attached
        if (!prod.storeName || prod.storeName === 'GumShop' || prod.store_id === 'store_default') {
            try {
                const { getStoreBySlug } = await import('./stores.js');
                const store = await getStoreBySlug(prod.storeSlug);
                if (store) {
                    prod.storeName = store.name || prod.storeName;
                    prod.storeAvatar = store.avatar || store.logo || '';
                    prod.storeTheme = store.themeColor || '#CE3A87';
                }
            } catch {}
        }
        return prod;
    }

    // Self-healing fallback: Parse store slug directly from productId
    // e.g. "prod_rubber-couch-toys-official-store_1_zqv5" -> "rubber-couch-toys-official-store"
    let targetStoreSlug = '';
    const match = productId.match(/^prod_([a-zA-Z0-9-]+?)(?:_\d+.*)?$/);
    if (match && match[1]) {
        targetStoreSlug = match[1];
    }

    if (targetStoreSlug) {
        try {
            const { getStoreBySlug } = await import('./stores.js');
            const store = await getStoreBySlug(targetStoreSlug);
            if (store && Array.isArray(store.products)) {
                const matched = store.products.find(p => p.id === productId || p.slug === productId || (p.name && p.name.toLowerCase().replace(/[^a-z0-9-]+/g, '-') === productId));
                if (matched && matched.name && matched.name !== 'Product') {
                    const price = parseFloat(matched.price) || 52.99;
                    const cleanSlug = targetStoreSlug.toLowerCase().trim().replace(/^store_/, '');
                    const healedProd = {
                        ...matched,
                        id: productId,
                        storeId: `store_${cleanSlug}`,
                        store_id: `store_${cleanSlug}`,
                        storeSlug: cleanSlug,
                        storeName: store.name || cleanSlug,
                        storeAvatar: store.avatar || store.logo || '',
                        storeTheme: store.themeColor || '#CE3A87',
                        price
                    };

                    // Trigger non-blocking async self-healing in database
                    postgrest('products', {
                        method: 'POST',
                        headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
                        body: JSON.stringify({
                            id: productId,
                            store_id: `store_${cleanSlug}`,
                            name: matched.name,
                            price,
                            data: healedProd
                        })
                    }).catch(() => {});

                    return normalizeProduct({ id: productId, store_id: `store_${cleanSlug}`, name: matched.name, price, data: healedProd });
                }
            }
        } catch (err) {
            console.warn('Self-healing store lookup error:', err);
        }
    }

    if (/(\.php|\.env|wp-admin|wp-login|\.\.)/i.test(productId)) {
        return null;
    }
    const all = await getAllProductsWithStores();
    return all.find(p => p.id === productId || p.slug === productId || p.name?.toLowerCase().replace(/[^a-z0-9-]+/g, '-') === productId) || null;
}


export async function createProduct(productData) {
    const storeSlug = normalizeStoreSlug(productData.store_id || productData.storeId);
    const storeWithPrefix = formatStoreId(storeSlug);
    const id = productData.id || `prod_${storeSlug}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const title = productData.title || productData.name || 'Product';
    const price = parseFloat(productData.price) || 52.99;
    const compareAtPrice = parseFloat(productData.compareAtPrice || (price > 0 ? Math.round(price * 1.35 * 100) / 100 : 0));
    const cost = parseFloat(productData.cost_of_goods) || parseFloat((price * 0.45).toFixed(2));
    const images = sanitizeProductImages(productData.images, productData.image);
    const image = images[0] || '';

    const payload = {
        id,
        store_id: storeWithPrefix,
        name: title,
        price,
        data: {
            ...productData,
            id,
            store_id: storeWithPrefix,
            storeId: storeWithPrefix,
            title,
            name: title,
            slug: productData.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            description: productData.description || '',
            price,
            compareAtPrice,
            customBundles: productData.customBundles || [],
            cost_of_goods: cost,
            inventory_quantity: parseInt(productData.inventory_quantity) || 100,
            is_active: productData.is_active !== false,
            images,
            image,
            category: productData.category || 'General',
            gumroad_url: productData.gumroad_url || '',
            updatedAt: new Date().toISOString()
        }
    };

    await postgrest('products', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(payload)
    });

    // Mirror to parent store's embedded products array in Supabase
    try {
        const storeRes = await postgrest(`stores?or=(id.eq.${encodeURIComponent(storeSlug)},id.eq.${encodeURIComponent(storeWithPrefix)},username.eq.${encodeURIComponent(storeSlug)})&limit=1`);
        if (storeRes.data && storeRes.data.length > 0) {
            const storeRow = storeRes.data[0];
            const sData = storeRow.data || {};
            const existingProds = Array.isArray(sData.products) ? sData.products : [];
            const updatedProds = [...existingProds.filter(p => p.id !== id), payload.data];
            await postgrest(`stores?id=eq.${encodeURIComponent(storeRow.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({ data: { ...sData, products: updatedProds } })
            });
        }
    } catch {}

    return normalizeProduct(payload);
}

export async function createProductsBatch(productsArray) {
    if (!Array.isArray(productsArray) || productsArray.length === 0) return [];

    const CHUNK_SIZE = 25;
    const inserted = [];

    for (let i = 0; i < productsArray.length; i += CHUNK_SIZE) {
        const chunk = productsArray.slice(i, i + CHUNK_SIZE);
        const payloads = chunk.map(productData => {
            const rawSlug = productData.storeId || productData.store_id || productData.storeSlug || 'default';
            const storeSlug = normalizeStoreSlug(rawSlug);
            const storeWithPrefix = formatStoreId(storeSlug);
            const price = parseFloat(productData.price || 52.99);
            const cost = parseFloat(productData.cost_of_goods || (price * 0.45));
            const images = sanitizeProductImages(productData.images, productData.image);
            const image = images[0] || '';
            const id = productData.id || `prod_${storeSlug}_${Math.random().toString(36).substring(2, 7)}`;

            return {
                id,
                store_id: storeWithPrefix,
                name: productData.name || productData.title || 'Product',
                price,
                data: {
                    ...productData,
                    id,
                    store_id: storeWithPrefix,
                    storeId: storeWithPrefix,
                    storeSlug,
                    name: productData.name || productData.title || 'Product',
                    title: productData.title || productData.name || 'Product',
                    price,
                    cost_of_goods: cost,
                    inventory_quantity: parseInt(productData.inventory_quantity) || 100,
                    is_active: productData.is_active !== false,
                    images,
                    image,
                    category: productData.category || 'General',
                    gumroad_url: productData.gumroad_url || '',
                    updatedAt: new Date().toISOString()
                }
            };
        });

        await postgrest('products', {
            method: 'POST',
            headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify(payloads)
        });
        inserted.push(...payloads.map(normalizeProduct));
    }

    return inserted;
}

export async function updateProduct(productId, updates) {
    if (!productId) return null;
    const existing = await getProductById(productId);

    // If product does not exist yet, treat update as upsert creation
    if (!existing) {
        return await createProduct({ id: productId, ...updates });
    }

    const price = updates.price !== undefined ? parseFloat(updates.price) : existing.price;
    const name = updates.title || updates.name || existing.name;
    const mergedData = {
        ...existing,
        ...updates,
        id: productId,
        price,
        name,
        title: name,
        updatedAt: new Date().toISOString()
    };
    if (updates.image && !updates.images) {
        const restImgs = (Array.isArray(existing.images) ? existing.images : []).filter(img => img !== updates.image);
        mergedData.images = [updates.image, ...restImgs];
    } else if (Array.isArray(updates.images) && updates.images.length > 0 && !updates.image) {
        mergedData.image = updates.images[0];
    }

    // Calculate bundle prices if price changed
    if (updates.price !== undefined && (!updates.customBundles || updates.customBundles.length === 0)) {
        mergedData.customBundles = [
            { qty: 1, totalPrice: price, pricePerUnit: price, label: `1 ${name}`, badge: null },
            { qty: 2, totalPrice: Math.round(price * 1.4082075 * 100) / 100, pricePerUnit: Math.round((price * 1.4082075 / 2) * 100) / 100, label: `2 ${name}s`, badge: "Two-Pack ⭐" },
            { qty: 3, totalPrice: Math.round(price * 1.81623 * 100) / 100, pricePerUnit: Math.round((price * 1.81623 / 3) * 100) / 100, label: `3 ${name}s`, badge: "Best Value 🔥" }
        ];
    }

    const payload = {
        name,
        price,
        data: mergedData
    };
    if (updates.store_id || updates.storeId) {
        const newStoreSlug = normalizeStoreSlug(updates.store_id || updates.storeId);
        payload.store_id = formatStoreId(newStoreSlug);
        mergedData.store_id = payload.store_id;
        mergedData.storeId = payload.store_id;
    }

    await postgrest(`products?id=eq.${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
    });

    // Update parent store record in Supabase
    const storeSlug = normalizeStoreSlug(existing.store_id || existing.storeId);
    if (storeSlug) {
        invalidateProductsCache(storeSlug);
        try {
            const storeWithPrefix = formatStoreId(storeSlug);
            const storeRes = await postgrest(`stores?or=(id.eq.${encodeURIComponent(storeSlug)},id.eq.${encodeURIComponent(storeWithPrefix)},username.eq.${encodeURIComponent(storeSlug)})&limit=1`);
            if (storeRes.data && storeRes.data.length > 0) {
                const storeRow = storeRes.data[0];
                const sData = storeRow.data || {};
                if (Array.isArray(sData.products)) {
                    sData.products = sData.products.map(p => p.id === productId ? { ...p, ...mergedData } : p);
                    await postgrest(`stores?id=eq.${encodeURIComponent(storeRow.id)}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ data: sData })
                    });
                }
            }
        } catch {}
    }

    return normalizeProduct({ id: productId, ...payload });
}

export async function deleteProduct(productId) {
    if (!productId) return false;
    const { clearDbCache } = await import('./client.js');
    const existing = await getProductById(productId);

    const res = await postgrest(`products?id=eq.${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers: { 'Prefer': 'return=representation' }
    });
    if (res.error || res.status >= 400) return false;

    // Also remove from parent store's products array so reconciliation never resurrects it
    if (existing) {
        const storeSlug = normalizeStoreSlug(existing.store_id || existing.storeId);
        if (storeSlug) {
            invalidateProductsCache(storeSlug);
            try {
                const storeWithPrefix = formatStoreId(storeSlug);
                const storeRes = await postgrest(`stores?or=(id.eq.${encodeURIComponent(storeSlug)},id.eq.${encodeURIComponent(storeWithPrefix)},username.eq.${encodeURIComponent(storeSlug)})&limit=1`, { bypassCache: true, cache: 'no-store' });
                if (storeRes.data && storeRes.data.length > 0) {
                    const storeRow = storeRes.data[0];
                    const sData = storeRow.data || {};
                    if (Array.isArray(sData.products)) {
                        sData.products = sData.products.filter(p => p.id !== productId && p.slug !== productId);
                        await postgrest(`stores?id=eq.${encodeURIComponent(storeRow.id)}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ data: sData })
                        });
                    }
                }
            } catch {}
        }
    }

    clearDbCache();
    const verifyRes = await postgrest(`products?id=eq.${encodeURIComponent(productId)}&select=id&limit=1`, { bypassCache: true, cache: 'no-store' });
    if (verifyRes.error || (Array.isArray(verifyRes.data) && verifyRes.data.length > 0)) {
        return false;
    }

    return true;
}

/**
 * Slims a full D1 product record into a compact grid/card DTO (~90% smaller RSC payload)
 * while preserving every display, filter, badge, Quick View trigger, and checkout field.
 */
export function toCatalogCardProduct(p) {
    if (!p) return null;
    const rawImages = Array.isArray(p.images) ? p.images.filter(u => typeof u === 'string' && u.trim()) : [];
    const primaryImage = (typeof p.image === 'string' && p.image.trim()) ? p.image.trim() : (rawImages[0] || '');
    const cardImages = rawImages.slice(0, 2);
    if (primaryImage && cardImages[0] !== primaryImage) {
        cardImages.unshift(primaryImage);
    }

    const realReviews = Array.isArray(p.reviews) ? p.reviews : (Array.isArray(p.rating) ? p.rating : []);
    const reviewCount = Number(p.reviewCount) || realReviews.length || 0;
    let ratingVal = typeof p.rating === 'number' ? p.rating : null;
    if (ratingVal === null && realReviews.length > 0) {
        const sum = realReviews.reduce((acc, r) => acc + (Number(r?.rating) || 5), 0);
        ratingVal = Number((sum / realReviews.length).toFixed(1));
    }

    const optInfo = normalizeProductOptions(p);
    const shortDesc = String(p.description || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

    return {
        id: p.id,
        slug: p.slug || p.id,
        handle: p.handle || p.slug || p.id,
        name: p.name || p.title || 'Product',
        title: p.title || p.name || 'Product',
        price: Number(p.price ?? 52.99),
        compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
        category: p.category || 'Featured',
        description: shortDesc,
        inStock: p.inStock !== false,
        image: primaryImage,
        images: cardImages.slice(0, 2),
        hasOptions: Boolean(optInfo.hasOptions),
        reviewCount,
        rating: ratingVal,
        gumroadUrl: p.gumroadUrl || p.gumroad_url || '',
        storeId: p.storeId || p.store_id || '',
        storeSlug: p.storeSlug || '',
        storeName: p.storeName || '',
        storeAvatar: p.storeAvatar || '',
        storeDescription: p.storeDescription || '',
        storeTheme: p.storeTheme || '#CE3A87',
        _slim: true
    };
}

function buildActiveStoreMap(storeRows = []) {
    const storeMap = {};
    const activeStores = [];
    for (const s of storeRows) {
        let sData = s.data;
        if (typeof sData === 'string') {
            try { sData = JSON.parse(sData); } catch { sData = {}; }
        }
        sData = sData || {};
        if ((sData.status || 'active').toLowerCase() === 'archived') continue;
        const slug = normalizeStoreSlug(s.username || s.id);
        if (!slug || slug.includes('test')) continue;
        const name = s.name || sData.name || slug;
        const avatar = sData.bioProfile?.avatar || sData.logo || sData.logo_url || sData.avatar || '';
        const description = sData.description || sData.bio || sData.bioProfile?.bio || '';
        const themeColor = sData.theme?.primary || sData.themeColor || '#CE3A87';
        const info = { id: s.id, name, slug, username: slug, avatar, description, themeColor };
        activeStores.push(info);
        storeMap[slug] = info;
        storeMap[`store_${slug}`] = info;
        if (s.id) {
            storeMap[s.id] = info;
            storeMap[normalizeStoreSlug(s.id)] = info;
        }
    }
    return { storeMap, activeStores };
}

function sortCatalogProducts(list) {
    return list.sort((a, b) => {
        const aTop = Boolean(a.is_featured && (parseFloat(a.price) || 0) >= 80);
        const bTop = Boolean(b.is_featured && (parseFloat(b.price) || 0) >= 80);
        if (aTop && !bTop) return -1;
        if (!aTop && bTop) return 1;
        const aCatIdx = CATEGORY_ORDER.indexOf(a.category);
        const bCatIdx = CATEGORY_ORDER.indexOf(b.category);
        const aRank = aCatIdx !== -1 ? aCatIdx : 999;
        const bRank = bCatIdx !== -1 ? bCatIdx : 999;
        if (aRank !== bRank) return aRank - bRank;
        return (parseFloat(b.price) || 0) - (parseFloat(a.price) || 0);
    });
}

const FAST_CARD_SELECT_COLS = `
    id, store_id, name, price, created_at,
    json_extract(data, '$.slug') AS slug,
    json_extract(data, '$.handle') AS handle,
    json_extract(data, '$.compareAtPrice') AS compareAtPrice,
    json_extract(data, '$.category') AS category,
    json_extract(data, '$.badge') AS badge,
    json_extract(data, '$.isFreeDownload') AS isFreeDownload,
    substr(COALESCE(json_extract(data, '$.description'), ''), 1, 140) AS shortDesc,
    json_extract(data, '$.image') AS image,
    json_extract(data, '$.images[0]') AS image0,
    json_extract(data, '$.images[1]') AS image1,
    json_extract(data, '$.inStock') AS inStock,
    json_extract(data, '$.is_featured') AS isFeatured,
    json_extract(data, '$.reviewCount') AS reviewCount,
    json_extract(data, '$.gumroadUrl') AS gumroadUrl,
    json_extract(data, '$.gumroad_url') AS gumroad_url,
    COALESCE(json_array_length(data, '$.variants'), 0) AS variantsCount,
    COALESCE(json_array_length(data, '$.sizes'), 0) AS sizesCount,
    COALESCE(json_array_length(data, '$.options'), 0) AS optionsCount,
    COALESCE(json_array_length(data, '$.customBundles'), 0) AS bundlesCount,
    COALESCE(json_array_length(data, '$.reviews'), 0) AS reviewsLen
`;

function buildFastCardFromRow(r, sInfo, fallbackSlug = '') {
    const id = String(r.id || '');
    const storeSlug = sInfo?.slug || fallbackSlug || normalizeStoreSlug(r.store_id);
    const name = r.name || 'Product';
    const price = Number(r.price ?? 52.99);
    const compareAt = Number(r.compareAtPrice || (price > 0 ? Math.round(price * 1.35 * 100) / 100 : 0));
    const primaryImage = (typeof r.image === 'string' && r.image.trim()) ? r.image.trim() : ((typeof r.image0 === 'string' && r.image0.trim()) ? r.image0.trim() : '');
    const cardImages = [];
    for (const u of [primaryImage, r.image0, r.image1]) {
        if (typeof u === 'string' && u.trim() && !cardImages.includes(u.trim())) cardImages.push(u.trim());
    }

    return {
        id,
        slug: r.slug || id,
        handle: r.handle || r.slug || id,
        name,
        title: name,
        price,
        compareAtPrice: compareAt > 0 ? compareAt : null,
        category: r.category || 'General',
        badge: r.badge || null,
        isFreeDownload: Boolean(r.isFreeDownload && r.isFreeDownload !== 'false'),
        description: String(r.shortDesc || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim(),
        inStock: r.inStock !== 0 && r.inStock !== false && r.inStock !== 'false',
        is_featured: Boolean(r.isFeatured),
        image: primaryImage,
        images: cardImages.slice(0, 2),
        hasOptions: (Number(r.variantsCount) > 1 || Number(r.sizesCount) > 1 || Number(r.optionsCount) > 0 || Number(r.bundlesCount) > 1),
        reviewCount: Number(r.reviewCount) || Number(r.reviewsLen) || 0,
        rating: Number(r.reviewsLen) > 0 ? 5.0 : null,
        gumroadUrl: r.gumroadUrl || r.gumroad_url || '',
        storeId: formatStoreId(storeSlug),
        storeSlug,
        storeName: sInfo?.name || storeSlug,
        storeAvatar: sInfo?.avatar || '',
        storeDescription: sInfo?.description || '',
        storeTheme: sInfo?.themeColor || '#CE3A87',
        createdAt: r.created_at,
        _slim: true
    };
}

/**
 * Fast SQLite D1 card projection for /creator/[username], /shop/[username], and /[username].
 */
export async function getFastStoreProducts(storeIdOrSlug, options = {}) {
    if (!storeIdOrSlug) return [];
    const { bypassCache = false, storeInfo = null } = options || {};
    const cleanSlug = normalizeStoreSlug(storeIdOrSlug);
    const withPrefix = formatStoreId(cleanSlug);

    const now = Date.now();
    if (!bypassCache) {
        const cached = _fastStoreCache.get(cleanSlug) || _fastStoreCache.get(withPrefix);
        if (cached && (now - cached.timestamp < PRODUCTS_CACHE_TTL) && Array.isArray(cached.data)) {
            return cached.data;
        }
    }

    const db = getD1Binding();
    if (!db) {
        const full = await getProductsByStore(storeIdOrSlug, options);
        return full.map(toCatalogCardProduct);
    }

    const prodRes = await db.prepare(`
        SELECT ${FAST_CARD_SELECT_COLS}
        FROM products
        WHERE store_id IN (?, ?)
           OR store_id = (SELECT id FROM stores WHERE LOWER(username) = ? OR LOWER(id) = ? LIMIT 1)
        ORDER BY created_at DESC
        LIMIT 1000
    `).bind(cleanSlug, withPrefix, cleanSlug, withPrefix).all();

    const seen = new Set();
    const result = [];
    for (const r of (prodRes?.results || [])) {
        const card = buildFastCardFromRow(r, storeInfo, cleanSlug);
        const key = card.id || card.name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(card);
    }

    if (result.length === 0) {
        const fullFallback = await getProductsByStore(storeIdOrSlug, options);
        const slimFallback = fullFallback.map(toCatalogCardProduct);
        if (slimFallback.length > 0) {
            _fastStoreCache.set(cleanSlug, { timestamp: Date.now(), data: slimFallback });
        }
        return slimFallback;
    }

    sortCatalogProducts(result);
    _fastStoreCache.set(cleanSlug, { timestamp: Date.now(), data: result });
    return result;
}

/**
 * Fast SQLite D1 card projection for `/` and `/shop` (avoids loading 3.4MB of 88-variant JSON blobs).
 */
export async function getFastCatalogProducts(options = {}) {
    const { bypassCache = false } = options || {};
    const now = Date.now();
    if (!bypassCache && _fastCardCache && (now - _fastCardCache.timestamp < PRODUCTS_CACHE_TTL)) {
        return _fastCardCache.data;
    }

    const db = getD1Binding();
    if (!db) {
        const all = await getAllProductsWithStores(options);
        return all.map(toCatalogCardProduct);
    }

    const [prodRes, storeRes] = await Promise.all([
        db.prepare(`
            SELECT ${FAST_CARD_SELECT_COLS}
            FROM products
            ORDER BY created_at DESC
            LIMIT 2000
        `).all(),
        db.prepare(`SELECT id, name, username, data FROM stores WHERE id NOT LIKE 'system%' ORDER BY created_at DESC LIMIT 200`).all()
    ]);

    const { storeMap } = buildActiveStoreMap(storeRes?.results || []);
    const seen = new Set();
    const result = [];

    for (const r of (prodRes?.results || [])) {
        const id = String(r.id || '');
        const storeSlug = normalizeStoreSlug(r.store_id);
        const isTest = !id || id.includes('test') || id.startsWith('prod_a_') || id.startsWith('prod_b_') ||
            id.startsWith('prod_live_') || id.startsWith('prod_ch1_') || storeSlug.includes('test');
        if (isTest) continue;

        const sInfo = storeMap[storeSlug] || storeMap[r.store_id];
        if (!sInfo) continue;

        const name = r.name || 'Product';
        const compositeKey = `${sInfo.slug || storeSlug}:::${name.trim().toLowerCase()}`;
        if (seen.has(compositeKey)) continue;
        seen.add(compositeKey);

        result.push(buildFastCardFromRow(r, sInfo, storeSlug));
    }

    sortCatalogProducts(result);
    if (result.length > 0) {
        _fastCardCache = { timestamp: Date.now(), data: result };
    }
    return result;
}

/**
 * Lightweight D1 SQLite projection for /llms.txt, /llms-full.txt, /api/ai/catalog, and /api/ai/summary.
 * Avoids downloading/parsing huge variant matrices so Cloudflare Workers respond <20ms CPU without 503 Error 1102.
 */
export async function getFastDiscoveryData(options = {}) {
    const { bypassCache = false } = options || {};
    const now = Date.now();
    if (!bypassCache && _fastDiscoveryCache && (now - _fastDiscoveryCache.timestamp < PRODUCTS_CACHE_TTL)) {
        return _fastDiscoveryCache.data;
    }

    const db = getD1Binding();
    if (!db) {
        const { getAllStores } = await import('./stores.js');
        const [stores, products] = await Promise.all([
            getAllStores(options),
            getAllProductsWithStores(options)
        ]);
        return { stores, products };
    }

    const [prodRes, storeRes] = await Promise.all([
        db.prepare(`
            SELECT id, store_id, name, price, created_at,
                json_extract(data, '$.slug') AS slug,
                json_extract(data, '$.sku') AS sku,
                json_extract(data, '$.compareAtPrice') AS compareAtPrice,
                json_extract(data, '$.category') AS category,
                json_extract(data, '$.description') AS description,
                json_extract(data, '$.bulletPoints') AS bulletPoints,
                json_extract(data, '$.customBundles') AS customBundles,
                json_extract(data, '$.image') AS image,
                json_extract(data, '$.images[0]') AS image0,
                json_extract(data, '$.inStock') AS inStock,
                json_extract(data, '$.reviewCount') AS reviewCount,
                COALESCE(json_array_length(data, '$.reviews'), 0) AS reviewsLen
            FROM products
            ORDER BY created_at DESC
            LIMIT 2000
        `).all(),
        db.prepare(`SELECT id, name, username, data FROM stores WHERE id NOT LIKE 'system%' ORDER BY created_at DESC LIMIT 200`).all()
    ]);

    const { storeMap, activeStores } = buildActiveStoreMap(storeRes?.results || []);
    const seen = new Set();
    const products = [];

    for (const r of (prodRes?.results || [])) {
        const id = String(r.id || '');
        const storeSlug = normalizeStoreSlug(r.store_id);
        if (!id || id.includes('test') || storeSlug.includes('test')) continue;
        const sInfo = storeMap[storeSlug] || storeMap[r.store_id];
        if (!sInfo) continue;
        const name = r.name || 'Product';
        const compositeKey = `${sInfo.slug || storeSlug}:::${name.trim().toLowerCase()}`;
        if (seen.has(compositeKey)) continue;
        seen.add(compositeKey);

        let bullets = [];
        if (typeof r.bulletPoints === 'string') {
            try { bullets = JSON.parse(r.bulletPoints); } catch { bullets = []; }
        } else if (Array.isArray(r.bulletPoints)) {
            bullets = r.bulletPoints;
        }
        let bundles = [];
        if (typeof r.customBundles === 'string') {
            try { bundles = JSON.parse(r.customBundles); } catch { bundles = []; }
        } else if (Array.isArray(r.customBundles)) {
            bundles = r.customBundles;
        }

        const price = Number(r.price ?? 52.99);
        const primaryImage = (typeof r.image === 'string' && r.image.trim()) ? r.image.trim() : ((typeof r.image0 === 'string' && r.image0.trim()) ? r.image0.trim() : '');
        products.push({
            id,
            sku: r.sku || id,
            slug: r.slug || id,
            name,
            title: name,
            price,
            compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
            category: r.category || 'Featured Collection',
            description: String(r.description || ''),
            bulletPoints: Array.isArray(bullets) ? bullets : [],
            customBundles: Array.isArray(bundles) ? bundles : [],
            image: primaryImage,
            inStock: r.inStock !== 0 && r.inStock !== false && r.inStock !== 'false',
            reviewCount: Number(r.reviewCount) || Number(r.reviewsLen) || 0,
            reviews: [],
            storeSlug: sInfo.slug || storeSlug,
            storeName: sInfo.name || storeSlug
        });
    }

    const payload = { stores: activeStores, products };
    if (products.length > 0) {
        _fastDiscoveryCache = { timestamp: Date.now(), data: payload };
    }
    return payload;
}
