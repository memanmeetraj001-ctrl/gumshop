/**
 * lib/db/stores.js
 * 
 * Authoritative Supabase Store Data Layer.
 * Direct PostgreSQL persistence with ZERO browser localStorage caching.
 */

import { postgrest, clearDbCache } from './client.js';

export function normalizeStoreSlug(slugOrId) {
    if (!slugOrId) return '';
    return String(slugOrId).toLowerCase().trim().replace(/^store_/, '').replace(/^store-/, '');
}

export function formatStoreId(slugOrId) {
    const slug = normalizeStoreSlug(slugOrId);
    return slug ? `store_${slug}` : 'store_default';
}

export async function getAllStores(options = {}) {
    const { bypassCache = false, includeArchived = false, throwOnError = false } = options || {};
    const fetchOpts = bypassCache ? { bypassCache: true, cache: 'no-store' } : {};
    const [res, prodsRes] = await Promise.all([
        postgrest('stores?id=not.like.system*&select=id,name,username,created_at,data&order=created_at.desc', fetchOpts),
        postgrest('products?select=id,store_id', fetchOpts)
    ]);
    if (throwOnError && res.error) {
        const err = new Error(res.error);
        err.status = res.status || 503;
        throw err;
    }
    if (!res.data || !Array.isArray(res.data)) return [];

    const productCounts = new Map();
    if (prodsRes?.data && Array.isArray(prodsRes.data)) {
        for (const p of prodsRes.data) {
            const rawSlug = normalizeStoreSlug(p.store_id);
            if (rawSlug) {
                productCounts.set(rawSlug, (productCounts.get(rawSlug) || 0) + 1);
                productCounts.set(`store_${rawSlug}`, (productCounts.get(`store_${rawSlug}`) || 0) + 1);
            }
        }
    }

    return res.data
        .filter(row => {
            const id = (row.id || '').toLowerCase();
            const username = (row.username || '').toLowerCase();
            const status = (row.data?.status || 'active').toLowerCase();
            if (!includeArchived && status === 'archived') return false;
            if (id === 'store_live_test' || username === 'live-test') return false;
            if (id.startsWith('store_price_test_') || username.startsWith('price_test_')) return false;
            if (id.startsWith('store_m2_hp_') || username.startsWith('m2-hp-')) return false;
            if (/^(?:_+|store_)?(?:live[_-])?test(?:[_-]|$)/i.test(id) || /^(?:_+|store_)?(?:live[_-])?test(?:[_-]|$)/i.test(username)) return false;
            if (id.startsWith('_test_') || username.startsWith('_test_') || id.startsWith('__test_')) return false;
            if (id.startsWith('system_') || username.startsWith('system-') || id === 'system_analytics_fleet') return false;
            return true;
        })
        .map(row => {
        const sData = row.data || {};
        const slug = row.username || normalizeStoreSlug(row.id);
        const resolvedLogo = sData.bioProfile?.avatar || sData.avatar || sData.logo || sData.logo_url || (Array.isArray(sData.products) && sData.products[0]?.image) || '';
        const prods = Array.isArray(sData.products) ? sData.products : [];
        const countedFromDb = productCounts.get(slug) || productCounts.get(`store_${slug}`) || 0;
        const prodsCount = Math.max(
            countedFromDb,
            typeof sData.productsCount === 'number' ? sData.productsCount : 0,
            prods.length
        );
        return {
            ...sData,
            id: row.id,
            name: row.name || sData.name || slug,
            slug,
            username: slug,
            description: sData.description || '',
            logo: resolvedLogo,
            avatar: resolvedLogo,
            logo_url: resolvedLogo,
            banner_url: sData.banner_url || '',
            theme: sData.theme || { primary: '#4f46e5', mode: 'dark' },
            singleProductStore: Boolean(sData.singleProductStore),
            is_homepage: Boolean(sData.is_homepage || sData.isHomepage),
            isHomepage: Boolean(sData.is_homepage || sData.isHomepage),
            productsCount: prodsCount,
            products: prods,
            createdAt: row.created_at
        };
    });
}

// In-memory resilient cache for active process stores (survives network aborts)
const _recentStoresCache = new Map();

