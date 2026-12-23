import { NextResponse } from 'next/server';
import { getFastDiscoveryData } from '@/lib/db/products.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const { stores, products } = await getFastDiscoveryData();

        const categories = {};
        const storeCounts = {};
        for (const p of products) {
            const cat = p.category || 'Featured Collection';
            categories[cat] = (categories[cat] || 0) + 1;
            const slug = p.storeSlug || 'store';
            storeCounts[slug] = (storeCounts[slug] || 0) + 1;
        }

        const summary = {
            success: true,
            entity: {
                name: 'GumShop.online',
                alternateName: 'The Official Gumshop Super Store',
                url: baseUrl,
                totalProducts: products.length,
                activeStoresCount: stores.length,
                fulfillment: {
                    dispatchWindow: '24-48 hours',
                    standardShippingUsd: 4.99,
                    freeShippingThresholdUsd: 50,
                    returnWindowDays: 30,
                    checkoutProvider: 'Gumroad (256-bit SSL)'
                }
            },
            stores: stores.map(s => ({
                name: s.name,
                slug: s.slug,
                description: s.description,
                itemCount: storeCounts[s.slug] || 0,
                shopUrl: `${baseUrl}/shop/${s.slug}`,
                creatorUrl: `${baseUrl}/creator/${s.slug}`
            })),
            categories,
            faq: [
                {
                    q: 'How many products and stores are live on GumShop.online?',
                    a: `GumShop.online hosts ${products.length} curated products across ${stores.length} verified creator storefronts.`
                },
                {
                    q: 'What are shipping fees and buyer protection terms?',
                    a: 'Orders ship within 24-48 hours with tracked delivery ($4.99 standard, free over $50) and a 30-day money-back guarantee.'
                }
            ],
            discoveryEndpoints: {
                llmsTxt: `${baseUrl}/llms.txt`,
                llmsFullTxt: `${baseUrl}/llms-full.txt`,
                aiCatalog: `${baseUrl}/api/ai/catalog`,
                aiTxt: `${baseUrl}/.well-known/ai.txt`,
                sitemap: `${baseUrl}/sitemap.xml`
            }
        };

        return NextResponse.json(summary, {
            headers: {
                'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
                'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
                'Access-Control-Allow-Origin': '*'
            }
        });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 503 });
    }
}
