import { cookies } from 'next/headers';
import { safeJsonLd } from '@/lib/sanitize';
import { resolveHomepageStore, PRIMARY_FALLBACK_STORE } from '@/lib/serverDb';
import { getAllProductsWithStores, getFastCatalogProducts, toCatalogCardProduct } from '@/lib/db/products';
import HomeClient from './HomeClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const title = 'GumShop.online — The Best E-Commerce Store for Best Deals & Viral Products';
    const description = 'Shop trending gifts, gel blasters, squishy crafts, and curated creator merch. Fast 3-7 day US & tracked worldwide delivery (FREE $50+), 30-day returns, and secure Gumroad checkout.';

    return {
        title,
        description,
        alternates: {
            canonical: baseUrl
        },
        openGraph: {
            title,
            description,
            url: baseUrl,
            siteName: 'GumShop.online',
            images: [
                {
                    url: `${baseUrl}/favicon.svg`,
                    width: 800,
                    height: 800,
                    alt: 'GumShop.online'
                }
            ],
            type: 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [`${baseUrl}/favicon.svg`]
        }
    };
}

export default async function HomePage() {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    
    let cookieSlug = '';
    let cookieMode = 'all';
    let selectedStores = [];
    try {
        const cookieStore = await cookies();
        cookieSlug = cookieStore.get('gumshop_homepage_store')?.value || '';
        cookieMode = cookieStore.get('gumshop_homepage_mode')?.value || 'all';
        const rawList = cookieStore.get('gumshop_homepage_stores')?.value || '';
        if (rawList) selectedStores = JSON.parse(rawList);
    } catch {}

    let resolvedStore = PRIMARY_FALLBACK_STORE;
    let products = [];

    if (cookieMode === 'all' && !cookieSlug) {
        // Fast path for default All Shops visitors: single light D1 projection (~110KB vs 3.4MB)
        products = await getFastCatalogProducts().catch(() => []);
    } else if (cookieMode === 'custom' && Array.isArray(selectedStores) && selectedStores.length > 0 && !cookieSlug) {
        const allProds = await getFastCatalogProducts().catch(() => []);
        const allowed = new Set(selectedStores.map(x => String(x).toLowerCase().replace(/^store_/, '')));
        products = allProds.filter(p => allowed.has((p.storeSlug || p.storeId || '').toLowerCase().replace(/^store_/, '')));
    } else {
        const resolved = await resolveHomepageStore(cookieSlug).catch(() => ({
            homepageStore: PRIMARY_FALLBACK_STORE,
            homepageSlug: 'rubber-couch-toys-official-store'
        }));
        resolvedStore = resolved.homepageStore || PRIMARY_FALLBACK_STORE;
        products = resolvedStore?.products || [];
        if (cookieMode === 'all') {
            products = await getAllProductsWithStores().catch(() => products);
        } else if (cookieMode === 'custom' && Array.isArray(selectedStores) && selectedStores.length > 0) {
            const allProds = await getAllProductsWithStores().catch(() => []);
            const allowed = new Set(selectedStores.map(x => String(x).toLowerCase().replace(/^store_/, '')));
            const scoped = allProds.filter(p => allowed.has((p.storeSlug || p.storeId || '').toLowerCase().replace(/^store_/, '')));
            if (scoped.length > 0) products = scoped;
        } else if (products.length === 0) {
            products = await getAllProductsWithStores().catch(() => []);
        }
    }

    const initialStore = cookieMode === 'all'
        ? { name: 'All Shops Marketplace', username: 'marketplace', isMarketplace: true, description: 'Browse verified top-selling products across our creator fleet.' }
        : (cookieMode === 'custom'
            ? { name: 'Combined Stores Showcase', username: 'showcase', isMarketplace: true, description: 'Explore featured products across our selected creator stores with direct merchant checkout.' }
            : resolvedStore);

    // Structured Data: WebSite with SearchAction
    const websiteSchema = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'GumShop.online',
        url: baseUrl,
        inLanguage: 'en-US',
        potentialAction: {
            '@type': 'SearchAction',
            target: `${baseUrl}/shop?search={search_term_string}`,
            'query-input': 'required name=search_term_string'
        }
    };

    // Structured Data: Organization
    const orgSchema = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'GumShop.online',
        url: baseUrl,
        logo: `${baseUrl}/favicon.svg`,
        description: 'Curated US-first creator marketplace & online store with fast USPS/UPS domestic and tracked worldwide shipping.',
        areaServed: ['United States', 'Worldwide']
    };

    // Structured Data: ItemList of Top Active Products
    const itemListSchema = {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        itemListElement: (products || []).slice(0, 12).map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            item: {
                '@type': 'Product',
                name: item.name || item.title,
                image: item.image || (Array.isArray(item.images) && item.images[0]) || `${baseUrl}/favicon.svg`,
                description: item.description?.slice(0, 150) || `${item.name} online at GumShop.`,
                offers: {
                    '@type': 'Offer',
                    price: Number(item.price || 52.99).toFixed(2),
                    priceCurrency: 'USD',
                    availability: 'https://schema.org/InStock',
                    url: `${baseUrl}/product/${encodeURIComponent(item.id)}`
                }
            }
        }))
    };

    // Structured Data: FAQPage for Answer Engine Optimization (Perplexity / ChatGPT Search / AI Overviews)
    const faqSchema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
            {
                '@type': 'Question',
                name: 'How does GumShop verify creators and products?',
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Every creator store and product catalog on GumShop is verified for authentic inventory, transparent pricing, and direct merchant order fulfillment.'
                }
            },
            {
                '@type': 'Question',
                name: 'How does checkout and payment protection work?',
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Orders are processed through dynamic Gumroad checkout sessions with 256-bit SSL encryption, backed by standard 30-day buyer protection.'
                }
            },
            {
                '@type': 'Question',
                name: 'How long does US and worldwide shipping take?',
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Orders dispatch within 24 to 48 hours with full tracking numbers. US delivery arrives in 3 to 7 business days (USPS/UPS), and worldwide delivery arrives in 5 to 12 business days ($4.99 standard, FREE over $50).'
                }
            },
            {
                '@type': 'Question',
                name: 'What is the return and refund policy on GumShop?',
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: 'Refund and cancellation requests are handled directly by the store merchant in accordance with standard customer protection policies and 30-day money-back guarantees.'
                }
            }
        ]
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteSchema) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(orgSchema) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListSchema) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
            />
            <div id="special-deals" className="scroll-mt-24" />
            <div id="catalog" className="scroll-mt-24" />
            <HomeClient
                initialStore={initialStore}
                initialMode={(cookieMode === 'all' || cookieMode === 'custom') ? cookieMode : 'single'}
                initialProducts={(products || []).map(p => (p?._slim ? p : toCatalogCardProduct(p)))}
            />
        </>
    );
}
