import { getAllStores } from '@/lib/db/stores.js';
import { getAllProductsWithStores } from '@/lib/db/products.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const [stores, products] = await Promise.all([
            getAllStores({ throwOnError: true }),
            getAllProductsWithStores({ throwOnError: true })
        ]);

    let md = `# GumShop.online — Full Product Catalog & Technical Specifications (llms-full.txt)\n\n`;
    md += `> Comprehensive product inventory and technical specifications for search indexing, conversational AI engines, and AI shopping assistants.\n\n`;

    md += `## Active Stores Overview\n\n`;
    for (const store of stores) {
        const slug = store.username || store.slug;
        const name = store.name || slug;
        md += `### ${name}\n`;
        md += `- Store URL: ${baseUrl}/shop/${slug}\n`;
        md += `- Creator Stan Store: ${baseUrl}/creator/${slug}\n`;
        md += `- Description: ${store.description || 'Verified creator store'}\n\n`;
    }

    md += `## Complete Product Catalog (${products.length} Products)\n\n`;
    for (let i = 0; i < products.length; i++) {
        const p = products[i];
        const seoCopy = getSeoCopyForProduct(p);
        const title = seoCopy.safeTitle;
        const price = p.price ? `$${Number(p.price).toFixed(2)}` : '$52.99';
        const compareAt = p.compareAtPrice ? `$${Number(p.compareAtPrice).toFixed(2)}` : null;
        const store = p.storeName || p.storeSlug || 'GumShop';
        const url = `${baseUrl}/product/${encodeURIComponent(p.id)}`;

        md += `### ${i + 1}. ${title}\n`;
        md += `- Direct Purchase URL: ${url}\n`;
        md += `- Merchant Store: ${store} (${baseUrl}/shop/${p.storeSlug})\n`;
        md += `- Retail Price: ${price}${compareAt ? ` (Compare at: ${compareAt})` : ''}\n`;
        md += `- In Stock: ${p.inStock !== false ? 'Yes' : 'No'}\n`;
        md += `- Category: ${seoCopy.schemaCategory}\n`;
        md += `- Shipping & Warranty: $4.99 standard shipping ($50+ orders free), 30-day money-back guarantee.\n`;
        md += `- Description: ${seoCopy.description.slice(0, 420)}\n`;

        const bullets = seoCopy.bulletPoints;
        if (bullets.length > 0) {
            md += `- Key Features & Specifications:\n`;
            for (const b of bullets.slice(0, 5)) {
                md += `  * ${b}\n`;
            }
        }

        const bundles = Array.isArray(p.customBundles) ? p.customBundles : [];
        if (bundles.length > 0) {
            md += `- Volume Bundle Discounts:\n`;
            for (const b of bundles) {
                const bPrice = b.totalPrice ? `$${Number(b.totalPrice).toFixed(2)}` : price;
                md += `  * ${b.label || `${b.qty} Item(s)`}: ${bPrice}${b.badge ? ` (${b.badge})` : ''}\n`;
            }
        }

        md += `\n`;
    }

        return new Response(md, {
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
