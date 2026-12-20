/**
 * Shopify Public Endpoint & Catalog Importer (SSRF-Protected)
 */

import { safeFetch } from '../security.js';
import { decodeHtmlEntities, cleanText } from '../textUtils.js';
import { normalizeProductPrice, upgradeShopifyImageUrl, isCleanCatalogProduct } from './priceNormalizer.js';
import { 
    generateContextualBundles, 
    generateBenefitBullets, 
    generateProductFaqs, 
    generateTrustBadges, 
    extractProductNoun 
} from './productEnhancer.js';
import { getSeoCopyForProduct } from '../seoProductCopy.js';

export function isCleanProduct(name, price, image) {
    return isCleanCatalogProduct(name, price, image);
}

export function parseShopifyProducts(rawProducts = [], origin = '', options = {}) {
    const products = [];
    const categoriesSet = new Set();

    if (Array.isArray(rawProducts)) {
        for (const p of rawProducts) {
            const title = (p.title || '').trim();
            const rawVarsList = Array.isArray(p.variants) ? p.variants : [];
            const positiveRawVariants = rawVarsList.filter(v => normalizeProductPrice(v?.price, options) > 0);
            let minVarPrice = 0;
            let baseVariantObj = rawVarsList[0] || {};
            if (positiveRawVariants.length > 0) {
                minVarPrice = Math.min(...positiveRawVariants.map(v => normalizeProductPrice(v.price, options)));
                const minMatch = positiveRawVariants.find(v => Math.abs(normalizeProductPrice(v.price, options) - minVarPrice) < 0.01);
                if (minMatch) baseVariantObj = minMatch;
            }

            // Anchor base product price & compareAtPrice to cheapest authentic variant
            const price = minVarPrice > 0 ? minVarPrice : normalizeProductPrice(baseVariantObj.price, options);
            const rawCompareAt = baseVariantObj.compare_at_price;
            const compareAtPrice = rawCompareAt ? normalizeProductPrice(rawCompareAt, options) : (price > 0 ? Math.round(price * 1.35 * 100) / 100 : 0);

            // Build variant_id -> high-res photo map from images[].variant_ids AND variants[].featured_image
            const variantImageMap = new Map();
            for (const img of (p.images || [])) {
                const upUrl = upgradeShopifyImageUrl(img?.src || '');
                if (!upUrl) continue;
                if (Array.isArray(img.variant_ids)) {
                    for (const vid of img.variant_ids) {
                        if (vid && !variantImageMap.has(String(vid))) {
                            variantImageMap.set(String(vid), upUrl);
                        }
                    }
                }
            }
            for (const rv of rawVarsList) {
                const vid = String(rv?.id || '');
                const feat = upgradeShopifyImageUrl(rv?.featured_image?.src || '');
                if (vid && feat && !variantImageMap.has(vid)) {
                    variantImageMap.set(vid, feat);
                }
            }

            // Upgrade all image URLs to full uncompressed resolution and keep up to 50 unique photos
            const rawImages = (p.images || []).map(img => img?.src).filter(Boolean);
            const mergedImgs = Array.from(new Set([
                ...rawImages.map(img => upgradeShopifyImageUrl(img)).filter(Boolean),
                ...Array.from(variantImageMap.values())
            ]));
            const mainImage = variantImageMap.get(String(baseVariantObj.id || '')) || mergedImgs[0] || upgradeShopifyImageUrl(p.image?.src || '');
            const images = mergedImgs.length > 0 ? mergedImgs : (mainImage ? [mainImage] : []);

            if (!isCleanCatalogProduct(title, price, mainImage)) continue;

            const cat = (p.product_type || '').trim() || 'Featured Collection';
            categoriesSet.add(cat);

            // Extract bullet points from HTML
            const rawHtml = p.body_html || '';
            const bullets = [];
            const liMatches = rawHtml.match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || [];
            for (const li of liMatches) {
                const cleanLi = decodeHtmlEntities(li.replace(/<[^>]+>/g, '').trim());
                if (cleanLi && cleanLi.length < 120) {
                    bullets.push(cleanLi);
                }
            }

            // Normalize all variants using the exact store currency options & anchor base variant first
            const baseAnchorPrice = minVarPrice > 0 ? minVarPrice : price;
            const unsortedVariants = rawVarsList.map(v => {
                const vPrice = normalizeProductPrice(v.price, options);
                const delta = Math.max(0, Math.round((vPrice - baseAnchorPrice) * 100) / 100);
                const vid = String(v.id || '');
                return {
                    id: vid,
                    name: decodeHtmlEntities(v.title || 'Standard'),
                    price: vPrice,
                    priceDelta: delta,
                    compareAtPrice: v.compare_at_price ? normalizeProductPrice(v.compare_at_price, options) : 0,
                    available: v.available !== false,
                    sku: v.sku || '',
                    image: variantImageMap.get(vid) || ''
                };
            }).filter(v => v.name && v.name !== 'Default Title');

            // Ensure a $0-delta base variant sits first so card price === default landing price
            const realVariants = [
                ...unsortedVariants.filter(v => v.priceDelta === 0),
                ...unsortedVariants.filter(v => v.priceDelta > 0)
            ];

            // Extract authentic options (colors, sizes, etc.)
            const rawOptions = (p.options || []).map(opt => {
                const vals = (opt.values || []).map(val => decodeHtmlEntities(val));
                const sortedVals = realVariants.length > 0 && /model|style|edition|version/i.test(opt.name || '')
                    ? [
                        ...vals.filter(val => realVariants.some(rv => rv.priceDelta === 0 && rv.name === val)),
                        ...vals.filter(val => !realVariants.some(rv => rv.priceDelta === 0 && rv.name === val))
                    ]
                    : vals;
                return {
                    name: decodeHtmlEntities(opt.name),
                    values: sortedVals
                };
            }).filter(opt => opt.name && opt.name.toLowerCase() !== 'title');

            const isApparelProduct = /apparel|clothing|costume|outfit|shirt|jacket|shoes|pants|hoodie|harness|collar|vest|sweater|suit|dress|wear\b/i.test(`${title} ${cat}`);
            const isToyOrHardware = /toy|gun|blaster|rifle|pistol|launcher|bullet|nerf|ammo|magazine|battery|charger|rc\b|drone|car\b|truck|motor|gadget|knife|blade|tool|electronics|gel\s*ball|rubber/i.test(`${title} ${cat}`);

            const sizeOpt = (p.options || []).find(o => /size|sizing|dimensions|format|edition/i.test(o.name || ''));
            const extractedSizes = sizeOpt && Array.isArray(sizeOpt.values) && sizeOpt.values.length > 0
                ? sizeOpt.values.map(val => {
                    const matchedVar = realVariants.find(rv => rv.name.includes(decodeHtmlEntities(val)));
                    return {
                        name: decodeHtmlEntities(val),
                        priceDelta: matchedVar?.priceDelta || 0,
                        effectivePrice: matchedVar?.price || price
                    };
                })
                : (realVariants.length > 0 ? realVariants.map(v => ({
                    id: v.id,
                    name: v.name,
                    sku: v.sku,
                    priceDelta: v.priceDelta,
                    effectivePrice: v.price,
                    image: v.image || ''
                })) : (isApparelProduct && !isToyOrHardware ? [
                    { name: 'Small (S)', priceDelta: 0, effectivePrice: price },
                    { name: 'Medium (M)', priceDelta: 0, effectivePrice: price },
                    { name: 'Large (L)', priceDelta: 0, effectivePrice: price },
                    { name: 'X-Large (XL)', priceDelta: 0, effectivePrice: price }
                ] : [
                    { name: 'Standard Edition', priceDelta: 0, effectivePrice: price }
                ]));

            // Generate Contextual Product-Specific Bundles & Rich AI SEO Copy
            const cleanTitle = decodeHtmlEntities(title);
            const customBundles = generateContextualBundles(cleanTitle, price, 'exact');
            const cleanRawDesc = cleanText(rawHtml);
            const seoCopy = getSeoCopyForProduct({
                id: `prod_shp_${p.id || ''}`,
                name: cleanTitle,
                description: cleanRawDesc,
                category: cat,
                price,
                compareAtPrice,
                variants: realVariants,
                options: rawOptions
            });
            const finalBullets = bullets.length > 0 ? bullets.slice(0, 6) : seoCopy.bulletPoints;

            const optionImages = {};
            for (const rv of realVariants) {
                if (rv.name && rv.image) optionImages[rv.name] = rv.image;
            }

            products.push({
                id: `prod_shp_${p.id || Math.random().toString(36).substring(2, 8)}`,
                name: cleanTitle,
                handle: p.handle,
                bodyHtml: rawHtml,
                description: seoCopy.description,
                bullets: finalBullets,
                bulletPoints: finalBullets,
                kicker: 'OFFICIAL RELEASE',
                subtitle: seoCopy.bulletPoints[0] || `Curated ${cat} release with verified quality and tracked shipping.`,
                price: price,
                compareAtPrice: compareAtPrice,
                currency: 'USD',
                sizes: extractedSizes,
                variants: realVariants,
                options: rawOptions,
                optionImages,
                customBundles: customBundles,
                faqs: generateProductFaqs(title),
                badges: generateTrustBadges(),
                reviews: [],
                rating: [],
                category: cat,
                tags: Array.isArray(p.tags) ? p.tags : (typeof p.tags === 'string' ? p.tags.split(',').map(t => t.trim()) : []),
                images: images.slice(0, 50),
                image: mainImage,
                url: `${origin}/products/${p.handle || p.id}`,
                inStock: baseVariantObj.available !== false,
                badge: 'Verified Import',
                sourcePlatform: 'shopify',
                isInstantBuyGumroad: true
            });
        }
    }

    return {
        products,
        categories: Array.from(categoriesSet)
    };
}

