import { cache } from 'react';
import { getStoreBySlug } from '@/lib/db/stores.js';
import { getFastStoreProducts, getProductById } from '@/lib/db/products.js';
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
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    if (!store) {
        return {
            title: { absolute: 'Creator Not Found | GumShop.online' },
            description: 'The requested creator bio page could not be found.'
        };
    }

    const rawName = String(store.name || username).trim();
    const clippedName = rawName.length > 36 ? `${rawName.slice(0, 35).trim()}…` : rawName;
    const serpTitle = `${clippedName} — Creator Store | GumShop`;
    const description = store.description
        ? `${store.description.slice(0, 150)}... Browse verified links, digital downloads, and viral products with direct checkout.`
        : `Official creator bio and verified product showcase for ${store.name}.`;

    const imageUrl = store.logo_url || store.avatar || `${baseUrl}/favicon.svg`;
    const canonical = `${baseUrl}/creator/${encodeURIComponent(username)}`;

    return {
        title: { absolute: serpTitle },
        description,
        alternates: {
            canonical
        },
        openGraph: {
            title: serpTitle,
            description,
            url: canonical,
            siteName: 'GumShop.online',
            images: [
                {
                    url: imageUrl,
                    width: 600,
                    height: 600,
                    alt: store.name
                }
            ],
            type: 'profile'
        },
        twitter: {
            card: 'summary_large_image',
            title: serpTitle,
            description,
            images: [imageUrl]
        }
    };
}

export default async function CreatorBioPage({ params }) {
    let username = '';
    let store = null;
    let products = [];

    try {
        const resolvedParams = await params;
        username = resolvedParams?.username || '';
        const [resolvedStore, resolvedProducts] = await Promise.all([
            getCachedStore(username),
            getCachedProducts(username)
        ]);
        store = resolvedStore;
        products = store ? resolvedProducts : [];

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
            username={username}
        />
    );
}
