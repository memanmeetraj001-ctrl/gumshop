import { getAllProductsWithStores } from '@/lib/db/products';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

function escapeXml(unsafe) {
    if (!unsafe) return '';
    return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function sanitizeForPinterest(text) {
    if (!text) return '';
    return text
        .replace(/Adult Version/gi, 'Pro Edition')
        .replace(/Adult-Type/gi, 'Pro-Grade')
        .replace(/\bAdult\b/gi, 'Pro Edition')
        .replace(/Soft-Bullet Toy Gun/gi, 'Soft-Dart Toy Blaster')
        .replace(/Soft-Bullet Toy Rifle/gi, 'Soft-Dart Foam Blaster')
        .replace(/Soft Bullet Gun/gi, 'Soft Dart Blaster')
        .replace(/Toy Gun/gi, 'Toy Blaster')
        .replace(/Water Gun/gi, 'Water Blaster')
        .replace(/Pistol/gi, 'Sidearm Blaster')
        .replace(/Rifle/gi, 'Sport Blaster')
        .replace(/Sniper/gi, 'Precision Blaster')
        .replace(/\bGun\b/gi, 'Blaster')
        .replace(/\bGuns\b/gi, 'Blasters');
}

export async function GET() {
    try {
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
        const products = await getAllProductsWithStores().catch(() => []);

        const xmlItems = products.map(product => {
            const rawId = String(product.id || 'prod_default');
            const title = escapeXml(sanitizeForPinterest(product.name || product.title || 'Product').slice(0, 150));
            const rawDesc = sanitizeForPinterest(
                (product.description || `${title} available at GumShop with fast delivery and buyer protection.`)
                    .replace(/<[^>]*>?/gm, '')
            );
            const description = escapeXml(rawDesc.slice(0, 5000));
            const link = `${baseUrl}/product/${encodeURIComponent(product.id)}?utm_source=pinterest&amp;utm_medium=organic_catalog`;
            const imageLink = product.image || (Array.isArray(product.images) && product.images[0]) || `${baseUrl}/favicon.svg`;
            const price = `${Number(product.price || 52.99).toFixed(2)} USD`;
            const brand = escapeXml((product.storeName || 'GumShop').slice(0, 70));

            return `    <item>
      <g:id>${escapeXml(rawId)}</g:id>
      <g:title>${title}</g:title>
      <g:description>${description}</g:description>
      <g:link>${link}</g:link>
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
