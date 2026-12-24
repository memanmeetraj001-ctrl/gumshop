import { safeJsonLd } from '@/lib/sanitize';
import { cache } from 'react';
import { permanentRedirect } from 'next/navigation';
import { getStoreBySlug } from '@/lib/db/stores.js';
import { getFastStoreProducts } from '@/lib/db/products.js';
import { buildStorefrontMetadata } from '@/lib/seoProductCopy.js';
import ShopClient from './ShopClient';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const getCachedStore = cache(async (slug) => {
    return await getStoreBySlug(slug);
});

const getCachedProducts = cache(async (slug) => {
    return await getFastStoreProducts(slug);
});

export async function generateMetadata({ params, searchParams }) {
    const { username } = await params;
    const sp = await searchParams;
    const page = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const store = await getCachedStore(username);
    const products = store ? await getCachedProducts(store.username || username) : [];
    return buildStorefrontMetadata({ store, products, username, page, routePrefix: 'shop' });
}

export default async function StoreShopPage({ params, searchParams }) {
    const { username } = await params;
    const sp = await searchParams;
    const currentPage = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const initialCategory = sp?.category || 'All';
    const store = await getCachedStore(username);

    if (store?.username && username.toLowerCase() !== store.username.toLowerCase()) {
        permanentRedirect(`/shop/${encodeURIComponent(store.username)}`);
    }

    const canonicalSlug = store?.username || username;
    const products = store ? await getCachedProducts(canonicalSlug) : [];
    const leanStore = store ? { ...store, products: [] } : null;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    let jsonLdSchemas = [];

    if (store) {
        const storeUrl = `${baseUrl}/shop/${encodeURIComponent(canonicalSlug)}`;
        
        // 1. schema.org/OnlineStore
        const storeSchema = {
            '@context': 'https://schema.org',
            '@type': 'OnlineStore',
            name: store.name,
            url: storeUrl,
            description: store.description || `Official store for ${store.name}.`,
            image: store.logo_url || store.avatar || `${baseUrl}/favicon.svg`,
            priceRange: '$$',
            paymentAccepted: 'Credit Card, Debit Card, PayPal, Apple Pay, Google Pay',
            hasMerchantReturnPolicy: {
                '@type': 'MerchantReturnPolicy',
                applicableCountry: 'US',
                returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
                merchantReturnDays: 30,
                returnMethod: 'https://schema.org/ReturnByMail',
                returnFees: 'https://schema.org/FreeReturn'
            }
        };

        // 2. schema.org/CollectionPage with ItemList
        const collectionSchema = {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "name": `${store.name} Products Catalog`,
            "url": storeUrl,
            "mainEntity": {
                "@type": "ItemList",
                "itemListElement": products.slice(0, 20).map((p, idx) => ({
                    "@type": "ListItem",
                    "position": idx + 1,
                    "url": `${baseUrl}/product/${p.id}`,
                    "name": p.name
                }))
            }
        };

        // 3. schema.org/BreadcrumbList
        const breadcrumbSchema = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": 1,
                    "name": "Home",
                    "item": baseUrl
                },
                {
                    "@type": "ListItem",
                    "position": 2,
                    "name": store.name,
                    "item": storeUrl
                }
            ]
        };

        jsonLdSchemas = [storeSchema, collectionSchema, breadcrumbSchema];
    }

    return (
        <>
            {jsonLdSchemas.map((schema, index) => (
                <script
                    key={index}
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
                />
            ))}
            <ShopClient
                initialStore={leanStore}
                initialProducts={products}
                username={username}
                currentPage={currentPage}
                initialCategory={initialCategory}
            />
        </>
    );
}