export async function getStoreBySlug(slugOrId, options = {}) {
    const cleanSlug = normalizeStoreSlug(slugOrId);
    if (!cleanSlug || cleanSlug.startsWith('system')) return null;

    const withPrefix = `store_${cleanSlug}`;
    const fetchOpts = options?.bypassCache ? { bypassCache: true, cache: 'no-store' } : {};
    const res = await postgrest(`stores?or=(id.eq.${encodeURIComponent(withPrefix)},id.eq.${encodeURIComponent(cleanSlug)},username.eq.${encodeURIComponent(cleanSlug)})&select=*&limit=1`, fetchOpts);

    if (res.data && res.data.length > 0) {
        const row = res.data[0];
        const sData = row.data || {};
        const resolvedLogo = sData.bioProfile?.avatar || sData.avatar || sData.logo || sData.logo_url || (Array.isArray(sData.products) && sData.products[0]?.image) || '';
        const storeObj = {
            ...sData,
            id: row.id,
            name: row.name || sData.name || cleanSlug,
            slug: row.username || cleanSlug,
            username: row.username || cleanSlug,
            description: sData.description || '',
            logo: resolvedLogo,
            avatar: resolvedLogo,
            logo_url: resolvedLogo,
            banner_url: sData.banner_url || '',
            theme: sData.theme || { primary: '#4f46e5', mode: 'dark' },
            singleProductStore: Boolean(sData.singleProductStore),
            is_homepage: Boolean(sData.is_homepage || sData.isHomepage),
            isHomepage: Boolean(sData.is_homepage || sData.isHomepage),
            products: Array.isArray(sData.products) ? sData.products : [],
            createdAt: row.created_at
        };
        _recentStoresCache.set(cleanSlug, storeObj);
        _recentStoresCache.set(withPrefix, storeObj);
        return storeObj;
    }

    // Fast memory fallback if network timed out
    if (_recentStoresCache.has(cleanSlug)) return _recentStoresCache.get(cleanSlug);
    if (_recentStoresCache.has(withPrefix)) return _recentStoresCache.get(withPrefix);

    // Fallback: If single-store query failed or timed out, resolve from full store catalog
    try {
        const all = await getAllStores();
        const found = all.find(s => s.username === cleanSlug || s.id === withPrefix || s.id === cleanSlug);
        if (found) {
            _recentStoresCache.set(cleanSlug, found);
            return found;
        }
    } catch (_) {}

    return null;
}

export async function getHomepageStore() {
    const activeStores = await getAllStores({ includeArchived: false });
    if (!activeStores || activeStores.length === 0) return null;
    const flagged = activeStores.find(s => s.is_homepage === true || s.isHomepage === true);
    return flagged || activeStores[0];
}

/** Minimal column projection for /sitemap.xml (avoids fetching large store JSON blobs). */
export async function getSitemapStoreEntries() {
    const res = await postgrest('stores?id=not.like.system*&select=id,username,created_at&order=created_at.desc&limit=500');
    if (!res.data || !Array.isArray(res.data)) return [];
    return res.data
        .filter(r => {
            const id = (r.id || '').toLowerCase();
            const user = (r.username || '').toLowerCase();
            return id && !id.includes('test') && !user.includes('test') && !id.startsWith('system_');
        })
        .map(r => ({
            id: r.id,
            slug: r.username || normalizeStoreSlug(r.id),
            createdAt: r.created_at
        }));
}

export async function createStore(storeData) {
    const slug = normalizeStoreSlug(storeData.slug || storeData.username || storeData.name);
    const id = storeData.id || formatStoreId(slug);
    const name = storeData.name || slug;

    const payload = {
        id,
        username: slug,
        name,
        data: {
            ...storeData,
            id,
            username: slug,
            name,
            description: storeData.description || '',
            logo_url: storeData.logo_url || '',
            banner_url: storeData.banner_url || '',
            theme: storeData.theme || { primary: '#4f46e5', mode: 'dark' },
            products: Array.isArray(storeData.products) ? storeData.products : [],
            updatedAt: new Date().toISOString()
        }
    };

    await postgrest('stores', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(payload)
    });

    const createdStore = {
        id,
        slug,
        username: slug,
        name,
        ...payload.data
    };
    _recentStoresCache.set(slug, createdStore);
    _recentStoresCache.set(id, createdStore);
    return createdStore;
}

