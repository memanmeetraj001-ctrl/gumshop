import { notFound } from 'next/navigation';
import { getStoreBySlug } from '@/lib/db/stores.js';
import { getFastStoreProducts } from '@/lib/db/products.js';
import ShopClient from '@/app/(public)/shop/[username]/ShopClient';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const RESERVED_ROUTES = new Set([
    'admin',
    'api',
    'cart',
    'checkout',
    'contact',
    'create-store',
    'creator',
    'dashboard',
    'login',
    'orders',
    'policies',
    'product',
    'settings',
    'shop',
    'store',
    'thank-you',
    'track',
    'favicon.ico',
    'robots.txt',
    'sitemap.xml',
    'llms.txt',
    'llms-full.txt'
]);

export async function generateMetadata({ params }) {
    const { username } = await params;
    const cleanSlug = (username || '').toLowerCase().trim();
    if (RESERVED_ROUTES.has(cleanSlug)) return {};

    const store = await getStoreBySlug(cleanSlug);
    if (!store) return {};

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const rawName = String(store.name || cleanSlug).trim();
    const clippedName = rawName.length > 36 ? `${rawName.slice(0, 35).trim()}…` : rawName;
    const title = `${clippedName} — Official Store | GumShop`;
    const description = store.description || `Shop official products from ${store.name}.`;
    const imageUrl = store.logo_url || store.avatar || `${baseUrl}/favicon.svg`;

    return {
        title: { absolute: title },
        description,
        alternates: { canonical: `${baseUrl}/${cleanSlug}` },
        openGraph: {
            title,
            description,
            url: `${baseUrl}/${cleanSlug}`,
            images: [{ url: imageUrl, alt: store.name }]
        }
    };
}

export default async function DirectStorePageRoute({ params }) {
    const { username } = await params;
    const cleanSlug = (username || '').toLowerCase().trim();

    if (RESERVED_ROUTES.has(cleanSlug)) {
        notFound();
    }

    const [store, products] = await Promise.all([
        getStoreBySlug(cleanSlug),
        getFastStoreProducts(cleanSlug)
    ]);
    if (!store) {
        notFound();
    }
    const leanStore = { ...store, products: [] };

    return <ShopClient initialStore={leanStore} initialProducts={products} username={cleanSlug} />;
}
