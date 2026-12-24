import { getSitemapStoreEntries } from '@/lib/db/stores.js';
import { getSitemapProductEntries } from '@/lib/db/products.js';
import { COLLECTIONS } from '@/lib/collections.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export default async function sitemap() {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const now = new Date().toISOString();

    // 1. Static Core Landing Pages & AI Spec Endpoints
    const staticRoutes = [
        {
            url: baseUrl,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 1.0,
        },
        {
            url: `${baseUrl}/shop`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.9,
        },
        {
            url: `${baseUrl}/collections`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.9,
        },
        ...COLLECTIONS.map((col) => ({
            url: `${baseUrl}/collections/${col.slug}`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.85,
        })),
        {
            url: `${baseUrl}/contact`,
            lastModified: now,
            changeFrequency: 'monthly',
            priority: 0.5,
        },
        {
            url: `${baseUrl}/track`,
            lastModified: now,
            changeFrequency: 'monthly',
            priority: 0.5,
        },
        {
            url: `${baseUrl}/llms.txt`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.8,
        },
        {
            url: `${baseUrl}/llms-full.txt`,
            lastModified: now,
            changeFrequency: 'daily',
            priority: 0.7,
        }
    ];

    // 2. Dynamic Public Stores (Stan Store / Creator Bio and Merchant Catalog)
    let storeRoutes = [];
    try {
        const stores = await getSitemapStoreEntries();
        if (Array.isArray(stores)) {
            stores.forEach(s => {
                const slug = s.slug;
                if (!slug || slug.startsWith('_') || slug.includes('test')) return;
                const lastMod = s.createdAt || now;

                // Dedicated Stan Store / Creator Bio
                storeRoutes.push({
                    url: `${baseUrl}/creator/${slug}`,
                    lastModified: lastMod,
                    changeFrequency: 'daily',
                    priority: 0.85,
                });

                // Dedicated Storefront Catalog
                storeRoutes.push({
                    url: `${baseUrl}/shop/${slug}`,
                    lastModified: lastMod,
                    changeFrequency: 'daily',
                    priority: 0.85,
                });
            });
        }
    } catch (e) {
        console.warn('[sitemap] Failed to fetch dynamic stores for sitemap:', e.message);
    }

    // 3. Dynamic Public Products (All 175+ products with stores)
    let productRoutes = [];
    try {
        const products = await getSitemapProductEntries();
        if (Array.isArray(products)) {
            products.forEach(p => {
                if (!p.id || String(p.id).startsWith('_') || p.id?.includes('test')) return;
                const lastMod = p.createdAt || now;
                productRoutes.push({
                    url: `${baseUrl}/product/${encodeURIComponent(p.id)}`,
                    lastModified: lastMod,
                    changeFrequency: 'weekly',
                    priority: 0.8,
                });
            });
        }
    } catch (e) {
        console.warn('[sitemap] Failed to fetch dynamic products for sitemap:', e.message);
    }

    return [...staticRoutes, ...storeRoutes, ...productRoutes];
}
