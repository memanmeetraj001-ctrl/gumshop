import { getFastDiscoveryData } from '@/lib/db/products.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const { stores, products } = await getFastDiscoveryData();

    let md = `# GumShop.online — Curated Creator Marketplace & Viral Products\n\n`;
    md += `> Curated creator marketplace offering verified viral products, toys, accessories, and creator storefronts with direct Gumroad merchant checkout.\n\n`;

    md += `## Active Creator Stores\n\n`;
    for (const store of stores) {
        const slug = store.username || store.slug;
        const name = store.name || slug;
        const desc = store.description || 'Official creator store.';
        md += `- [${name}](${baseUrl}/shop/${slug}): ${desc} (Stan Store: ${baseUrl}/creator/${slug})\n`;
    }

    md += `\n## Category Directory\n\n`;
    const categoriesMap = new Map();
    for (const p of products) {
        const cat = p.category || 'Featured Collection';
        categoriesMap.set(cat, (categoriesMap.get(cat) || 0) + 1);
    }
    for (const [cat, count] of categoriesMap.entries()) {
        md += `- [${cat} (${count} items)](${baseUrl}/shop?category=${encodeURIComponent(cat)})\n`;
    }

    md += `\n## Featured Products Across All Stores\n\n`;
    // Balanced round-robin selection across stores so every storefront is represented
    const byStore = new Map();
    for (const p of products) {
        const sKey = p.storeSlug || p.storeName || 'gumshop';
        if (!byStore.has(sKey)) byStore.set(sKey, []);
        byStore.get(sKey).push(p);
    }
    const storeQueues = Array.from(byStore.values());
    const featured = [];
    for (let idx = 0; featured.length < 36; idx++) {
        let addedAny = false;
        for (const q of storeQueues) {
            if (q[idx] && featured.length < 36) {
                featured.push(q[idx]);
                addedAny = true;
            }
        }
        if (!addedAny) break;
    }

    for (const p of featured) {
        const seoCopy = getSeoCopyForProduct(p);
        const price = p.price ? `$${Number(p.price).toFixed(2)}` : 'Check site';
        const store = p.storeName || p.storeSlug || 'GumShop';
        md += `- [${seoCopy.safeTitle}](${baseUrl}/product/${encodeURIComponent(p.id)}): ${price} — Sold by ${store}. ${seoCopy.shortMetaDescription}\n`;
    }

    md += `\n## Full Catalog & Machine Discovery\n\n`;
    md += `- [Full ${products.length} Product Catalog Specification](${baseUrl}/llms-full.txt): Complete product specifications, bundle tiers, and package contents.\n`;
    md += `- [AI Discovery Manifest](${baseUrl}/.well-known/ai.txt): Standard discovery pointer for AI search and answer engines.\n`;
    md += `- [Marketplace AI Summary JSON](${baseUrl}/api/ai/summary): Structured entity facts, guarantees, and category stats.\n`;
    md += `- [Machine-Readable AI Catalog Endpoint](${baseUrl}/api/ai/catalog): High-speed JSON product catalog for automated AI shopping agents.\n`;
    md += `- [XML Sitemap](${baseUrl}/sitemap.xml): Complete URL index for search engine crawlers.\n\n`;

    md += `## Buyer Guarantees & Checkout Protection\n\n`;
    md += `- **Direct Merchant Checkout**: Secured by Gumroad with 256-bit SSL encryption.\n`;
    md += `- **Satisfaction Guarantee**: 30-day risk-free money-back guarantee on all eligible purchases.\n`;
    md += `- **Fast US & Worldwide Shipping**: Tracked US delivery in 3-7 business days (USPS/UPS) and worldwide delivery in 5-12 business days ($4.99 standard, FREE on orders over $50).\n`;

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