export async function importFromShopify(origin, targetPath = '', options = {}) {
    const isSinglePage = options.crawlScope === 'single_page';
    const productMatch = targetPath.match(/\/products\/([a-zA-Z0-9-_]+)/);

    // 1. Single Product URL direct extraction
    if (productMatch) {
        const handle = productMatch[1];
        try {
            const singleRes = await safeFetch(`${origin}/products/${handle}.json`, { timeoutMs: 7000 }).catch(() => null);
            if (singleRes && singleRes.ok) {
                const singleData = await singleRes.json().catch(() => ({}));
                if (singleData.product) {
                    return parseShopifyProducts([singleData.product], origin, options);
                }
            }
        } catch (e) {
            console.warn('Shopify single product endpoint failed, falling back:', e.message);
        }
    }

    // 2. Collection or Storewide catalog extraction with pagination
    let baseEndpoint = `${origin}/products.json`;
    if (targetPath.includes('/collections/')) {
        const collPath = targetPath.split('?')[0].replace(/\/$/, '');
        baseEndpoint = `${origin}${collPath}/products.json`;
    }

    try {
        const maxPages = isSinglePage ? 1 : (options.maxPages || 5);
        const limitPerPage = 50;
        let allRawProducts = [];
        const seenIds = new Set();

        for (let page = 1; page <= maxPages; page++) {
            const sep = baseEndpoint.includes('?') ? '&' : '?';
            const endpoint = `${baseEndpoint}${sep}limit=${limitPerPage}&page=${page}`;

            let res = await safeFetch(endpoint, { timeoutMs: 7000 }).catch(() => null);
            if (!res || !res.ok) {
                // If collection endpoint failed on page 1, fallback to store products.json
                if (page === 1 && baseEndpoint !== `${origin}/products.json`) {
                    baseEndpoint = `${origin}/products.json`;
                    res = await safeFetch(`${baseEndpoint}?limit=${limitPerPage}&page=1`, { timeoutMs: 7000 }).catch(() => null);
                }
            }

            if (!res || !res.ok) break;

            const data = await res.json().catch(() => ({}));
            const pageProducts = Array.isArray(data.products) ? data.products : [];

            if (pageProducts.length === 0) break;

            for (const p of pageProducts) {
                const idKey = String(p.id || p.handle || '');
                if (idKey && !seenIds.has(idKey)) {
                    seenIds.add(idKey);
                    allRawProducts.push(p);
                }
            }

            // Stop if reached final page or single page mode requested
            if (pageProducts.length < limitPerPage || isSinglePage) break;
        }

        if (allRawProducts.length > 0) {
            return parseShopifyProducts(allRawProducts, origin, options);
        }
    } catch (e) {
        console.warn('Shopify catalog fetch notice:', e.message);
    }

    return {
        products: [],
        categories: []
    };
}

