import { safeJsonLd } from '@/lib/sanitize';
import { cache } from 'react';
import { getStoreBySlug } from '@/lib/db/stores.js';
import { getFastStoreProducts } from '@/lib/db/products.js';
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
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    if (!store) {
        return {
            title: { absolute: `Store Not Found | GumShop.online` },
            description: `The requested creator or merchant store could not be found.`
        };
    }

    const pageSuffix = page > 1 ? ` — Page ${page}` : '';
    const rawName = String(store.name || username).trim();
    const clippedName = rawName.length > 34 ? `${rawName.slice(0, 33).trim()}…` : rawName;
    const title = `${clippedName}${pageSuffix} — Store | GumShop`;
    const description = store.description 
        ? `${store.description.slice(0, 150)}... Browse verified products with fast delivery, buyer protection, and direct Gumroad checkout.`
        : `Shop official products from ${store.name}. Verified authentic quality and secure checkout.`;

    const imageUrl = store.logo_url || store.avatar || `${baseUrl}/favicon.svg`;
    const canonical = page > 1
        ? `${baseUrl}/shop/${encodeURIComponent(username)}?page=${page}`
        : `${baseUrl}/shop/${encodeURIComponent(username)}`;

    return {
        title: { absolute: title },
        description,
        alternates: {
            canonical
        },
        openGraph: {
            title,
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
            type: 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [imageUrl]
        }
    };
}

export default async function StoreShopPage({ params, searchParams }) {
    const { username } = await params;
    const sp = await searchParams;
    const currentPage = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const initialCategory = sp?.category || 'All';
    const [store, products] = await Promise.all([
        getCachedStore(username),
        getCachedProducts(username)
    ]);
    const leanStore = store ? { ...store, products: [] } : null;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    let jsonLdSchemas = [];

    if (store) {
        const storeUrl = `${baseUrl}/shop/${encodeURIComponent(username)}`;
        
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