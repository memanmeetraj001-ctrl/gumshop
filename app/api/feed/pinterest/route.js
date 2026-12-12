import { getAllProductsWithStores } from '@/lib/db/products';
import {
    escapeXml,
    formatMerchantId,
    sanitizeForCommercePolicy,
    getCanonicalBaseUrl,
    resolveAbsoluteMediaUrl
} from '@/lib/feedUtils';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = getCanonicalBaseUrl();
        const products = await getAllProductsWithStores().catch(() => []);

        const xmlItems = products.map(product => {
            const id = escapeXml(formatMerchantId(product.id));
            const rawTitle = sanitizeForCommercePolicy(product.name || product.title || 'Product');
            const title = escapeXml(rawTitle.slice(0, 150));
            const rawDesc = sanitizeForCommercePolicy(
                (product.description || `${rawTitle} available at GumShop with fast delivery and buyer protection.`)
                    .replace(/<[^>]*>?/gm, '')
            );
            const description = escapeXml(rawDesc.slice(0, 5000));
            const link = `${baseUrl}/product/${encodeURIComponent(product.id)}?utm_source=pinterest&utm_medium=organic_catalog`;
            const imageLink = resolveAbsoluteMediaUrl(
                product.image || (Array.isArray(product.images) && product.images[0]),
                baseUrl
            );
            const price = `${Number(product.price || 52.99).toFixed(2)} USD`;
            const brand = escapeXml((product.storeName || 'GumShop').slice(0, 70));

            return `    <item>
      <g:id>${id}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imageLink)}</g:image_link>
      <g:price>${price}</g:price>
      <g:availability>in stock</g:availability>
      <g:condition>new</g:condition>
      <g:brand>${brand}</g:brand>
      <g:google_product_category>Toys &amp; Games &gt; Toys &gt; Sports &amp; Outdoor Play Toys</g:google_product_category>
    </item>`;
        }).join('\n');

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>GumShop Pinterest Catalog</title>
    <link>${baseUrl}</link>
    <description>Curated Creator Marketplace and Viral Products for Pinterest Shopping</description>
${xmlItems}
  </channel>
</rss>`;

        return new Response(xml, {
            headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400'
            }
        });
    } catch (err) {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Error</title><description>${escapeXml(err.message)}</description></channel></rss>`, {
            status: 500,
            headers: { 'Content-Type': 'application/xml; charset=utf-8' }
        });
    }
}
