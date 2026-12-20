// Server-Side Vault for Sensitive API Tokens (backed by Supabase PostgreSQL)
// Ensures access tokens survive Worker restarts and are NEVER exposed to client bundles.

globalThis.__gumshop_store_vault_tokens = globalThis.__gumshop_store_vault_tokens || new Map();
let memoryVaultToken = process.env.GUMROAD_ACCESS_TOKEN || '';

function getStoreKeyVariations(key) {
    if (!key || typeof key !== 'string') return [];
    const raw = key.toLowerCase().trim();
    const clean = raw.replace(/^store_/, '');
    const vHyphen = clean.replace(/_/g, '-');
    const vUnderscore = clean.replace(/-/g, '_');
    return Array.from(new Set([clean, vHyphen, vUnderscore, raw, `store_${vHyphen}`, `store_${vUnderscore}`]));
}

function normalizeStoreKey(key) {
    if (!key || typeof key !== 'string') return '';
    return key.toLowerCase().replace(/^store_/, '').trim();
}

export async function getServerGumroadToken(storeKey = '') {
    const cleanKey = normalizeStoreKey(storeKey);

    if (cleanKey) {
        const variations = getStoreKeyVariations(storeKey);
        for (const v of variations) {
            if (globalThis.__gumshop_store_vault_tokens.has(v)) {
                return globalThis.__gumshop_store_vault_tokens.get(v);
            }
        }

        try {
            const { serverGetStore } = await import('./serverDb.js');
            const dbStore = await serverGetStore(cleanKey);
            const sToken = (dbStore?.gumroadToken || dbStore?.gumroad_token || '').trim();
            if (sToken) {
                for (const v of variations) {
                    globalThis.__gumshop_store_vault_tokens.set(v, sToken);
                }
                return sToken;
            }
        } catch {}

        return '';
    }

    if (process.env.GUMROAD_ACCESS_TOKEN && process.env.GUMROAD_ACCESS_TOKEN.trim()) {
        return process.env.GUMROAD_ACCESS_TOKEN.trim();
    }

    if (memoryVaultToken && memoryVaultToken.trim()) {
        return memoryVaultToken.trim();
    }

    return '';
}

export async function setServerGumroadToken(token, storeKey = '') {
    const cleanToken = (token || '').trim();
    const cleanKey = normalizeStoreKey(storeKey);

    if (cleanKey) {
        const variations = getStoreKeyVariations(storeKey);
        if (cleanToken) {
            for (const v of variations) {
                globalThis.__gumshop_store_vault_tokens.set(v, cleanToken);
            }
        } else {
            for (const v of variations) {
                globalThis.__gumshop_store_vault_tokens.delete(v);
            }
        }

        // Persist to Supabase store record so it survives Worker restarts & isolate eviction
        try {
            const { updateStore } = await import('./db/stores.js');
            await updateStore(cleanKey, {
                gumroadToken: cleanToken,
                gumroad_token: cleanToken
            });
        } catch (e) {
            console.warn('Server vault Supabase persistence notice:', e?.message || e);
        }

        return true;
    }

    memoryVaultToken = cleanToken;
    return true;
}

export async function clearServerGumroadToken(storeKey = '') {
    return setServerGumroadToken('', storeKey);
}
