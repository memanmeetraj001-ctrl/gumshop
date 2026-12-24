import { cache } from 'react';
import { permanentRedirect } from 'next/navigation';
import { getStoreBySlug } from '@/lib/db/stores.js';
import { getFastStoreProducts, getProductById } from '@/lib/db/products.js';
import { buildStorefrontMetadata } from '@/lib/seoProductCopy.js';
import CreatorClient from './CreatorClient';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const getCachedStore = cache(async (slug) => {
    return await getStoreBySlug(slug);
});

const getCachedProducts = cache(async (slug) => {
    return await getFastStoreProducts(slug);
});

export async function generateMetadata({ params }) {
    const { username } = await params;
    const store = await getCachedStore(username);
    const products = store ? await getCachedProducts(store.username || username) : [];
    return buildStorefrontMetadata({ store, products, username, page: 1, routePrefix: 'creator' });
}

export default async function CreatorBioPage({ params }) {
    let username = '';
    let store = null;
    let products = [];

    try {
        const resolvedParams = await params;
        username = resolvedParams?.username || '';
        store = await getCachedStore(username);
    } catch (err) {
        console.error('[CreatorBioPage] Store lookup notice:', err.message);
    }

    // Must run outside try/catch so Next.js NEXT_REDIRECT signal is not swallowed
    if (store?.username && username.toLowerCase() !== store.username.toLowerCase()) {
        permanentRedirect(`/creator/${encodeURIComponent(store.username)}`);
    }

    const canonicalSlug = store?.username || username;

    try {
        products = store ? await getCachedProducts(canonicalSlug) : [];

        // Hydrate full options/gallery only for single-product spotlight stores (1 row)
        if (store && (store.singleProductStore || products.length === 1) && products[0]?.id) {
            const heroFull = await getProductById(products[0].id);
            if (heroFull) {
                products = [heroFull, ...products.slice(1)];
            }
        }
    } catch (err) {
        console.error('[CreatorBioPage] Resolution notice:', err.message);
    }

    // De-duplicate products payload: initialProducts is the authoritative array,
    // so omit store.products from initialStore to keep React Server Component Flight stream ultra-lean (<150KB)
    const leanStore = store ? { ...store, products: [] } : null;

    return (
        <CreatorClient
            initialStore={leanStore}
            initialProducts={products}
            username={canonicalSlug}
        />
    );
}
