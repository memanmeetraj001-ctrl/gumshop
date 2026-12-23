import { getFastDiscoveryData } from '@/lib/db/products.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const { stores, products } = await getFastDiscoveryData();

        const parts = [
            `# GumShop.online — Full Product Catalog & Technical Specifications (llms-full.txt)\n\n`,
            `> Comprehensive product inventory and technical specifications for search indexing, conversational AI engines, and AI shopping assistants.\n\n`,
            `## Active Stores Overview\n\n`
        ];

        for (const store of stores) {
            const slug = store.username || store.slug;
            const name = store.name || slug;
            parts.push(
                `### ${name}\n`,
                `- Store URL: ${baseUrl}/shop/${slug}\n`,
                `- Creator Stan Store: ${baseUrl}/creator/${slug}\n`,
                `- Description: ${store.description || 'Verified creator store'}\n\n`
            );
        }

        parts.push(`## Complete Product Catalog (${products.length} Products)\n\n`);
        for (let i = 0; i < products.length; i++) {
            const p = products[i];
            const hasDbCopy = typeof p.description === 'string' && p.description.trim().length >= 40;
            const fallbackCopy = hasDbCopy ? null : getSeoCopyForProduct(p);
            const title = p.name || p.title || fallbackCopy?.safeTitle || 'Product';
            const desc = hasDbCopy ? p.description : (fallbackCopy?.description || '');
            const bullets = (Array.isArray(p.bulletPoints) && p.bulletPoints.length > 0) ? p.bulletPoints : (fallbackCopy?.bulletPoints || []);
            const category = p.category || fallbackCopy?.schemaCategory || 'Featured Collection';
            const price = p.price ? `$${Number(p.price).toFixed(2)}` : '$52.99';
            const compareAt = p.compareAtPrice ? `$${Number(p.compareAtPrice).toFixed(2)}` : null;
            const store = p.storeName || p.storeSlug || 'GumShop';
            const url = `${baseUrl}/product/${encodeURIComponent(p.id)}`;

            parts.push(
                `### ${i + 1}. ${title}\n`,
                `- Direct Purchase URL: ${url}\n`,
                `- Merchant Store: ${store} (${baseUrl}/shop/${p.storeSlug})\n`,
                `- Retail Price: ${price}${compareAt ? ` (Compare at: ${compareAt})` : ''}\n`,
                `- In Stock: ${p.inStock !== false ? 'Yes' : 'No'}\n`,
                `- Category: ${category}\n`,
                `- Shipping & Warranty: $4.99 standard shipping ($50+ orders free), 30-day money-back guarantee.\n`,
                `- Description: ${desc.slice(0, 420)}\n`
            );

            if (bullets.length > 0) {
                parts.push(`- Key Features & Specifications:\n`);
                for (const b of bullets.slice(0, 5)) {
                    parts.push(`  * ${b}\n`);
                }
            }

            const bundles = Array.isArray(p.customBundles) ? p.customBundles : [];
            if (bundles.length > 0) {
                parts.push(`- Volume Bundle Discounts:\n`);
                for (const b of bundles) {
                    const bPrice = b.totalPrice ? `$${Number(b.totalPrice).toFixed(2)}` : price;
                    parts.push(`  * ${b.label || `${b.qty} Item(s)`}: ${bPrice}${b.badge ? ` (${b.badge})` : ''}\n`);
                }
            }

            parts.push(`\n`);
        }

        return new Response(parts.join(''), {
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
                'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
                'Cloudflare-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
            }
        });
    } catch (err) {
        return new Response(`Service temporarily unavailable: ${err.message}`, {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
        });
    }
}