export async function updateStore(storeIdOrSlug, updates) {
    const cleanSlug = normalizeStoreSlug(storeIdOrSlug);
    const existing = await getStoreBySlug(cleanSlug);
    if (!existing) return null;

    const preservedProducts = (Array.isArray(updates.products) && updates.products.length > 0)
        ? updates.products
        : (Array.isArray(existing.products) && existing.products.length > 0 ? existing.products : []);

    const mergedData = { ...existing, ...updates, products: preservedProducts };
    if (updates.bioProfile?.avatar) {
        mergedData.avatar = updates.bioProfile.avatar;
        mergedData.logo = updates.bioProfile.avatar;
    } else if (updates.avatar) {
        mergedData.avatar = updates.avatar;
        mergedData.logo = updates.avatar;
    }
    clearDbCache();

    // Prevent TOAST bloat: keep only essential card fields if products array is present
    if (Array.isArray(mergedData.products) && mergedData.products.length > 0) {
        mergedData.products = mergedData.products.map(p => ({
            id: p.id,
            name: p.name || p.title || 'Product',
            title: p.name || p.title || 'Product',
            price: parseFloat(p.price || 52.99),
            compareAtPrice: parseFloat(p.compareAtPrice || 0),
            image: p.image || (Array.isArray(p.images) ? p.images[0] : '') || '',
            category: p.category || 'General',
            customBundles: p.customBundles,
            inStock: p.inStock !== false,
            slug: p.slug || p.id
        }));
    }

    const payload = {
        name: updates.name || existing.name,
        data: mergedData
    };

    await postgrest(`stores?id=eq.${encodeURIComponent(existing.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
    });

    const updatedStore = { id: existing.id, ...mergedData };
    _recentStoresCache.set(cleanSlug, updatedStore);
    _recentStoresCache.set(existing.id, updatedStore);
    return updatedStore;
}

export async function deleteStore(storeIdOrSlug) {
    const cleanSlug = normalizeStoreSlug(storeIdOrSlug);
    if (!cleanSlug || cleanSlug === 'system_analytics_fleet' || cleanSlug.startsWith('system')) return false;

    const withPrefix = `store_${cleanSlug}`;
    _recentStoresCache.delete(cleanSlug);
    _recentStoresCache.delete(withPrefix);
    clearDbCache();
    try {
        const { invalidateProductsCache } = await import('./products.js');
        invalidateProductsCache(cleanSlug);
    } catch {}

    // Cascade: delete all products belonging to this store
    const prodDelRes = await postgrest(`products?or=(store_id.eq.${encodeURIComponent(cleanSlug)},store_id.eq.${encodeURIComponent(withPrefix)})`, {
        method: 'DELETE',
        headers: { 'Prefer': 'return=representation' }
    });
    if (prodDelRes.error || prodDelRes.status >= 400) {
        return false;
    }

    // Delete store record
    const res = await postgrest(`stores?or=(id.eq.${encodeURIComponent(cleanSlug)},id.eq.${encodeURIComponent(withPrefix)},username.eq.${encodeURIComponent(cleanSlug)})`, {
        method: 'DELETE',
        headers: { 'Prefer': 'return=representation' }
    });
    if (res.error || res.status >= 400) {
        return false;
    }

    clearDbCache();
    _recentStoresCache.delete(cleanSlug);
    _recentStoresCache.delete(withPrefix);

    // Authoritative check: verify the store row is actually gone (guards against silent RLS no-ops)
    const verifyRes = await postgrest(
        `stores?or=(id.eq.${encodeURIComponent(cleanSlug)},id.eq.${encodeURIComponent(withPrefix)},username.eq.${encodeURIComponent(cleanSlug)})&select=id&limit=1`,
        { bypassCache: true, cache: 'no-store' }
    );
    if (verifyRes.error || (Array.isArray(verifyRes.data) && verifyRes.data.length > 0)) {
        return false;
    }

    return true;
}
