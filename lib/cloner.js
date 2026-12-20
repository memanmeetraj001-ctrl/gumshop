// lib/cloner.js - Automated E-Commerce Store Cloner
import { normalizeProductPrice } from './importer/priceNormalizer.js';
import { safeFetch } from './security.js';

export async function inspectStoreUrl(storeUrl) {
    if (!storeUrl) throw new Error("Store URL is required");
    let target = storeUrl.trim();
    if (!/^https?:\/\//i.test(target)) target = `https://${target}`;

    const urlObj = new URL(target);
    const origin = urlObj.origin;
    let products = [];
    let storeName = urlObj.hostname.replace(/^www\./, '').split('.')[0];
    storeName = storeName.charAt(0).toUpperCase() + storeName.slice(1);

    // Strategy 1: Check Shopify products.json
    try {
        const shopifyRes = await safeFetch(`${origin}/products.json?limit=50`, { timeoutMs: 6000 });
        if (shopifyRes.ok) {
            const data = await shopifyRes.json();
            if (data.products && Array.isArray(data.products) && data.products.length > 0) {
                products = data.products.map(p => {
                    const variant = p.variants?.[0] || {};
                    const price = normalizeProductPrice(variant.price || p.price || 0, { autoConvert: true });
                    const cost = parseFloat((price * 0.45).toFixed(2));
                    const rawImages = (p.images || []).map(img => img.src).filter(Boolean);
                    const baseVPrice = p.variants && p.variants.length > 0 ? normalizeProductPrice(p.variants[0].price, { autoConvert: true }) : price;
                    const realVariants = (p.variants || []).map(v => {
                        const vPrice = normalizeProductPrice(v.price, { autoConvert: true });
                        const delta = Math.max(0, Math.round((vPrice - baseVPrice) * 100) / 100);
                        return {
                            id: String(v.id || ''),
                            name: v.title || 'Standard',
                            price: vPrice,
                            priceDelta: delta,
                            compareAtPrice: v.compare_at_price ? normalizeProductPrice(v.compare_at_price, { autoConvert: true }) : 0,
                            available: v.available !== false,
                            sku: v.sku || ''
                        };
                    }).filter(v => v.name && v.name !== 'Default Title');

                    const sizeOpt = (p.options || []).find(o => /size|sizing|dimensions|format|edition/i.test(o.name || ''));
                    const extractedSizes = sizeOpt && Array.isArray(sizeOpt.values) && sizeOpt.values.length > 0
                        ? sizeOpt.values.map(val => {
                            const matchedVar = realVariants.find(rv => rv.name.includes(val));
                            return {
                                name: val,
                                priceDelta: matchedVar?.priceDelta || 0,
                                effectivePrice: matchedVar?.price || price
                            };
                        })
                        : (realVariants.length > 0 ? realVariants.map(v => ({
                            id: v.id,
                            name: v.name,
                            sku: v.sku,
                            priceDelta: v.priceDelta,
                            effectivePrice: v.price
                        })) : ((/apparel|clothing|costume|outfit|shirt|jacket|shoes|pants|hoodie|harness|collar|vest|sweater|suit|dress|wear\b/i.test(`${p.title || ''} ${p.product_type || ''}`) && !/toy|gun|blaster|rifle|pistol|launcher|bullet|nerf|ammo|magazine|battery|charger|rc\b|drone|car\b|truck|motor|gadget|knife|blade|tool|electronics|gel\s*ball|rubber/i.test(`${p.title || ''} ${p.product_type || ''}`)) ? [
                            { name: 'Small (S)', priceDelta: 0, effectivePrice: price },
                            { name: 'Medium (M)', priceDelta: 0, effectivePrice: price },
                            { name: 'Large (L)', priceDelta: 0, effectivePrice: price },
                            { name: 'X-Large (XL)', priceDelta: 0, effectivePrice: price }
                        ] : [
                            { name: 'Standard Edition', priceDelta: 0, effectivePrice: price }
                        ]));

                    return {
                        id: `prod_${p.id || Math.random().toString(36).substring(2, 8)}`,
                        title: p.title || 'Untitled Product',
                        slug: p.handle || (p.title || 'item').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                        description: p.body_html ? p.body_html.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim() : '',
                        bodyHtml: p.body_html || '',
                        price: price,
                        compareAtPrice: Math.round(price * 1.35 * 100) / 100,
                        cost_of_goods: cost,
                        inventory_quantity: variant.inventory_quantity || 100,
                        is_active: true,
                        images: rawImages.length > 0 ? rawImages : (p.image?.src ? [p.image.src] : []),
                        image: rawImages[0] || p.image?.src || '',
                        sizes: extractedSizes,
                        variants: realVariants,
                        category: p.product_type || 'General'
                    };
                });
                return {
                    platform: 'Shopify',
                    storeName,
                    origin,
                    productCount: products.length,
                    products
                };
            }
        }
    } catch (e) {
        // Fallback to HTML scraping
    }

    // Strategy 2: HTML Scraping for meta tags & JSON-LD
    try {
        const pageRes = await safeFetch(origin, { timeoutMs: 6000 });
        if (pageRes.ok) {
            const html = await pageRes.text();
            // Match title
            const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            if (titleMatch && titleMatch[1]) {
                storeName = titleMatch[1].split(/[-|]/)[0].trim();
            }

            // Match JSON-LD Schema
            const jsonLdMatches = html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi);
            for (const match of jsonLdMatches) {
                try {
                    const parsed = JSON.parse(match[1]);
                    const items = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed]);
                    for (const item of items) {
                        if (item['@type'] === 'Product') {
                            const price = normalizeProductPrice(item.offers?.price || item.offers?.[0]?.price || 39.99, { autoConvert: true });
                            const itemReviews = Array.isArray(item.review) ? item.review : (item.review ? [item.review] : (Array.isArray(item.reviews) ? item.reviews : (item.reviews ? [item.reviews] : [])));
                            const parsedReviews = itemReviews.map(r => {
                                const author = typeof r.author === 'string' ? r.author : (r.author?.name || 'Customer');
                                const body = r.reviewBody || r.description || r.comment || r.review || '';
                                return {
                                    user: { name: author },
                                    author,
                                    name: author,
                                    userName: author,
                                    rating: Number(r.reviewRating?.ratingValue || r.rating || 5),
                                    review: body,
                                    comment: body,
                                    text: body,
                                    date: r.datePublished ? new Date(r.datePublished).toLocaleDateString() : 'Recent',
                                    badge: 'Verified Purchase'
                                };
                            }).filter(r => Boolean(r.comment || r.review));

                            products.push({
                                id: `prod_${Math.random().toString(36).substring(2, 8)}`,
                                title: item.name || 'Featured Product',
                                slug: (item.name || 'product').toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
                                description: item.description || '',
                                price: price,
                                cost_of_goods: parseFloat((price * 0.45).toFixed(2)),
                                inventory_quantity: 100,
                                is_active: true,
                                images: Array.isArray(item.image) ? item.image : (item.image ? [item.image] : []),
                                reviews: parsedReviews,
                                rating: parsedReviews,
                                category: 'General'
                            });
                        }
                    }
                } catch {}
            }
        }
    } catch {}

    // Do not fabricate placeholder products if none could be extracted

    return {
        platform: products.length > 2 ? 'Direct Scraped' : 'Custom E-Commerce',
        storeName,
        origin,
        productCount: products.length,
        products
    };
}
