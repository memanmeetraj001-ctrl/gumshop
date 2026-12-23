import { NextResponse } from 'next/server';
import { getFastDiscoveryData } from '@/lib/db/products.js';
import { getCanonicalBaseUrl, resolveAbsoluteMediaUrl } from '@/lib/feedUtils.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = getCanonicalBaseUrl();
        const { stores, products } = await getFastDiscoveryData();

        const catalog = {
            success: true,
            site: {
                name: 'GumShop.online',
                url: baseUrl,
                description: 'Curated creator marketplace with verified direct merchant checkout powered by Gumroad.',
                guarantee: '30-day risk-free money-back guarantee, SSL encrypted direct merchant checkout.',
                shipping: {
                    freeThreshold: 50,
                    standardFee: 4.99,
                    expressFee: 9.99
                }
            },
            stores: (stores || []).map(s => ({
                id: s.id,
                name: s.name,
                slug: s.username || s.slug,
                description: s.description,
                shopUrl: `${baseUrl}/shop/${s.username || s.slug}`,
                creatorUrl: `${baseUrl}/creator/${s.username || s.slug}`,
                themeColor: s.themeColor
            })),
            totalProducts: (products || []).length,
            products: (products || []).map(p => {
                const hasDbCopy = typeof p.description === 'string' && p.description.trim().length >= 40;
                const fallbackCopy = hasDbCopy ? null : getSeoCopyForProduct(p);
                const realReviews = Array.isArray(p.reviews) && p.reviews.length > 0 ? p.reviews : [];
                const avgRating = realReviews.length > 0
                    ? Number((realReviews.reduce((s, r) => s + (Number(r.rating) || 5), 0) / realReviews.length).toFixed(1))
                    : null;

                return {
                    id: p.id,
                    sku: p.sku || p.id,
                    name: p.name || p.title || fallbackCopy?.safeTitle || 'Product',
                    description: hasDbCopy ? p.description : (fallbackCopy?.description || ''),
                    price: Number(p.price || 52.99),
                    compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
                    currency: 'USD',
                    category: p.category || fallbackCopy?.schemaCategory || 'Featured Collection',
                    brand: p.storeName || p.storeSlug || 'GumShop',
                    inStock: p.inStock !== false,
                    productUrl: `${baseUrl}/product/${encodeURIComponent(p.id)}`,
                    storeName: p.storeName || p.storeSlug,
                    storeSlug: p.storeSlug,
                    image: resolveAbsoluteMediaUrl(p.image || (Array.isArray(p.images) && p.images[0]), baseUrl),
                    features: (Array.isArray(p.bulletPoints) && p.bulletPoints.length > 0) ? p.bulletPoints : (fallbackCopy?.bulletPoints || []),
                    rating: avgRating ? { ratingValue: avgRating, reviewCount: realReviews.length } : null,
                    shipping: { standardFee: 4.99, expressFee: 9.99, freeOver: 50 },
                    returnPolicy: '30-day risk-free money-back guarantee',
                    bundles: Array.isArray(p.customBundles) ? p.customBundles.map(b => ({
                        quantity: b.qty,
                        totalPrice: Number(b.totalPrice),
                        pricePerUnit: Number(b.pricePerUnit),
                        label: b.label,
                        badge: b.badge
                    })) : []
                };
            })
        };

        return NextResponse.json(catalog, {
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
                'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
                'Cloudflare-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
                'Access-Control-Allow-Origin': '*'
            }
        });
    } catch (err) {
        const status = err?.status === 402 || err?.status >= 500 ? 503 : 500;
        return NextResponse.json({ success: false, error: err.message }, { status, headers: { 'Cache-Control': 'no-store' } });
    }
}
