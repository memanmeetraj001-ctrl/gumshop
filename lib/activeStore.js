'use client'
import { getStoreByUserId, isStoreDeleted } from './firebaseDb.js';

// Cookie helpers for zero-loss persistence across reloads
function getCookie(name) {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
    return match ? decodeURIComponent(match[3]) : '';
}

function setCookie(name, val, days = 30) {
    if (typeof document === 'undefined') return;
    const maxAge = days * 24 * 60 * 60;
    document.cookie = `${name}=${encodeURIComponent(val)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function getStoreGumroadToken(storeSlug = '') {
    if (typeof window === 'undefined') return '';
    const cleanSlug = (storeSlug || '').toLowerCase().replace(/^store_/, '').trim();
    if (!cleanSlug) return '';
    return (
        localStorage.getItem(`gumroad_token_${cleanSlug}`) ||
        localStorage.getItem(`gumroad_token_store_${cleanSlug}`) ||
        getCookie(`gumshop_token_${cleanSlug}`) ||
        ''
    ).trim();
}

export function getGumroadToken(storeSlug = '') {
    if (typeof window === 'undefined') return '';
    const activeSlug = storeSlug || localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '';
    if (activeSlug) {
        const storeToken = getStoreGumroadToken(activeSlug);
        if (storeToken) return storeToken;
    }
    return '';
}

export function setGumroadToken(token, storeSlug = '') {
    if (typeof window === 'undefined') return;
    const cleanToken = (token || '').trim();
    const cleanSlug = (storeSlug || localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '')
        .toLowerCase().replace(/^store_/, '').trim();

    if (cleanSlug) {
        if (cleanToken) {
            localStorage.setItem(`gumroad_token_${cleanSlug}`, cleanToken);
            localStorage.setItem(`gumroad_token_store_${cleanSlug}`, cleanToken);
            setCookie(`gumshop_token_${cleanSlug}`, cleanToken, 30);

            // Sync to server configuration route strictly scoped to this storeId
            fetch('/api/store/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ storeId: cleanSlug, gumroadToken: cleanToken })
            }).catch(() => {});
        } else {
            localStorage.removeItem(`gumroad_token_${cleanSlug}`);
            localStorage.removeItem(`gumroad_token_store_${cleanSlug}`);
            setCookie(`gumshop_token_${cleanSlug}`, '', -1);
        }
    }
}

export function isTestStore(s) {
    if (!s) return true;
    const id = String(s.id || '').toLowerCase();
    const user = String(s.username || s.slug || '').toLowerCase();
    const name = String(s.name || '').toLowerCase();
    return id.includes('test') || user.includes('test') || name.includes('test') ||
           id.startsWith('store_m2_hp_') || user.startsWith('m2-hp-') ||
           id.startsWith('system_') || user.startsWith('system-');
}

function normalizeStoreSlug(raw) {
    return String(raw || '').toLowerCase().trim().replace(/^store_/, '').replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Deduplicate stores by canonical id and slug while filtering out test,
 * deleted, and archived entries so renamed/cached copies cannot double up.
 */
export function normalizeStoresList(rawStores = []) {
    if (!Array.isArray(rawStores)) return [];
    const seenIds = new Set();
    const seenSlugs = new Set();
    const result = [];

    for (const s of rawStores) {
        if (!s || isTestStore(s)) continue;
        const status = String(s.status || '').toLowerCase();
        if (status === 'archived' || status === 'deleted') continue;

        const slug = normalizeStoreSlug(s.username || s.slug || s.name || s.id);
        const canonicalId = String(s.id || (slug ? `store_${slug}` : '')).trim();
        const idKey = canonicalId.toLowerCase();

        if (!slug || !idKey) continue;
        if (isStoreDeleted(slug) || isStoreDeleted(canonicalId)) continue;
        if (seenIds.has(idKey) || seenSlugs.has(slug)) continue;

        seenIds.add(idKey);
        seenSlugs.add(slug);

        const logo = s.bioProfile?.avatar || s.avatar || s.logo || s.logo_url || (Array.isArray(s.products) && s.products[0]?.image) || '';
        result.push({
            id: canonicalId,
            name: s.name || slug,
            username: slug,
            logo,
            avatar: logo,
            ...(s.theme ? { theme: s.theme } : {}),
            ...(s.status ? { status: s.status } : {}),
            ...(s.gumroadProductUrl ? { gumroadProductUrl: s.gumroadProductUrl } : {}),
            ...(s.bioProfile ? { bioProfile: s.bioProfile } : {})
        });
    }

    return result;
}

/**
 * Reconcile browser localStorage/cookies against authoritative server stores so
 * stale or renamed slugs (e.g. old slug cached before a rename) are evicted.
 */
export function syncLocalStoresCache(serverStores = []) {
    const cleanStores = normalizeStoresList(serverStores);
    if (typeof window === 'undefined') return cleanStores;

    try {
        let prevCached = [];
        try {
            const rawPrev = localStorage.getItem('gumshop_cached_dashboard_stores');
            if (rawPrev) {
                const parsed = JSON.parse(rawPrev);
                if (Array.isArray(parsed)) prevCached = parsed;
            }
        } catch {}

        const bySlug = new Map(cleanStores.map(s => [s.username, s]));
        const byId = new Map(cleanStores.map(s => [s.id.toLowerCase(), s]));

        const resolveRenamedSlug = (oldSlug) => {
            const cleanOld = normalizeStoreSlug(oldSlug);
            if (!cleanOld) return '';
            if (bySlug.has(cleanOld)) return cleanOld;

            const directIdMatch = byId.get(`store_${cleanOld}`);
            if (directIdMatch) return directIdMatch.username;

            const prevEntry = prevCached.find(p => normalizeStoreSlug(p?.username || p?.slug) === cleanOld);
            if (prevEntry?.id) {
                const renamed = byId.get(String(prevEntry.id).toLowerCase());
                if (renamed) return renamed.username;
            }
            return '';
        };

        const slimCache = cleanStores.map(({ id, name, username, logo, avatar, theme, status, gumroadProductUrl }) => ({
            id,
            name,
            username,
            logo,
            avatar,
            ...(theme ? { theme } : {}),
            ...(status ? { status } : {}),
            ...(gumroadProductUrl ? { gumroadProductUrl } : {})
        }));
        localStorage.setItem('gumshop_cached_dashboard_stores', JSON.stringify(slimCache));

        const activeRaw = localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '';
        const cleanActive = normalizeStoreSlug(activeRaw);
        if (cleanActive && !bySlug.has(cleanActive)) {
            const healed = resolveRenamedSlug(cleanActive) || cleanStores[0]?.username || '';
            if (healed) {
                localStorage.setItem('active_store_slug', healed);
                setCookie('active_store_slug', healed, 30);
            } else {
                localStorage.removeItem('active_store_slug');
                setCookie('active_store_slug', '', -1);
            }
        }

        const hpRaw = localStorage.getItem('gumshop_homepage_store') || getCookie('gumshop_homepage_store') || '';
        const cleanHp = normalizeStoreSlug(hpRaw);
        if (cleanHp && !bySlug.has(cleanHp)) {
            const healedHp = resolveRenamedSlug(cleanHp);
            if (healedHp) {
                localStorage.setItem('gumshop_homepage_store', healedHp);
                setCookie('gumshop_homepage_store', healedHp, 30);
            }
        }
    } catch {}

    return cleanStores;
}

/**
 * Update a single saved/renamed store inside cached dashboard stores and keep
 * homepage slug synced if the renamed store was selected as homepage.
 */
export function upsertLocalStoreCache(storePayload, previousSlug = '') {
    if (typeof window === 'undefined' || !storePayload) return;
    try {
        const cleanSlug = normalizeStoreSlug(storePayload.username || storePayload.slug || storePayload.name || storePayload.id);
        const canonicalId = String(storePayload.id || (cleanSlug ? `store_${cleanSlug}` : '')).trim();
        if (!cleanSlug || !canonicalId) return;

        let cachedArr = [];
        try {
            const raw = localStorage.getItem('gumshop_cached_dashboard_stores');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) cachedArr = parsed;
            }
        } catch {}

        const idLower = canonicalId.toLowerCase();
        const prevClean = normalizeStoreSlug(previousSlug);
        const existingIdx = cachedArr.findIndex(s =>
            String(s?.id || '').toLowerCase() === idLower ||
            normalizeStoreSlug(s?.username || s?.slug) === cleanSlug ||
            (prevClean && normalizeStoreSlug(s?.username || s?.slug) === prevClean)
        );
        const oldEntrySlug = existingIdx >= 0 ? normalizeStoreSlug(cachedArr[existingIdx]?.username || cachedArr[existingIdx]?.slug) : prevClean;
        const nextEntry = {
            ...(existingIdx >= 0 ? cachedArr[existingIdx] : {}),
            id: canonicalId,
            name: storePayload.name || cleanSlug,
            username: cleanSlug,
            logo: storePayload.logo || storePayload.avatar || storePayload.bioProfile?.avatar || '',
            avatar: storePayload.avatar || storePayload.logo || storePayload.bioProfile?.avatar || '',
            ...(storePayload.status ? { status: storePayload.status } : {})
        };

        const filtered = cachedArr.filter((s, idx) => idx !== existingIdx && String(s?.id || '').toLowerCase() !== idLower);
        filtered.unshift(nextEntry);
        localStorage.setItem('gumshop_cached_dashboard_stores', JSON.stringify(filtered));

        const hpSlug = normalizeStoreSlug(localStorage.getItem('gumshop_homepage_store') || getCookie('gumshop_homepage_store') || '');
        if (hpSlug && oldEntrySlug && hpSlug === oldEntrySlug && hpSlug !== cleanSlug) {
            localStorage.setItem('gumshop_homepage_store', cleanSlug);
            setCookie('gumshop_homepage_store', cleanSlug, 30);
        }
    } catch {}
}

export function getAllLocalStores() {
    if (typeof window === 'undefined') return [];
    try {
        const found = [];
        const seenSlugs = new Set();
        const seenIds = new Set();

        // 1. Read authoritative cached store objects first (preserve real IDs & renamed slugs)
        try {
            const cachedRaw = localStorage.getItem('gumshop_cached_dashboard_stores');
            if (cachedRaw) {
                const cachedArr = JSON.parse(cachedRaw);
                for (const cs of normalizeStoresList(cachedArr)) {
                    found.push(cs);
                    seenSlugs.add(cs.username);
                    seenIds.add(cs.id.toLowerCase());
                }
            }
        } catch {}

        // 2. Fallback synthesize active_store_slug only if neither its slug nor canonical id exists
        const activeSlug = (localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '').toLowerCase().trim();
        const clean = normalizeStoreSlug(activeSlug);
        const canonicalId = activeSlug.startsWith('store_') ? activeSlug : `store_${clean}`;
        const skipActive = !clean || isTestStore({ id: canonicalId, username: clean, name: clean }) || isStoreDeleted(activeSlug) || isStoreDeleted(clean) || isStoreDeleted(canonicalId);

        if (!skipActive && !seenSlugs.has(clean) && !seenIds.has(canonicalId.toLowerCase())) {
            seenSlugs.add(clean);
            seenIds.add(canonicalId.toLowerCase());
            const isRubber = clean === 'rubber-couch-toys-official-store';
            const isPhantom = clean === 'phantompaws-headless-horseman-pet-costume';

            let cachedStoreData = null;
            try {
                const raw = localStorage.getItem(`cached_store_${clean}`) || localStorage.getItem('active_store_data');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && (parsed.username === clean || parsed.slug === clean || parsed.id === activeSlug)) {
                        cachedStoreData = parsed;
                    }
                }
            } catch {}

            found.push({
                id: canonicalId,
                username: clean,
                name: cachedStoreData?.name || (isRubber ? 'Rubber Couch Toys Official Store' : (isPhantom ? 'PhantomPaws Headless Horseman Pet Costume' : clean)),
                description: cachedStoreData?.description || cachedStoreData?.bio || cachedStoreData?.bioProfile?.tagline || '',
                logo: cachedStoreData?.logo || cachedStoreData?.avatar || (isRubber 
                    ? 'https://theluckylk.com/cdn/shop/files/30kb.webp?crop=center&height=32&v=1792057646&width=32'
                    : (isPhantom ? 'https://cdn.shopify.com/s/files/1/0680/7997/6546/files/1_1c648c33-92f0-4ba2-a0ec-487472836950.png?v=1790669403' : '')),
                avatar: cachedStoreData?.avatar || cachedStoreData?.logo || (isRubber 
                    ? 'https://theluckylk.com/cdn/shop/files/30kb.webp?crop=center&height=32&v=1792057646&width=32'
                    : (isPhantom ? 'https://cdn.shopify.com/s/files/1/0680/7997/6546/files/1_1c648c33-92f0-4ba2-a0ec-487472836950.png?v=1790669403' : '')),
                productsCount: typeof cachedStoreData?.productsCount === 'number' ? cachedStoreData.productsCount : (isRubber ? 174 : (isPhantom ? 1 : 0)),
                bioProfile: cachedStoreData?.bioProfile || null,
                status: 'active'
            });
        }

        return found;
    } catch {
        return [];
    }
}

export function getActiveStoreSync() {
    if (typeof window === 'undefined') return null;
    try {
        let activeSlug = (localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '').toLowerCase().trim();
        if (!activeSlug || isStoreDeleted(activeSlug) || isStoreDeleted(`store_${activeSlug}`)) {
            activeSlug = (localStorage.getItem('gumshop_homepage_store') || getCookie('gumshop_homepage_store') || 'rubber-couch-toys-official-store').toLowerCase().trim();
        }

        const storeToken = getStoreGumroadToken(activeSlug);
        const clean = activeSlug.replace(/^store_/, '');
        return {
            id: activeSlug.startsWith('store_') ? activeSlug : `store_${activeSlug}`,
            username: clean,
            name: clean === 'rubber-couch-toys-official-store' ? 'Rubber Couch Toys Official Store' : (clean === 'phantompaws-headless-horseman-pet-costume' ? 'PhantomPaws Headless Horseman Pet Costume' : clean),
            gumroadToken: storeToken
        };
    } catch {
        return null;
    }
}

export async function getActiveStore(user) {
    if (typeof window !== 'undefined') {
        const activeSlug = (localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '').toLowerCase().trim();
        if (activeSlug) {
            // 1. Authoritative: Query fresh server database first
            try {
                const { getStoreByUsername } = await import('./firebaseDb');
                const remoteMatch = await getStoreByUsername(activeSlug);
                if (remoteMatch) {
                    if (!remoteMatch.gumroadToken) {
                        remoteMatch.gumroadToken = getStoreGumroadToken(remoteMatch.username || activeSlug);
                    }
                    return remoteMatch;
                }
            } catch {}

            return getActiveStoreSync();
        }
    }

    if (user?.uid) {
        try {
            const activeSlug = typeof window !== 'undefined' ? (localStorage.getItem('active_store_slug') || '') : '';
            const remoteStore = await getStoreByUserId(user.uid, activeSlug);
            if (remoteStore) {
                if (!remoteStore.gumroadToken) {
                    remoteStore.gumroadToken = getStoreGumroadToken(remoteStore.username || activeSlug);
                }
                return remoteStore;
            }
        } catch {}
    }

    return getActiveStoreSync();
}

export function setActiveStoreSlug(slugOrStore) {
    if (typeof window === 'undefined' || !slugOrStore) return;
    
    const cleanSlug = (typeof slugOrStore === 'object'
        ? (slugOrStore.username || slugOrStore.name || slugOrStore.id || 'shop')
        : String(slugOrStore)
    ).toLowerCase().trim().replace(/^store_/, '').replace(/[^a-z0-9-]+/g, '-');

    if (!cleanSlug || isStoreDeleted(cleanSlug) || isStoreDeleted(`store_${cleanSlug}`)) return;

    // Bedrock Safeguard: If already active, DO NOT wipe storage or re-dispatch event!
    const rawStored = localStorage.getItem('active_store_slug') || getCookie('active_store_slug') || '';
    const currentSlug = rawStored.toLowerCase().trim().replace(/^store_/, '');
    if (currentSlug === cleanSlug) {
        return;
    }

    localStorage.setItem('active_store_slug', cleanSlug);
    setCookie('active_store_slug', cleanSlug, 30);

    // Explicitly wipe legacy store dumps from storage so no stale products can linger
    try {
        localStorage.removeItem('gumshop_active_store');
        localStorage.removeItem('active_store_cache');
        localStorage.removeItem(`cloned_store_${cleanSlug}`);
        localStorage.removeItem(`store_${cleanSlug}`);
        sessionStorage.removeItem(`cloned_store_${cleanSlug}`);
        sessionStorage.removeItem(`store_${cleanSlug}`);
    } catch {}

    window.dispatchEvent(new Event('active_store_changed'));
}

export function getHomepageStoreSlug() {
    if (typeof window === 'undefined') return '';
    try {
        const slug = localStorage.getItem('gumshop_homepage_store') || getCookie('gumshop_homepage_store') || '';
        return slug.toLowerCase().trim();
    } catch {
        return '';
    }
}

export function setHomepageStoreSlug(slugOrStore) {
    if (typeof window === 'undefined' || !slugOrStore) return Promise.resolve();
    const cleanSlug = (typeof slugOrStore === 'object' 
        ? (slugOrStore.username || slugOrStore.name || slugOrStore.id || '') 
        : slugOrStore).toLowerCase().trim().replace(/^store_/, '').replace(/[^a-z0-9-]+/g, '-');
    
    if (!cleanSlug) return Promise.resolve();

    localStorage.setItem('gumshop_homepage_store', cleanSlug);
    setCookie('gumshop_homepage_store', cleanSlug, 30);

    window.dispatchEvent(new Event('homepage_store_changed'));

    // Sync to server API
    return fetch('/api/store/homepage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeSlug: cleanSlug })
    }).catch(() => {});
}

export function getHomepageStoreSync() {
    if (typeof window === 'undefined') return null;
    const slug = getHomepageStoreSlug();
    if (!slug) return null;

    return {
        id: slug.startsWith('store_') ? slug : `store_${slug}`,
        username: slug.replace(/^store_/, ''),
        name: slug.replace(/^store_/, '')
    };
}

export function getHomepageMode() {
    if (typeof window === 'undefined') return 'single';
    try {
        const mode = localStorage.getItem('gumshop_homepage_mode') || getCookie('gumshop_homepage_mode') || 'single';
        return (mode === 'all' || mode === 'custom') ? mode : 'single';
    } catch {
        return 'single';
    }
}

export function getHomepageSelectedStores() {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem('gumshop_homepage_stores') || getCookie('gumshop_homepage_stores') || '';
        if (raw) {
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed.map(s => String(s).toLowerCase().trim().replace(/^store_/, ''));
                }
            } catch {
                const split = raw.split(',').map(s => s.toLowerCase().trim().replace(/^store_/, '')).filter(Boolean);
                if (split.length > 0) return split;
            }
        }
        return ['rubber-couch-toys-official-store', 'phantompaws-headless-horseman-pet-costume'];
    } catch {
        return ['rubber-couch-toys-official-store', 'phantompaws-headless-horseman-pet-costume'];
    }
}

export function setHomepageSelectedStores(storeSlugs) {
    if (typeof window === 'undefined') return Promise.resolve();
    const cleanSlugs = Array.isArray(storeSlugs) 
        ? storeSlugs.map(s => String(s).toLowerCase().trim().replace(/^store_/, '')).filter(Boolean)
        : [];

    const jsonStr = JSON.stringify(cleanSlugs);
    localStorage.setItem('gumshop_homepage_stores', jsonStr);
    setCookie('gumshop_homepage_stores', cleanSlugs.join(','), 30);
    window.dispatchEvent(new Event('homepage_stores_changed'));
    window.dispatchEvent(new Event('homepage_store_changed'));

    return fetch('/api/store/homepage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedStores: cleanSlugs })
    }).catch(() => {});
}

export function setHomepageMode(mode, storeSlug = '', selectedStores = null) {
    if (typeof window === 'undefined') return Promise.resolve();
    const cleanMode = (mode === 'all' || mode === 'custom') ? mode : 'single';
    localStorage.setItem('gumshop_homepage_mode', cleanMode);
    setCookie('gumshop_homepage_mode', cleanMode, 30);

    let cleanSlugs = null;
    if (Array.isArray(selectedStores)) {
        cleanSlugs = selectedStores.map(s => String(s).toLowerCase().trim().replace(/^store_/, '')).filter(Boolean);
        localStorage.setItem('gumshop_homepage_stores', JSON.stringify(cleanSlugs));
        setCookie('gumshop_homepage_stores', cleanSlugs.join(','), 30);
    }

    window.dispatchEvent(new Event('homepage_mode_changed'));
    window.dispatchEvent(new Event('homepage_stores_changed'));
    window.dispatchEvent(new Event('homepage_store_changed'));

    const payload = { mode: cleanMode };
    if (storeSlug) payload.storeSlug = storeSlug;
    if (cleanSlugs) payload.selectedStores = cleanSlugs;

    return fetch('/api/store/homepage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).catch(() => {});
}

