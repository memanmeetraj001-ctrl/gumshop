import { getAllProductsWithStores } from '@/lib/db/products';
import { escapeXml, getCanonicalBaseUrl, buildFeedProductFields } from '@/lib/feedUtils';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy';

export const dynamic = 'force-dynamic';
export const revalidate = 3600;

export async function GET() {
    try {
        const baseUrl = getCanonicalBaseUrl();
        const products = await getAllProductsWithStores({ throwOnError: true });

        const xmlItems = products.map(product => {
            const f = buildFeedProductFields(product, baseUrl, { getSeoCopyForProduct });
            const effectivePrice = Number(product.price || 52.99);
            const isFreeShipping = effectivePrice >= 50;
            const usShippingPrice = isFreeShipping ? '0.00 USD' : '4.99 USD';

            return `    <item>
      <g:id>${f.id}</g:id>
      <g:title>${f.title}</g:title>
      <g:description>${f.description}</g:description>
      <g:link>${f.link}</g:link>
      <g:image_link>${f.imageLink}</g:image_link>
      <g:condition>new</g:condition>
      <g:availability>in_stock</g:availability>
      <g:price>${f.regularPrice}</g:price>${f.salePrice ? `\n      <g:sale_price>${f.salePrice}</g:sale_price>` : ''}
      <g:brand>${f.brand}</g:brand>
      <g:google_product_category>${f.googleCategory}</g:google_product_category>
      <g:identifier_exists>no</g:identifier_exists>
      <g:shipping>
        <g:country>US</g:country>
        <g:service>USPS / UPS Tracked Standard</g:service>
        <g:price>${usShippingPrice}</g:price>
        <g:min_handling_time>1</g:min_handling_time>
        <g:max_handling_time>2</g:max_handling_time>
        <g:min_transit_time>3</g:min_transit_time>
        <g:max_transit_time>7</g:max_transit_time>
      </g:shipping>
      <g:shipping>
        <g:country>CA</g:country>
        <g:service>Standard International Tracked</g:service>
        <g:price>${usShippingPrice}</g:price>
        <g:min_handling_time>1</g:min_handling_time>
        <g:max_handling_time>2</g:max_handling_time>
        <g:min_transit_time>5</g:min_transit_time>
        <g:max_transit_time>9</g:max_transit_time>
      </g:shipping>
      <g:shipping>
        <g:country>GB</g:country>
        <g:service>Standard International Tracked</g:service>
        <g:price>${usShippingPrice}</g:price>
        <g:min_handling_time>1</g:min_handling_time>
        <g:max_handling_time>2</g:max_handling_time>
        <g:min_transit_time>5</g:min_transit_time>
        <g:max_transit_time>10</g:max_transit_time>
      </g:shipping>
      <g:shipping>
        <g:country>AU</g:country>
        <g:service>Standard International Tracked</g:service>
        <g:price>${usShippingPrice}</g:price>
        <g:min_handling_time>1</g:min_handling_time>
        <g:max_handling_time>2</g:max_handling_time>
        <g:min_transit_time>6</g:min_transit_time>
        <g:max_transit_time>10</g:max_transit_time>
      </g:shipping>
      <g:custom_label_0>${isFreeShipping ? 'free_us_shipping' : 'standard_us_shipping'}</g:custom_label_0>
    </item>`;
        }).join('\n');

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>GumShop.online Product Catalog Feed</title>
    <link>${baseUrl}</link>
    <description>Curated Creator Marketplace and Verified Viral Products with Direct Checkout</description>
${xmlItems}
  </channel>
</rss>`;

        return new Response(xml, {
            headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
                'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
                'Cloudflare-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
            }
        });
    } catch (err) {
        return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Error</title><description>${escapeXml(err.message)}</description></channel></rss>`, {
            status: 503,
            headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' }
        });
    }
}
